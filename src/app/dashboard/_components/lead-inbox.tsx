import Link from "./dashboard-link";
import { ChevronLeft, ChevronRight, Inbox } from "lucide-react";
import { leadColumnValue, leadPageNumbers, leadQueryString, leadTitle, maskLeadContacts, type Lead, type LeadColumn, type LeadFilters } from "@/lib/dashboard/leads";
import { LeadExportButton } from "./lead-export-button";
import { LeadColumnPicker } from "./lead-column-picker";
import { LeadFilterBar } from "./lead-filter-bar";
import { LeadTable } from "./lead-table";

function LeadPagination({ base, filters, total, size, shown }: {
  base: string; filters: LeadFilters; total: number; size: number; shown: number;
}) {
  const current = filters.page;
  const last = Math.ceil(total / size);
  const href = (page: number) => base + leadQueryString(filters, page);
  const control = "inline-flex h-8 min-w-7 items-center justify-center rounded-md px-1 text-xs font-medium hover:bg-muted hover:text-foreground focus-visible:outline-ring sm:size-9 sm:text-sm";
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t px-3 py-2 text-sm tabular-nums text-muted-foreground">
      <span>{total} {total === 1 ? "inquiry" : "inquiries"} ({shown} shown)</span>
      {last > 1 && (
        <nav aria-label="Inquiry pages" className="flex max-w-full items-center gap-0.5 overflow-x-auto">
          {current > 1 ? (
            <Link className={control} aria-label="Previous page" href={href(current - 1)}><ChevronLeft size={16} aria-hidden="true" /></Link>
          ) : <button className={control} disabled aria-label="Previous page"><ChevronLeft size={16} className="opacity-30" aria-hidden="true" /></button>}
          {leadPageNumbers(current, last).map((page, index) => page === null ? (
            <span key={`gap-${index}`} aria-hidden="true" className="px-0.5">…</span>
          ) : (
            <Link key={page} href={href(page)} aria-label={`Page ${page}`} aria-current={page === current ? "page" : undefined}
              className={`${control} aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground`}>{page}</Link>
          ))}
          {current < last ? (
            <Link className={control} aria-label="Next page" href={href(current + 1)}><ChevronRight size={16} aria-hidden="true" /></Link>
          ) : <button className={control} disabled aria-label="Next page"><ChevronRight size={16} className="opacity-30" aria-hidden="true" /></button>}
        </nav>
      )}
    </div>
  );
}

export function LeadInbox({ base, api, canExport, canDelete, columns, filters, items, size, total, unread }: {
  base: string; api: string; canExport: boolean; canDelete: boolean; columns: { available: LeadColumn[]; selected: string[]; automatic: boolean; maskSensitive: boolean };
  filters: LeadFilters; items: Lead[]; size: number; total: number; unread: number;
}) {
  const query = leadQueryString(filters);
  const displayed = columns.maskSensitive ? items.map(maskLeadContacts) : items;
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
            canDelete={canDelete} canExport={canExport} rows={displayed.map((lead) => ({
              id: lead.id, title: leadTitle(lead), status: lead.status, read: lead.readAt !== null,
              values: selected.map((column) => leadColumnValue(lead, column.key)),
            }))} />
          <LeadPagination base={base} filters={filters} total={total} size={size} shown={items.length} />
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
