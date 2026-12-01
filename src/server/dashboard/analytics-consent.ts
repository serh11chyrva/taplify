import "server-only";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { pageAnalyticsCookie, pageAnalyticsDeclineCookie, pageAnalyticsSeconds, type PageAnalyticsChoice } from "@/lib/dashboard/analytics-consent";
import { resourceId } from "@/lib/dashboard/organizations";
import { getPageAnalyticsSecret } from "@/server/env";
import { missingResource } from "./errors";

function signature(value: string, secret: string) {
  return createHmac("sha256", secret).update(value).digest("base64url");
}

export function createAnalyticsCookie() {
  const secret = getPageAnalyticsSecret();
  if (!secret) throw missingResource();
  const expires = Math.floor(Date.now() / 1000) + pageAnalyticsSeconds;
  const value = `${randomUUID()}.${expires}`;
  return `${value}.${signature(value, secret)}`;
}

export function consentedBrowser(value: string | undefined) {
  const secret = getPageAnalyticsSecret();
  if (!value || value.length > 110 || !secret) return undefined;
  const [id, expires, proof, extra] = value.split(".");
  if (!resourceId.safeParse(id).success || !/^\d{10}$/.test(expires ?? "") || Number(expires) <= Date.now() / 1000 || !proof || extra !== undefined) {
    return undefined;
  }
  const expected = Buffer.from(signature(`${id}.${expires}`, secret));
  const actual = Buffer.from(proof);
  return actual.length === expected.length && timingSafeEqual(actual, expected) ? id : undefined;
}

export function analyticsChoice(visitor: string | undefined, declined: string | undefined): PageAnalyticsChoice {
  if (declined === "1") return "declined";
  return consentedBrowser(visitor) ? "granted" : "unanswered";
}

export function requestBrowser(request: Request) {
  const cookies = request.headers.get("cookie")?.split(";").map((item) => item.trim());
  if (cookies?.includes(`${pageAnalyticsDeclineCookie}=1`)) return undefined;
  return consentedBrowser(cookies?.find((item) => item.startsWith(`${pageAnalyticsCookie}=`))?.slice(pageAnalyticsCookie.length + 1));
}

export function organizationVisitor(request: Request, organizationId: string) {
  const secret = getPageAnalyticsSecret();
  const browser = requestBrowser(request);
  if (!secret || !browser) return undefined;
  return createHmac("sha256", secret).update(`organization:${organizationId}:${browser}`).digest("base64url");
}
