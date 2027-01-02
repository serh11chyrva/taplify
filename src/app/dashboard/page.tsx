import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { organizationPath } from "@/lib/dashboard/paths";
import { selectedOrganizationId } from "@/server/dashboard/read";

export const metadata: Metadata = { title: "Your pages" };

export default async function DashboardPage() {
  redirect(organizationPath(await selectedOrganizationId()));
}
