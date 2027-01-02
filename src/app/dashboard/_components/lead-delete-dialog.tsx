"use client";

import { useId, useRef, useState, type RefObject } from "react";
import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { dashboardRequest, jsonRequest, requestMessage } from "@/lib/dashboard/request";

type DeleteProps = { endpoint: string } & (
  | { target: "note" }
  | { target: "selection"; ids: string[]; dialogRef: RefObject<HTMLDialogElement | null>; onDeleted: () => void }
  | { target: "inquiry"; back: string; disabled: boolean }
);

export function LeadDeleteDialog(props: DeleteProps) {
  const router = useRouter();
  const localDialog = useRef<HTMLDialogElement>(null);
  const dialog = props.target === "selection" ? props.dialogRef : localDialog;
  const titleId = useId();
  const descriptionId = useId();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const label = props.target === "selection"
    ? `Delete ${props.ids.length} ${props.ids.length === 1 ? "inquiry" : "inquiries"}`
    : props.target === "note" ? "Delete note" : "Delete inquiry";

  function open() {
    setError("");
    dialog.current?.showModal();
  }

  async function remove() {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      await dashboardRequest(props.endpoint, props.target === "selection"
        ? jsonRequest("DELETE", { ids: props.ids })
        : { method: "DELETE" });
      dialog.current?.close();
      if (props.target === "inquiry") window.location.replace(props.back);
      else {
        if (props.target === "selection") props.onDeleted();
        router.refresh();
      }
    } catch (problem) {
      setError(requestMessage(problem));
      setPending(false);
    }
  }

  return (
    <>
      {props.target === "selection" ? null : props.target === "note" ? (
        <Button type="button" variant="ghost" size="icon" className="size-8 hover:text-danger"
          aria-label={label} title={label} disabled={pending} aria-haspopup="dialog" onClick={open}>
          <Trash2 size={15} aria-hidden="true" />
        </Button>
      ) : (
        <Button type="button" variant="outline" className="text-danger" disabled={pending || props.disabled}
          aria-haspopup="dialog" onClick={open}>{label}</Button>
      )}
      <dialog ref={dialog} className="dashboard-dialog shadow-xl" aria-labelledby={titleId} aria-describedby={descriptionId}
        onClose={() => setError("")} onCancel={(event) => { if (pending) event.preventDefault(); }}>
        <div className="grid gap-4">
          <div className="flex items-center gap-2.5">
            <Trash2 size={19} className="text-danger" aria-hidden="true" />
            <h2 id={titleId} className="text-lg font-semibold">{label}?</h2>
          </div>
          <p id={descriptionId} className="text-sm leading-relaxed text-muted-foreground">
            {props.target === "note"
              ? "This note will be permanently deleted for everyone on your team. The inquiry and other notes will stay intact."
              : props.target === "selection" && props.ids.length > 1
                ? "The selected inquiries, all their answers and internal notes will be permanently deleted. This cannot be undone."
                : "This inquiry, all its answers and internal notes will be permanently deleted. This cannot be undone."}
          </p>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" disabled={pending} onClick={() => dialog.current?.close()}>Cancel</Button>
            <Button type="button" className="bg-danger text-background hover:bg-danger/90" disabled={pending} onClick={() => void remove()}>
              {pending ? "Deleting…" : label}
            </Button>
          </div>
        </div>
      </dialog>
    </>
  );
}
