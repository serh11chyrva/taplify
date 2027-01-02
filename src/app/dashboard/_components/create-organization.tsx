"use client";
import { useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { dashboardRequest, jsonRequest, requestMessage } from "@/lib/dashboard/request";
import type { OrganizationSummary } from "@/lib/dashboard/organizations";
import { organizationPath } from "@/lib/dashboard/paths";

const subscribe = () => () => {};

export function CreateOrganization() {
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const name = new FormData(event.currentTarget).get("name");
    setPending(true); setError("");
    try {
      const created = await dashboardRequest<OrganizationSummary>("/api/organizations", jsonRequest("POST", { name }));
      window.location.assign(organizationPath(created.id));
    } catch (problem) { setError(requestMessage(problem)); setPending(false); }
  }
  return <>
    <button type="button" className="dashboard-nav-link w-full" onClick={() => { setError(""); dialog.current?.showModal(); }}>New organization</button>
    {mounted && createPortal(<div className="dashboard-theme"><dialog ref={dialog} className="dashboard-dialog" aria-label="New organization" onClose={() => document.querySelector<HTMLButtonElement>('[aria-label="Select organization"]')?.focus()} onClick={(event) => event.stopPropagation()} onCancel={(event) => { if (pending) event.preventDefault(); }}>
      <form className="space-y-4" onSubmit={submit}>
        <h2 className="text-lg font-semibold">New organization</h2>
        <label className="grid gap-2 text-sm">Name<input autoFocus className="dashboard-input" name="name" maxLength={45} required disabled={pending} /></label>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <div className="flex gap-2"><Button type="button" variant="outline" disabled={pending} onClick={() => dialog.current?.close()}>Cancel</Button><Button disabled={pending}>{pending ? "Creating…" : "Create organization"}</Button></div>
      </form>
    </dialog></div>, document.body)}
  </>;
}
