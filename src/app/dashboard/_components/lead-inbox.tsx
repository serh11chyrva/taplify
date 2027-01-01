import Link from "next/link";
import { ArrowUpRight, Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";
import { leadColumnValue, leadQueryString, leadTitle, type Lead, type LeadColumn, type LeadFilters } from "@/lib/dashboard/leads";
import { LeadExportButton } from "./lead-export-button";
import { LeadColumnPicker } from "./lead-column-picker";
import { LeadFilterBar } from "./lead-filter-bar";
import { SubmittedTime } from "./submitted-time";

export function LeadInbox({ base, api, canExport, columns, filters, items, size, total }: {
  base: string; api: string; canExport: boolean; columns: { available: LeadColumn[]; selected: string[]; automatic: boolean };
  filters: LeadFilters; items: Lead[]; size: number; total: number;
}) {
  const query = leadQueryString(filters);
  const selected = columns.selected.flatMap((key) => columns.available.filter((column) => column.key === key));
  const hasFilters = Boolean(filters.search || filters.status || filters.read || filters.from || filters.to);
  return (
    <section className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div><h1 className="text-3xl font-semibold tracking-tight">Leads</h1><p className="mt-1 text-sm text-muted-foreground">Inquiries from this page.</p></div>
        <div className="flex flex-wrap gap-2">
          <LeadColumnPicker key={JSON.stringify(columns)} api={`${api}/lead-columns`} {...columns} />
          {canExport && <LeadExportButton href={`${api}/leads/export${leadQueryString(filters, 1)}`} />}
        </div>
      </header>
      <LeadFilterBar key={query} base={base} filters={filters} hasFilters={hasFilters} today={new Date().toISOString().slice(0, 10)} />
      {items.length ? (
        <div className="isolate overflow-x-auto rounded-xl border bg-surface">
          <table className="w-full min-w-[34rem] text-left text-sm">
            <caption className="sr-only">Page inquiries</caption>
            <thead className="border-b bg-muted/50 text-xs text-muted-foreground">
              <tr><th scope="col" className="p-3">Inquiry</th>{selected.map((column) =>
                <th key={column.key} scope="col" className="whitespace-nowrap p-3">{column.label}</th>)}</tr>
            </thead>
            <tbody className="divide-y">
              {items.map((lead) => {
                const href = `${base}/${lead.id}${query}`;
                return (
                  <tr key={lead.id} className="group relative hover:bg-muted/50 focus-within:bg-muted/50">
                    <th className="max-w-60 p-3" scope="row">
                      <Link href={href} prefetch={false} className="flex items-center gap-1.5 after:absolute after:inset-0">
                        <span className="min-w-0 truncate">{leadTitle(lead)}</span>
                        <ArrowUpRight size={16} aria-hidden="true"
                          className="shrink-0 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100" />
                      </Link>
                    </th>
                    {selected.map((column) => (
                      <td key={column.key} className={column.key === "submittedAt" ? "whitespace-nowrap p-3 text-muted-foreground" : "max-w-64 truncate p-3 text-muted-foreground"}>
                        {column.key === "submittedAt" ? (
                          <Link href={href} prefetch={false} tabIndex={-1} className="relative z-10">
                            <SubmittedTime value={lead.submittedAt} />
                          </Link>
                        ) : leadColumnValue(lead, column.key) || "—"}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="flex items-center justify-between gap-2 border-t p-3 text-sm text-muted-foreground">
            <span>{total} {total === 1 ? "inquiry" : "inquiries"}</span>
            <div className="flex gap-2">
              {filters.page > 1 && <Button asChild variant="outline" size="sm"><Link href={`${base}${leadQueryString(filters, filters.page - 1)}`}>Previous</Link></Button>}
              {filters.page * size < total && <Button asChild variant="outline" size="sm"><Link href={`${base}${leadQueryString(filters, filters.page + 1)}`}>Next</Link></Button>}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid justify-items-center gap-2 rounded-xl border border-dashed bg-surface p-10 text-center">
          <Inbox size={23} aria-hidden="true" className="text-muted-foreground" />
          <h2 className="font-medium">{hasFilters ? "No matching inquiries" : "No inquiries in the inbox"}</h2>
          <p className="text-sm text-muted-foreground">{hasFilters ? "Try changing the filters." : "New inquiries will appear here. Choose Archived in the status filter to view archived inquiries."}</p>
        </div>
      )}
    </section>
  );
}
