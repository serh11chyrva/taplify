import { requireDashboardSession } from "@/server/dashboard/session";
import { getAuth } from "@/server/auth";
import { DeleteAccount } from "@/app/dashboard/_components/delete-account";

export default async function DeleteAccountPage() {
  const { user } = await requireDashboardSession();
  const accounts = await (await (await getAuth()).$context).internalAdapter.findAccounts(user.id);
  return <div className="dashboard-theme min-h-dvh bg-background text-foreground"><DeleteAccount hasPassword={accounts.some((account) => account.providerId === "credential")} hasGoogle={accounts.some((account) => account.providerId === "google")} /></div>;
}
