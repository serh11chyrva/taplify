import { AnalyticsReport } from "@/app/dashboard/_components/analytics-report";
import { reportRange } from "@/lib/dashboard/analytics";
import type { DashboardSearch } from "@/lib/dashboard/pages";
import { pagePath } from "@/lib/dashboard/paths";
import { loadAnalytics } from "@/server/dashboard/analytics";
import { dashboardRead, pageRoute } from "@/server/dashboard/read";

export default async function ProjectAnalytics({ params, searchParams }: {
  params: Promise<{ pageId: string }>; searchParams: Promise<DashboardSearch>;
}) {
  const { user, organizationId, pageId } = await pageRoute(await params, "analytics:read");
  const range = reportRange(await searchParams);
  const { report } = await dashboardRead(() => loadAnalytics(user.id, organizationId, range, pageId));
  return <AnalyticsReport base={`${pagePath(pageId)}/analytics`} title="Page analytics" report={report} />;
}
