import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { lastOrganizationCookie, organizationPath } from "@/lib/dashboard/organizations";
import { resolveOrganization } from "@/server/dashboard/organizations";
import { requireDashboardSession } from "@/server/dashboard/session";

export const metadata: Metadata = { title: "Your pages" };

export default async function DashboardPage() {
  const session = await requireDashboardSession();
  const selected = (await cookies()).get(lastOrganizationCookie)?.value;
  redirect(organizationPath(await resolveOrganization(session.user.id, selected)));
}
