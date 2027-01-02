import { PageEditor } from "@/app/dashboard/_components/page-editor";
import { readDraft } from "@/server/dashboard/pages";
import { dashboardRead, pageRoute } from "@/server/dashboard/read";
import { organizationCan } from "@/lib/dashboard/organizations";

export default async function EditorPage({ params }: { params: Promise<{ pageId: string }> }) {
  const { user, organization, organizationId, pageId } = await pageRoute(await params, "draft:write");
  const { draft, revision, page } = await dashboardRead(() => readDraft(user.id, organizationId, pageId));
  return <PageEditor key={pageId} organizationId={organizationId} page={page} draft={draft} revision={revision}
    canPublish={organizationCan(organization.role, "page:publish")} />;
}
