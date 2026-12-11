"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { organizationApiPath, type OrganizationSummary } from "@/lib/dashboard/organizations";
import { dashboardRequest, jsonRequest, requestMessage } from "@/lib/dashboard/request";

export function WorkspaceSettings({ organization }: { organization: OrganizationSummary }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const name = new FormData(event.currentTarget).get("name");
    setPending(true); setMessage("");
    try {
      await dashboardRequest(organizationApiPath(organization.id), jsonRequest("PATCH", { name }));
      setMessage("Organization name saved."); router.refresh();
    } catch (problem) { setMessage(requestMessage(problem)); }
    finally { setPending(false); }
  }
  return organization.role === "owner" && <form className="grid gap-4 rounded-xl border bg-surface p-5" onSubmit={submit}>
    <h2 className="font-semibold">General</h2><label className="grid gap-2 text-sm">Organization name<input className="dashboard-input" name="name" defaultValue={organization.name} maxLength={45} required /></label>
    <Button className="justify-self-start" disabled={pending}>{pending ? "Saving…" : "Save name"}</Button>
    {message && <p role="status" className="text-sm">{message}</p>}
  </form>;
}
