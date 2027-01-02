import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { lastOrganizationCookie, organizationCan, type OrganizationPermission } from "@/lib/dashboard/organizations";
import { expandId } from "@/lib/dashboard/paths";
import { connectMongoose } from "@/server/db/mongoose";
import { getLeadModel } from "@/server/db/models/lead";
import { getPageModel } from "@/server/db/models/page";
import { DashboardError } from "./errors";
import { requireOrganization, resolveOrganization } from "./organizations";
import { summarizePage } from "./pages";
import { requireDashboardSession } from "./session";

export async function dashboardRead<T>(load: () => Promise<T>) {
  try {
    return await load();
  } catch (error) {
    if (error instanceof DashboardError && (error.status === 403 || error.status === 404)) notFound();
    throw error;
  }
}

export async function selectedOrganizationId() {
  const session = await requireDashboardSession();
  const selected = (await cookies()).get(lastOrganizationCookie)?.value;
  return resolveOrganization(session.user.id, selected);
}

export function routeId(value: string) {
  return expandId(value) ?? notFound();
}

export const workspace = cache(async (organizationId: string, permission?: OrganizationPermission) => {
  const session = await requireDashboardSession();
  const organization = await dashboardRead(() => requireOrganization(session.user.id, organizationId, permission));
  return { user: session.user, organization };
});

const pageWorkspace = cache(async (pageId: string) => {
  await requireDashboardSession();
  await connectMongoose();
  const record = await getPageModel().findOne({ _id: pageId, deleting: { $ne: true } })
    .select("organizationId name type slug publishedAt archivedAt updatedAt").lean();
  if (!record) notFound();
  const { organizationId } = record;
  const context = await workspace(organizationId);
  return { ...context, organizationId, pageId, page: summarizePage(record) };
});

export async function pageRoute(params: { pageId: string }, permission?: OrganizationPermission) {
  const context = await pageWorkspace(routeId(params.pageId));
  if (permission && !organizationCan(context.organization.role, permission)) notFound();
  return context;
}

export async function leadRoute(params: { leadId: string }) {
  const leadId = routeId(params.leadId);
  await requireDashboardSession();
  await connectMongoose();
  const record = await getLeadModel().findById(leadId).select("organizationId pageId").lean();
  if (!record) notFound();
  const context = await pageWorkspace(record.pageId);
  if (context.organizationId !== record.organizationId || !organizationCan(context.organization.role, "leads:manage")) notFound();
  return { ...context, leadId };
}
