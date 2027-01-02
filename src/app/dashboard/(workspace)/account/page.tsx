import { AccountSettings } from "@/app/dashboard/_components/account-settings";
import { Workspace } from "@/app/dashboard/_components/workspace";
import { selectedOrganizationId } from "@/server/dashboard/read";
import { requireDashboardSession } from "@/server/dashboard/session";

export default async function AccountPage() {
  const { user } = await requireDashboardSession();
  return (
    <Workspace organizationId={await selectedOrganizationId()}>
      <section><h1 className="mb-6 text-3xl font-semibold tracking-tight">Account settings</h1><AccountSettings account={user} /></section>
    </Workspace>
  );
}
