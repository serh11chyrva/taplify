import Link from "./dashboard-link";
import { Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";
import { leadColumnValue, leadQueryString, leadTitle, type Lead, type LeadColumn, type LeadFilters } from "@/lib/dashboard/leads";
import { LeadExportButton } from "./lead-export-button";
import { LeadColumnPicker } from "./lead-column-picker";
import { LeadFilterBar } from "./lead-filter-bar";
import { LeadTable } from "./lead-table";

export function LeadInbox({ base, api, canExport, columns, filters, items, size, total, unread }: {
  base: string; api: string; canExport: boolean; columns: { available: LeadColumn[]; selected: string[]; automatic: boolean };
  filters: LeadFilters; items: Lead[]; size: number; total: number; unread: number;
}) {
  const query = leadQueryString(filters);
  const selected = columns.selected.flatMap((key) => columns.available.filter((column) => column.key === key));
  const hasFilters = Boolean(filters.search || filters.status || filters.read || filters.from || filters.to);
  return (
    <section className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-semibold tracking-tight">Leads</h1>
            <span role="status" title="Unread inquiries outside the archive"
              className="rounded-full border bg-muted px-2.5 py-1 text-xs font-medium tabular-nums">
              {unread} unread
            </span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">Inquiries from this page.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <LeadColumnPicker key={JSON.stringify(columns)} api={`${api}/lead-columns`} {...columns} />
          {canExport && <LeadExportButton href={`${api}/leads/export${leadQueryString(filters, 1)}`} />}
        </div>
      </header>
      <LeadFilterBar key={query} base={base} filters={filters} hasFilters={hasFilters} today={new Date().toISOString().slice(0, 10)} />
      {items.length ? (
        <div className="overflow-clip rounded-xl border bg-surface">
          <LeadTable key={`${base}${query}`} query={query} endpoint={`${api}/leads`} columns={selected}
            rows={items.map((lead) => ({
              id: lead.id, title: leadTitle(lead), status: lead.status, read: lead.readAt !== null,
              values: selected.map((column) => leadColumnValue(lead, column.key)),
            }))} />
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
