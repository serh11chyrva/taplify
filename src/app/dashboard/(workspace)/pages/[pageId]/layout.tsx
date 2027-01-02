import { Workspace } from "@/app/dashboard/_components/workspace";
import { pageRoute } from "@/server/dashboard/read";

export default async function ProjectLayout({ children, params }: {
  children: React.ReactNode;
  params: Promise<{ pageId: string }>;
}) {
  const { organizationId, page } = await pageRoute(await params);
  return <Workspace organizationId={organizationId} page={page}>{children}</Workspace>;
}
