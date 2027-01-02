import { Workspace } from "@/app/dashboard/_components/workspace";
import { routeId } from "@/server/dashboard/read";

export default async function OrganizationLayout({ children, params }: {
  children: React.ReactNode;
  params: Promise<{ organizationId: string }>;
}) {
  return <Workspace organizationId={routeId((await params).organizationId)}>{children}</Workspace>;
}
