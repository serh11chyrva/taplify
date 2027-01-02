"use client";

import { useRef } from "react";
import { Archive, ChevronDown, Download, EllipsisVertical, FileJson, FileSpreadsheet, Mail, MailOpen, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { leadStatusLabels, type LeadStatus } from "@/lib/dashboard/leads";
import { LeadDeleteDialog } from "./lead-delete-dialog";
import { Popup } from "./popup";

const activeStatuses = ["new", "in_progress", "closed"] as const;
const formats = [
  { format: "csv", Icon: Download },
  { format: "json", Icon: FileJson },
  { format: "xlsx", Icon: FileSpreadsheet },
];

export function LeadBulkActions({ selected, endpoint, canDelete, canExport, pending, update, clear }: {
  selected: { id: string; status: LeadStatus; read: boolean }[];
  endpoint: string;
  canDelete: boolean;
  canExport: boolean;
  pending: boolean;
  update: (change: { status: LeadStatus } | { read: boolean }) => void;
  clear: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const ids = selected.map((row) => row.id);
  const canArchive = selected.some((row) => row.status !== "archived");
  const iconButton = "inline-flex size-9 shrink-0 items-center justify-center rounded-md hover:bg-muted disabled:opacity-50";
  const item = "w-full justify-start gap-2.5";

  return (
    <div role="group" aria-label="Selected inquiries"
      className="sticky bottom-0 z-20 flex flex-wrap items-center gap-1 border-t bg-surface px-2 py-2 shadow-lg sm:gap-2 sm:px-3">
      <span className="mr-auto text-sm font-medium tabular-nums" aria-live="polite">{ids.length} selected</span>
      <Popup label="Change status" disabled={pending}
        className="flex h-9 items-center gap-1 rounded-md border px-2 text-sm font-medium hover:bg-muted disabled:opacity-50 sm:gap-2 sm:px-3"
        trigger={<>Status <ChevronDown size={15} aria-hidden="true" /></>}>
        {activeStatuses.map((status) => (
          <Button key={status} type="button" variant="ghost" size="sm" className={item}
            onClick={() => update({ status })}>{leadStatusLabels[status]}</Button>
        ))}
      </Popup>
      <Button type="button" variant="ghost" size="sm" className="size-9 p-0 lg:w-auto lg:px-3"
        disabled={pending || selected.every((row) => row.read)} title="Mark as read" aria-label="Mark as read"
        onClick={() => update({ read: true })}>
        <MailOpen size={16} aria-hidden="true" /><span className="hidden lg:inline">Mark as read</span>
      </Button>
      <Button type="button" variant="ghost" size="sm" className="size-9 p-0 lg:w-auto lg:px-3"
        disabled={pending || selected.every((row) => !row.read)} title="Mark as unread" aria-label="Mark as unread"
        onClick={() => update({ read: false })}>
        <Mail size={16} aria-hidden="true" /><span className="hidden lg:inline">Mark as unread</span>
      </Button>
      {(canArchive || canDelete || canExport) && (
        <Popup label="More actions" disabled={pending} className={iconButton}
          trigger={<EllipsisVertical size={17} aria-hidden="true" />}>
          {canExport && <>
            {formats.map(({ format, Icon }) => (
              <Button key={format} asChild variant="ghost" size="sm" className={item}>
                <a download href={`${endpoint}/export?format=${format}&ids=${ids.join(",")}`}>
                  <Icon size={15} aria-hidden="true" /> Export {format.toUpperCase()}
                </a>
              </Button>
            ))}
            {(canArchive || canDelete) && <hr className="my-1" />}
          </>}
          {canArchive && (
            <Button type="button" variant="ghost" size="sm" className={item} onClick={() => update({ status: "archived" })}>
              <Archive size={15} aria-hidden="true" /> Archive
            </Button>
          )}
          {canDelete && (
            <Button type="button" variant="ghost" size="sm" className={`${item} text-danger`}
              aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
              <Trash2 size={15} aria-hidden="true" /> Delete
            </Button>
          )}
        </Popup>
      )}
      {canDelete && <LeadDeleteDialog target="selection" endpoint={endpoint} ids={ids} dialogRef={dialog} onDeleted={clear} />}
      <Button type="button" variant="ghost" size="icon" className="size-9" disabled={pending}
        title="Clear selection" aria-label="Clear selection" onClick={clear}>
        <X size={16} aria-hidden="true" />
      </Button>
    </div>
  );
}
