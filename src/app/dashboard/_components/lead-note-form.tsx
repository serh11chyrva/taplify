"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { leadNoteMaxLength } from "@/lib/dashboard/leads";
import { dashboardRequest, jsonRequest, requestMessage } from "@/lib/dashboard/request";

export function LeadNoteForm({ endpoint }: { endpoint: string }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !text.trim()) return;
    setError("");
    startTransition(async () => {
      try {
        await dashboardRequest(endpoint, jsonRequest("POST", { text }));
        setText("");
        router.refresh();
      } catch (problem) {
        setError(requestMessage(problem));
      }
    });
  }

  return (
    <form className="grid gap-2" onSubmit={submit}>
      <textarea className="dashboard-input min-h-20 resize-y" rows={3} aria-label="Internal note"
        placeholder="Add a note for your team…" required maxLength={leadNoteMaxLength}
        value={text} disabled={pending} onChange={(event) => setText(event.target.value)} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">Only visible to your team members with access to leads.</p>
        <Button type="submit" size="sm" disabled={pending || !text.trim()}>{pending ? "Saving…" : "Add note"}</Button>
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </form>
  );
}
