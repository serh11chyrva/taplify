"use client";
import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { organizationApiPath, type OrganizationSummary } from "@/lib/dashboard/organizations";
import { organizationPath } from "@/lib/dashboard/paths";
import type { OrganizationMember } from "@/lib/dashboard/invitations";
import { dashboardRequest, jsonRequest, requestMessage } from "@/lib/dashboard/request";

export function OrganizationActions({ organization, members }: { organization: OrganizationSummary; members: OrganizationMember[] }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [action, setAction] = useState<"delete" | "transfer">("delete");
  const [memberId, setMemberId] = useState("");
  const [requestId, setRequestId] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const expected = action === "delete" && organization.personal ? "DELETE ALL PAGES" : organization.name;
  const label = action === "transfer" ? "Transfer ownership" : organization.personal ? "Delete all pages" : "Delete organization";
  function open(next: "delete" | "transfer") {
    setAction(next); setRequestId(crypto.randomUUID()); setConfirmation(""); setError(""); dialog.current?.showModal();
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || confirmation !== expected) return;
    setPending(true); setError("");
    try {
      const suffix = action === "transfer" ? "/transfer" : organization.personal ? "/pages/delete-all" : "/delete";
      await dashboardRequest(organizationApiPath(organization.id) + suffix, jsonRequest("POST", { requestId, confirmation, memberId }));
      dialog.current?.close();
      if (action === "delete") window.location.assign(organization.personal ? organizationPath(organization.id) : "/dashboard");
      else router.refresh();
    } catch (problem) { setError(requestMessage(problem)); }
    finally { setPending(false); }
  }
  if (organization.role !== "owner") return null;
  return <section className="grid gap-3 rounded-xl border border-danger/40 bg-surface p-5">
    {!organization.personal && <><h2 className="font-semibold">Ownership</h2><p className="text-sm text-muted-foreground">Transfer this team to a current member. You will become an Editor.</p>
      <Button variant="outline" className="justify-self-start" disabled={!members.some((item) => item.role !== "owner")} onClick={() => open("transfer")}>Transfer ownership</Button></>}
    <h2 className="font-semibold">{organization.personal ? "Delete all pages" : "Delete organization"}</h2>
    <p className="text-sm text-muted-foreground">{organization.personal ? "Permanently delete every draft, published and archived page, including collected leads and analytics. Your Personal organization and media library remain available." : "Permanently delete this organization, its pages, leads, analytics, files and team access."}</p>
    <Button variant="outline" className="justify-self-start text-danger" onClick={() => open("delete")}>{organization.personal ? "Delete all pages" : "Delete organization"}</Button>
    <dialog ref={dialog} className="dashboard-dialog" aria-label={label} onCancel={(event) => { if (pending) event.preventDefault(); }}>
      <form className="grid gap-4" onSubmit={submit}><h2 className="text-lg font-semibold">{label}</h2>
        {action === "transfer" ? <><label className="grid gap-2 text-sm">New owner<select className="dashboard-input" value={memberId} onChange={(event) => setMemberId(event.target.value)} required disabled={pending}><option value="">Choose a member</option>{members.filter((item) => item.role !== "owner").map((item) => <option key={item.id} value={item.id}>{item.name} ({item.email})</option>)}</select></label><p className="text-sm">The new owner takes control immediately. Your role becomes Editor.</p></> : <p className="text-sm text-danger">This permanently removes {organization.personal ? "all pages, collected leads and analytics in Personal" : "the organization and all its pages, leads, analytics, files and memberships"}.</p>}
        <label className="grid gap-2 text-sm">Type {expected} to confirm<input className="dashboard-input" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} disabled={pending} autoComplete="off" /></label>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <div className="flex gap-2"><Button type="button" variant="outline" disabled={pending} onClick={() => dialog.current?.close()}>Cancel</Button><Button disabled={pending || confirmation !== expected || (action === "transfer" && !memberId)}>{pending ? "Processing…" : label}</Button></div>
      </form>
    </dialog>
  </section>;
}
