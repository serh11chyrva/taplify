"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { leadStatusLabels, type Lead, type LeadStatus } from "@/lib/dashboard/leads";
import { dashboardRequest, jsonRequest, requestMessage } from "@/lib/dashboard/request";
import { LeadChoiceMenu } from "./lead-choice-menu";
import { LeadDeleteDialog } from "./lead-delete-dialog";

export function LeadActions({ lead, endpoint, back, canDelete }: { lead: Pick<Lead, "readAt" | "status">; endpoint: string; back: string; canDelete: boolean }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const pending = saving || refreshing;
  const [error, setError] = useState("");
  const [markedRead, setMarkedRead] = useState(Boolean(lead.readAt));

  useEffect(() => {
    if (lead.readAt) return;
    let active = true;
    void dashboardRequest(endpoint, jsonRequest("PATCH", { read: true })).then(() => {
      if (active) {
        setMarkedRead(true);
        router.refresh();
      }
    }).catch((problem: unknown) => {
      if (active) setError(requestMessage(problem));
    });
    return () => { active = false; };
  }, [endpoint, lead.readAt, router]);

  async function update(intent: { status: LeadStatus } | { read: false }) {
    if (pending) return;
    setSaving(true);
    setError("");
    try {
      await dashboardRequest(endpoint, jsonRequest("PATCH", intent));
      if ("read" in intent) window.location.replace(back);
      else startTransition(() => router.refresh());
    } catch (failure) {
      setError(requestMessage(failure));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1 text-sm">
          <span>Status</span>
          <LeadChoiceMenu<LeadStatus> label="Status" className="w-40" options={leadStatusLabels} value={lead.status} disabled={pending}
            onChange={(status) => { if (status !== lead.status) void update({ status }); }} />
        </div>
        {markedRead && <Button type="button" variant="outline" disabled={pending} onClick={() => void update({ read: false })}>Mark unread</Button>}
        {canDelete && <LeadDeleteDialog target="inquiry" endpoint={endpoint} back={back} disabled={pending} />}
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </div>
  );
}
