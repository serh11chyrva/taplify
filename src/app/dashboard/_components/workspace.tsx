import { DashboardFrame } from "./dashboard-frame";
import { PageTabs, type PageSection } from "./page-tabs";
import { organizationCan, type OrganizationSummary } from "@/lib/dashboard/organizations";
import type { PageSummary } from "@/lib/dashboard/pages";
import { pagePath } from "@/lib/dashboard/paths";
import { countUnreadLeads } from "@/server/dashboard/leads";
import { listOrganizations } from "@/server/dashboard/organizations";
import { workspace } from "@/server/dashboard/read";
import { sidebarPages } from "@/server/dashboard/pages";
import { getPageAnalyticsSecret } from "@/server/env";

function projectNavigation(page: PageSummary, role: OrganizationSummary["role"], analytics: boolean, unread: number | undefined) {
  const sections: PageSection[] = ["focus"];
  if (page.status !== "archived" && organizationCan(role, "draft:write")) sections.push("editor");
  if (unread !== undefined) sections.push("leads");
  if (analytics) sections.push("analytics");
  if (organizationCan(role, "page:publish")) sections.push("settings");
  return { id: page.id, name: page.name, base: pagePath(page.id), sections, unread };
}

export async function Workspace({ children, organizationId, page }: {
  children: React.ReactNode;
  organizationId: string;
  page?: PageSummary;
}) {
  const { user, organization } = await workspace(organizationId);
  const [organizations, projects, unread] = await Promise.all([
    listOrganizations(user.id), sidebarPages(user.id, organizationId),
    page && organizationCan(organization.role, "leads:manage") ? countUnreadLeads(organizationId, page.id) : undefined,
  ]);
  const analytics = Boolean(getPageAnalyticsSecret()) && organizationCan(organization.role, "analytics:read");
  const active = page && projectNavigation(page, organization.role, analytics, unread);
  return (
    <DashboardFrame organization={organization} organizations={organizations} projects={projects}
      analytics={analytics} active={active} account={{ name: user.name, email: user.email }}>
      {active && <PageTabs project={active} />}
      {children}
    </DashboardFrame>
  );
}
