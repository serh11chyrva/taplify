"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Archive, ArrowUpRight, ChevronDown, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { leadStatusLabels, type LeadColumn, type LeadStatus } from "@/lib/dashboard/leads";
import { dashboardRequest, jsonRequest, requestMessage } from "@/lib/dashboard/request";
import { LeadChoiceMenu } from "./lead-choice-menu";
import { Popup } from "./popup";
import { SubmittedTime } from "./submitted-time";

const badgeColors: Record<LeadStatus, string> = {
  new: "border-sky-400/25 bg-sky-400/10 text-sky-300 hover:bg-sky-400/20",
  in_progress: "border-amber-400/25 bg-amber-400/10 text-amber-300 hover:bg-amber-400/20",
  closed: "border-emerald-400/25 bg-emerald-400/10 text-emerald-300 hover:bg-emerald-400/20",
  archived: "border-zinc-400/25 bg-zinc-400/10 text-zinc-300 hover:bg-zinc-400/20",
};

const checkboxClass = "size-4 cursor-pointer accent-primary disabled:cursor-wait";
const activeStatuses = ["new", "in_progress", "closed"] as const;

type Row = { id: string; title: string; status: LeadStatus; values: string[] };

export function LeadTable({ base, query, endpoint, columns, rows }: {
  base: string; query: string; endpoint: string; columns: LeadColumn[]; rows: Row[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [checked, setChecked] = useState<string[]>([]);
  const selected = rows.filter((row) => checked.includes(row.id));
  const allChecked = selected.length === rows.length;
  const selecting = selected.length > 0;

  function toggle(id: string) {
    setChecked((current) => current.includes(id) ? current.filter((key) => key !== id) : [...current, id]);
  }

  function updateStatus(status: LeadStatus, row?: Row) {
    if (pending || row?.status === status) return;
    setError("");
    startTransition(async () => {
      try {
        if (row) {
          await dashboardRequest(`${endpoint}/${row.id}`, jsonRequest("PATCH", { status }));
        } else {
          await dashboardRequest(endpoint, jsonRequest("PATCH", { ids: selected.map((item) => item.id), status }));
          setChecked([]);
        }
        router.refresh();
      } catch (problem) {
        setError(requestMessage(problem));
      }
    });
  }

  return (
    <>
      {error && <p role="alert" className="border-b p-3 text-sm text-danger">{error}</p>}
      <div className="isolate overflow-x-auto">
        <table className="w-full min-w-[34rem] text-left text-sm" aria-busy={pending}>
          <caption className="sr-only">Page inquiries</caption>
          <thead className="border-b bg-muted/50 text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="w-10 pl-3">
                <input type="checkbox" aria-label="Select all inquiries on this page" checked={allChecked} disabled={pending}
                  ref={(input) => { if (input) input.indeterminate = selecting && !allChecked; }}
                  className={`${checkboxClass} block`}
                  onChange={() => setChecked(allChecked ? [] : rows.map((row) => row.id))} />
              </th>
              <th scope="col" className="py-3 pr-3 text-left">Inquiry</th>
              {columns.map((column) => <th key={column.key} scope="col" className="whitespace-nowrap p-3">{column.label}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((row) => {
              const href = `${base}/${row.id}${query}`;
              const isChecked = checked.includes(row.id);
              return (
                <tr key={row.id} data-selected={isChecked}
                  className="group relative hover:bg-muted/50 focus-within:bg-muted/50 data-[selected=true]:bg-muted">
                  <td className="relative z-10 w-10">
                    <label className="grid size-10 cursor-pointer place-items-center">
                      <input type="checkbox" aria-label={`Select ${row.title}`} checked={isChecked} disabled={pending}
                        className={`${checkboxClass} ${selecting ? "" : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:opacity-100"}`}
                        onChange={() => toggle(row.id)} />
                    </label>
                  </td>
                  <th className="max-w-60 py-3 pr-3" scope="row">
                    <Link href={href} prefetch={false} className="flex items-center gap-1.5 after:absolute after:inset-0">
                      <span className="min-w-0 truncate">{row.title}</span>
                      <ArrowUpRight size={16} aria-hidden="true"
                        className="shrink-0 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100" />
                    </Link>
                  </th>
                  {columns.map(({ key }, index) => {
                    if (key === "status") return (
                      <td key={key} className="px-3 py-2">
                        <LeadChoiceMenu<LeadStatus> label="Status" variant="badge" className={badgeColors[row.status]}
                          options={leadStatusLabels} value={row.status} disabled={pending}
                          onChange={(status) => updateStatus(status, row)} />
                      </td>
                    );
                    if (key === "submittedAt") return (
                      <td key={key} className="whitespace-nowrap p-3 text-muted-foreground">
                        <Link href={href} prefetch={false} tabIndex={-1} className="relative z-10">
                          <SubmittedTime value={row.values[index]} />
                        </Link>
                      </td>
                    );
                    return <td key={key} className="max-w-64 truncate p-3 text-muted-foreground">{row.values[index] || "—"}</td>;
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {selecting && (
        <div role="group" aria-label="Selected inquiries"
          className="sticky bottom-0 z-10 flex flex-wrap items-center gap-2 border-t bg-surface px-3 py-2 shadow-lg">
          <span className="mr-auto text-sm font-medium" aria-live="polite">{selected.length} selected</span>
          <Popup label="Change status" disabled={pending}
            className="flex h-9 items-center gap-2 rounded-md border px-3 text-sm font-medium hover:bg-muted disabled:opacity-50"
            trigger={<>Change status <ChevronDown size={15} aria-hidden="true" /></>}>
            {activeStatuses.map((status) => (
              <Button key={status} type="button" variant="ghost" size="sm" className="w-full justify-start"
                onClick={() => updateStatus(status)}>{leadStatusLabels[status]}</Button>
            ))}
          </Popup>
          {selected.some((row) => row.status !== "archived") && (
            <Button type="button" size="sm" disabled={pending} onClick={() => updateStatus("archived")}>
              <Archive size={15} aria-hidden="true" /> Archive
            </Button>
          )}
          <Button type="button" variant="ghost" size="icon" className="size-9" disabled={pending}
            title="Clear selection" aria-label="Clear selection" onClick={() => setChecked([])}>
            <X size={16} aria-hidden="true" />
          </Button>
        </div>
      )}
    </>
  );
}
