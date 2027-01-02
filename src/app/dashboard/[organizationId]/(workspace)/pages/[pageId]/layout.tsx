import { PageTabs, type PageSection } from "@/app/dashboard/_components/page-tabs";
import { pagePath } from "@/lib/dashboard/pages";
import { pageSummary } from "@/server/dashboard/pages";
import { dashboardRead, workspace } from "@/server/dashboard/read";
import { getPageAnalyticsSecret } from "@/server/env";
import { organizationCan } from "@/lib/dashboard/organizations";

export default async function ProjectLayout({ params, children }: {
  params: Promise<{ organizationId: string; pageId: string }>; children: React.ReactNode;
}) {
  const { organizationId, pageId } = await params;
  const { user, organization } = await workspace(organizationId);
  const page = await dashboardRead(() => pageSummary(user.id, organizationId, pageId));
  const sections: PageSection[] = ["focus"];
  if (page.status !== "archived" && organizationCan(organization.role, "draft:write")) sections.push("editor");
  if (organizationCan(organization.role, "leads:manage")) sections.push("leads");
  if (getPageAnalyticsSecret() && organizationCan(organization.role, "analytics:read")) sections.push("analytics");
  if (organizationCan(organization.role, "page:publish")) sections.push("settings");
  const project = { id: page.id, name: page.name, base: pagePath(organizationId, pageId), sections };
  return <><PageTabs project={project} />{children}</>;
}
