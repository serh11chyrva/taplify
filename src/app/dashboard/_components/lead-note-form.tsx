"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { leadNoteMaxLength } from "@/lib/dashboard/leads";
import { dashboardRequest, jsonRequest, requestMessage } from "@/lib/dashboard/request";
import { SubmittedTime } from "./submitted-time";

function NoteEditor({ endpoint, edit }: {
  endpoint: string;
  edit?: { text: string; close: () => void };
}) {
  const router = useRouter();
  const [text, setText] = useState(edit?.text ?? "");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const canSave = !pending && Boolean(text.trim()) && text.trim() !== edit?.text;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave) return;
    setError("");
    startTransition(async () => {
      try {
        await dashboardRequest(endpoint, jsonRequest(edit ? "PATCH" : "POST", { text }));
        if (edit) edit.close();
        else setText("");
        router.refresh();
      } catch (problem) {
        setError(requestMessage(problem));
      }
    });
  }

  return (
    <form className="grid gap-2" onSubmit={submit}>
      <textarea className="dashboard-input min-h-20 resize-y" rows={3} aria-label={edit ? "Edit note" : "Internal note"}
        placeholder="Add a note for your team…" required maxLength={leadNoteMaxLength}
        value={text} disabled={pending} autoFocus={Boolean(edit)}
        onKeyDown={(event) => { if (event.key === "Escape" && !pending) edit?.close(); }}
        onChange={(event) => setText(event.target.value)} />
      <div className="flex flex-wrap items-center justify-end gap-2">
        {edit ? (
          <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={edit.close}>Cancel</Button>
        ) : (
          <p className="mr-auto text-xs text-muted-foreground">Only visible to your team members with access to leads.</p>
        )}
        <Button type="submit" size="sm" disabled={!canSave}>{pending ? "Saving…" : edit ? "Save changes" : "Add note"}</Button>
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </form>
  );
}

export function LeadNoteForm({ endpoint }: { endpoint: string }) {
  return <NoteEditor endpoint={endpoint} />;
}

export function LeadNoteItem({ endpoint, note, isAuthor, isOwner }: {
  endpoint: string;
  note: { authorName: string; createdAt: string; editedAt?: string; text: string };
  isAuthor: boolean;
  isOwner: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function remove() {
    if (pending || !window.confirm("Delete this note? This cannot be undone.")) return;
    setError("");
    startTransition(async () => {
      try {
        await dashboardRequest(endpoint, { method: "DELETE" });
        router.refresh();
      } catch (problem) {
        setError(requestMessage(problem));
      }
    });
  }

  return (
    <li className="space-y-1.5 border-t pt-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-xs text-muted-foreground">
          <span className="wrap-anywhere text-sm font-medium text-foreground">{note.authorName}</span>
          <span>
            <SubmittedTime value={note.createdAt} />
            {note.editedAt && <> (edited at <SubmittedTime value={note.editedAt} />)</>}
          </span>
        </div>
        {!editing && (isAuthor || isOwner) && (
          <div className="flex shrink-0 text-muted-foreground">
            {isAuthor && (
              <Button type="button" variant="ghost" size="icon" className="size-8 hover:text-foreground"
                aria-label="Edit note" title="Edit note" disabled={pending} onClick={() => { setError(""); setEditing(true); }}>
                <Pencil size={15} aria-hidden="true" />
              </Button>
            )}
            <Button type="button" variant="ghost" size="icon" className="size-8 hover:text-danger"
              aria-label="Delete note" title="Delete note" disabled={pending} onClick={remove}>
              <Trash2 size={15} aria-hidden="true" />
            </Button>
          </div>
        )}
      </div>
      {editing ? (
        <NoteEditor endpoint={endpoint} edit={{ text: note.text, close: () => setEditing(false) }} />
      ) : (
        <p className="whitespace-pre-wrap wrap-anywhere text-sm">{note.text}</p>
      )}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </li>
  );
}
