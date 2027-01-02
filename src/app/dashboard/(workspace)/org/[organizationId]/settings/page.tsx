import { OrganizationActions } from "@/app/dashboard/_components/organization-actions";
import { WorkspaceSettings } from "@/app/dashboard/_components/workspace-settings";
import { InvitationSettings } from "@/app/dashboard/_components/invitation-settings";
import { MemberSettings } from "@/app/dashboard/_components/member-settings";
import { routeId, workspace } from "@/server/dashboard/read";
import { listInvitations } from "@/server/dashboard/invitations";
import { mailConfigured } from "@/server/dashboard/mail";
import { listMembers } from "@/server/dashboard/members";

export default async function OrganizationSettings({ params }: { params: Promise<{ organizationId: string }> }) {
  const organizationId = routeId((await params).organizationId);
  const { user, organization } = await workspace(organizationId);
  const teamOwner = organization.role === "owner" && !organization.personal;
  const canSendInvitations = teamOwner && mailConfigured();
  const [invitations, members] = await Promise.all([
    teamOwner ? listInvitations(user.id, organizationId) : null,
    teamOwner ? listMembers(user.id, organizationId) : null,
  ]);
  return (
    <section>
      <h1 className="mb-2 text-3xl font-semibold tracking-tight">Organization settings</h1>
      <p className="mb-6 text-muted-foreground">{organization.name}</p>
      <div className="grid max-w-xl gap-5">
        <WorkspaceSettings key={`settings-${organization.id}`} organization={organization} />
        {invitations && (canSendInvitations || invitations.length > 0) && (
          <InvitationSettings key={`invitations-${organization.id}`} organizationId={organization.id}
            invitations={invitations} canSend={canSendInvitations} />
        )}
        {members && (canSendInvitations || members.length > 1) && <MemberSettings key={`members-${organization.id}`} organizationId={organization.id} members={members} />}
        <OrganizationActions organization={organization} members={members ?? []} />
      </div>
    </section>
  );
}
