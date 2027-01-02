"use client";

import { useState, useTransition } from "react";
import Link from "./dashboard-link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Check, Minus } from "lucide-react";
import { leadStatusLabels, type LeadColumn, type LeadStatus } from "@/lib/dashboard/leads";
import { leadPath } from "@/lib/dashboard/paths";
import { dashboardRequest, jsonRequest, requestMessage } from "@/lib/dashboard/request";
import { LeadChoiceMenu } from "./lead-choice-menu";
import { LeadBulkActions } from "./lead-bulk-actions";
import { useLeadSelection } from "./use-lead-selection";
import { SubmittedTime } from "./submitted-time";

type Row = { id: string; title: string; read: boolean; status: LeadStatus; values: string[] };

function SelectionCheckbox({ label, checked, indeterminate = false, disabled, onChange, className = "" }: {
  label: string; checked: boolean; indeterminate?: boolean; disabled: boolean; onChange: () => void; className?: string;
}) {
  const Icon = indeterminate ? Minus : Check;
  return (
    <label className={`grid size-10 cursor-pointer place-items-center has-disabled:cursor-wait ${className}`}>
      <input type="checkbox" aria-label={label} checked={checked} disabled={disabled} onChange={onChange}
        ref={(input) => { if (input) input.indeterminate = indeterminate; }}
        className="col-start-1 row-start-1 size-4 cursor-inherit appearance-none rounded-[4px] border border-muted-foreground/60
          bg-background transition-colors checked:bg-muted indeterminate:bg-muted hover:border-foreground
          focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring forced-colors:appearance-auto" />
      {(checked || indeterminate) && (
        <Icon size={13} strokeWidth={2.5} aria-hidden="true" className="pointer-events-none col-start-1 row-start-1 text-foreground forced-colors:hidden" />
      )}
    </label>
  );
}

export function LeadTable({ query, endpoint, columns, rows, canDelete, canExport }: {
  query: string; endpoint: string; columns: LeadColumn[]; rows: Row[]; canDelete: boolean; canExport: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const selection = useLeadSelection(rows, pending);
  const { selected, setChecked } = selection;
  const allChecked = selected.length === rows.length;
  const selecting = selected.length > 0;

  function update(change: { status: LeadStatus } | { read: boolean }, row?: Row) {
    if (pending || (row && "status" in change && row.status === change.status)) return;
    setError("");
    startTransition(async () => {
      try {
        if (row) {
          await dashboardRequest(`${endpoint}/${row.id}`, jsonRequest("PATCH", change));
        } else {
          await dashboardRequest(endpoint, jsonRequest("PATCH", { ids: selected.map((item) => item.id), ...change }));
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
              <th scope="col" className="w-10">
                <SelectionCheckbox label="Select all inquiries on this page" checked={allChecked} disabled={pending}
                  indeterminate={selecting && !allChecked}
                  onChange={() => setChecked(allChecked ? [] : rows.map((row) => row.id))} />
              </th>
              <th scope="col" className="py-3 pr-3 text-left">Inquiry</th>
              {columns.map((column) => <th key={column.key} scope="col" className="whitespace-nowrap p-3">{column.label}</th>)}
            </tr>
          </thead>
          <tbody ref={selection.body} className="divide-y">
            {rows.map((row, index) => {
              const href = `${leadPath(row.id)}${query}`;
              const isChecked = selection.preview.has(row.id);
              return (
                <tr key={row.id} data-selected={isChecked}
                  className="group relative hover:bg-muted/50 focus-within:bg-muted/50 data-[selected=true]:bg-muted">
                  <td className="relative z-10 w-10 touch-none select-none"
                    onPointerDown={(event) => selection.start(event, index)} onPointerMove={selection.move}
                    onPointerUp={selection.finish} onPointerCancel={selection.cancel} onLostPointerCapture={selection.cancel}>
                    <SelectionCheckbox label={`Select ${row.title}`} checked={isChecked} disabled={pending}
                      className={selecting ? "" : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:opacity-100"}
                      onChange={() => selection.toggle(row.id)} />
                  </td>
                  <th className="max-w-60 py-3 pr-3 data-[read=true]:text-muted-foreground" data-read={row.read} scope="row">
                    <Link href={href} prefetch={false} className="flex items-center gap-1.5 after:absolute after:inset-0">
                      <span className="min-w-0 truncate underline-offset-2 group-hover:underline group-focus-within:underline">{row.title}</span>
                      <ArrowUpRight size={16} aria-hidden="true"
                        className="shrink-0 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100" />
                    </Link>
                  </th>
                  {columns.map(({ key }, index) => {
                    if (key === "status") return (
                      <td key={key} className="px-3 py-2">
                        <LeadChoiceMenu<LeadStatus> label="Status" variant="inline"
                          options={leadStatusLabels} value={row.status} disabled={pending}
                          onChange={(status) => update({ status }, row)} />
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
        <LeadBulkActions selected={selected} endpoint={endpoint} pending={pending} canDelete={canDelete}
          canExport={canExport} update={update} clear={() => setChecked([])} />
      )}
    </>
  );
}
