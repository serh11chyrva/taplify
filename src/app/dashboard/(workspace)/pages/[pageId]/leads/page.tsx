import { redirect } from "next/navigation";
import { LeadInbox } from "@/app/dashboard/_components/lead-inbox";
import { leadFilters, leadQueryString } from "@/lib/dashboard/leads";
import { organizationCan } from "@/lib/dashboard/organizations";
import { pageApiPath, type DashboardSearch } from "@/lib/dashboard/pages";
import { pagePath } from "@/lib/dashboard/paths";
import { leadColumns } from "@/server/dashboard/lead-columns";
import { listLeads } from "@/server/dashboard/leads";
import { dashboardRead, pageRoute } from "@/server/dashboard/read";

export default async function LeadsPage({ params, searchParams }: {
  params: Promise<{ pageId: string }>; searchParams: Promise<DashboardSearch>;
}) {
  const { user, organization, organizationId, pageId } = await pageRoute(await params, "leads:manage");
  const filters = leadFilters(await searchParams);
  const [result, columns] = await dashboardRead(() => Promise.all([
    listLeads(user.id, organizationId, pageId, filters), leadColumns(user.id, organizationId, pageId),
  ]));
  const base = `${pagePath(pageId)}/leads`;
  const lastPage = Math.max(1, Math.ceil(result.total / result.size));
  if (!result.items.length && filters.page > lastPage) redirect(`${base}${leadQueryString(filters, lastPage)}`);
  return <LeadInbox base={base} api={pageApiPath(organizationId, pageId)}
    canDelete={organizationCan(organization.role, "leads:delete")} canExport={organizationCan(organization.role, "leads:export")}
    columns={columns} filters={filters} {...result} />;
}
