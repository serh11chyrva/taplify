"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { leadStatusLabels, type LeadColumn, type LeadStatus } from "@/lib/dashboard/leads";
import { dashboardRequest, jsonRequest, requestMessage } from "@/lib/dashboard/request";
import { LeadChoiceMenu } from "./lead-choice-menu";
import { SubmittedTime } from "./submitted-time";

const badgeColors: Record<LeadStatus, string> = {
  new: "border-sky-400/25 bg-sky-400/10 text-sky-300 hover:bg-sky-400/20",
  in_progress: "border-amber-400/25 bg-amber-400/10 text-amber-300 hover:bg-amber-400/20",
  closed: "border-emerald-400/25 bg-emerald-400/10 text-emerald-300 hover:bg-emerald-400/20",
  archived: "border-zinc-400/25 bg-zinc-400/10 text-zinc-300 hover:bg-zinc-400/20",
};

type Row = { id: string; title: string; status: LeadStatus; values: string[] };

export function LeadTable({ base, query, endpoint, columns, rows }: {
  base: string; query: string; endpoint: string; columns: LeadColumn[]; rows: Row[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  function updateStatus(row: Row, status: LeadStatus) {
    if (pending || status === row.status) return;
    setError("");
    startTransition(async () => {
      try {
        await dashboardRequest(`${endpoint}/${row.id}`, jsonRequest("PATCH", { status }));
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
              <th scope="col" className="p-3">Inquiry</th>
              {columns.map((column) => <th key={column.key} scope="col" className="whitespace-nowrap p-3">{column.label}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((row) => {
              const href = `${base}/${row.id}${query}`;
              return (
                <tr key={row.id} className="group relative hover:bg-muted/50 focus-within:bg-muted/50">
                  <th className="max-w-60 p-3" scope="row">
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
                          onChange={(status) => updateStatus(row, status)} />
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
    </>
  );
}
