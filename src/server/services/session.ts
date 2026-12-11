import "server-only";
import { accountDeleted } from "@/server/dashboard/lifecycle";
import { getAuth } from "@/server/auth";
import { isAuthConfigured } from "@/server/env";

export async function getSession(requestHeaders: Headers) {
  if (!isAuthConfigured()) return null;
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: requestHeaders, query: { disableCookieCache: true } });
  return session && !await accountDeleted(session.user.id) ? session : null;
}
