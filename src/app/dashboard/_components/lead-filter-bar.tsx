"use client";

import { useState, type KeyboardEvent } from "react";
import Link from "./dashboard-link";
import { CalendarDays, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { leadSearchField, leadStatusLabels, type LeadFilters } from "@/lib/dashboard/leads";
import { LeadChoiceMenu } from "./lead-choice-menu";
import { Popup } from "./popup";

const field = "grid min-w-0 flex-1 basis-36 gap-1 text-xs text-muted-foreground";
const trigger = "dashboard-input flex h-10 items-center justify-between gap-2 whitespace-nowrap hover:border-muted-foreground pointer-coarse:hidden";
const native = "dashboard-input hidden h-10 w-full pointer-coarse:block";
const statusOptions = { "": "Not archived", ...leadStatusLabels };
const readOptions = { "": "All inquiries", unread: "Unread", read: "Read" };

function ChoiceFilter({ name, label, initial = "", options }: {
  name: string; label: string; initial?: string; options: Record<string, string>;
}) {
  const [value, setValue] = useState(initial);
  return (
    <div className={field}>
      <span>{label}</span>
      <select name={name} aria-label={label} className={native} value={value} onChange={(event) => setValue(event.target.value)}>
        {Object.entries(options).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
      <LeadChoiceMenu label={label} options={options} value={value} onChange={setValue} className="pointer-coarse:hidden" />
    </div>
  );
}

const monthLabel = new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" });
const dateLabel = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const monthStart = (date: string) => new Date(date.slice(0, 7) + "-01T00:00:00Z");

function navigateDays(event: KeyboardEvent<HTMLDivElement>) {
  const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
  if (!Object.hasOwn(steps, event.key)) return;
  event.preventDefault();
  event.stopPropagation();
  const days = Array.from(event.currentTarget.querySelectorAll("button"));
  const index = days.indexOf(event.target as HTMLButtonElement);
  days[index + steps[event.key]]?.focus();
}

function DateFilter({ name, label, initial = "", today }: {
  name: string; label: string; initial?: string; today: string;
}) {
  const [value, setValue] = useState(initial);
  const [month, setMonth] = useState(() => monthStart(initial || today));
  const prefix = month.toISOString().slice(0, 8);
  const offset = (month.getUTCDay() + 6) % 7;
  const last = new Date(month);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  const text = value ? dateLabel.format(new Date(value)) : "Any date";

  function shiftMonth(step: number) {
    const next = new Date(month);
    next.setUTCMonth(next.getUTCMonth() + step);
    if (next.getUTCFullYear() >= 1 && next.getUTCFullYear() <= 9999) setMonth(next);
  }

  function select(date: string) {
    setValue(date);
    setMonth(monthStart(date || today));
  }

  return (
    <div className={field}>
      <span>{label}</span>
      <input type="date" name={name} aria-label={label} className={native} value={value}
        onChange={(event) => select(event.target.value)} />
      <Popup label={`${label}: ${text}`} className={trigger}
        trigger={<>{text}<CalendarDays size={15} aria-hidden="true" /></>}>
        <div className="mb-1 flex items-center justify-between text-sm font-medium" onClick={(event) => event.stopPropagation()}>
          <Button type="button" variant="ghost" size="sm" aria-label="Previous month" onClick={() => shiftMonth(-1)}>
            <ChevronLeft size={16} aria-hidden="true" />
          </Button>
          <span aria-live="polite">{monthLabel.format(month)}</span>
          <Button type="button" variant="ghost" size="sm" aria-label="Next month" onClick={() => shiftMonth(1)}>
            <ChevronRight size={16} aria-hidden="true" />
          </Button>
        </div>
        <div className="grid grid-cols-7 gap-y-0.5 text-center" onKeyDown={navigateDays}>
          {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((day) => (
            <span key={day} className="py-1 text-xs text-muted-foreground">{day}</span>
          ))}
          {Array.from({ length: last.getUTCDate() }, (_, index) => {
            const day = index + 1;
            const date = prefix + String(day).padStart(2, "0");
            return (
              <button key={day} type="button" aria-label={dateLabel.format(new Date(date))}
                aria-pressed={date === value} aria-current={date === today ? "date" : undefined}
                style={index === 0 ? { gridColumnStart: offset + 1 } : undefined}
                className="h-8 rounded-md text-sm hover:bg-muted aria-[current=date]:border aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                onClick={() => select(date)}>
                {day}
              </button>
            );
          })}
        </div>
        <div className="mt-2 flex justify-between border-t pt-1">
          <Button type="button" size="sm" variant="ghost" onClick={() => select("")}>Clear</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => select(today)}>Today</Button>
        </div>
      </Popup>
    </div>
  );
}

// Keep the browser's form history separate while preserving the public search parameter.
function bindSearchParameter(form: HTMLFormElement | null) {
  if (!form) return;
  function normalize({ formData }: FormDataEvent) {
    const search = formData.get(leadSearchField);
    if (typeof search !== "string") return;
    formData.delete(leadSearchField);
    formData.set("search", search);
  }
  form.addEventListener("formdata", normalize);
  return () => form.removeEventListener("formdata", normalize);
}

export function LeadFilterBar({ base, filters, hasFilters, today }: {
  base: string; filters: LeadFilters; hasFilters: boolean; today: string;
}) {
  return (
    <form ref={bindSearchParameter} action={base} className="flex flex-wrap items-end gap-3 rounded-xl border bg-surface p-3">
      <label className="grid min-w-0 grow-[2] basis-52 gap-1 text-xs text-muted-foreground">Search
        <input type="search" id={leadSearchField} name={leadSearchField} autoComplete="on"
          className="dashboard-input h-10" placeholder="Search answers…" maxLength={100} defaultValue={filters.search} />
      </label>
      <ChoiceFilter name="status" label="Status" initial={filters.status} options={statusOptions} />
      <ChoiceFilter name="read" label="Read state" initial={filters.read} options={readOptions} />
      <DateFilter name="from" label="From (UTC)" initial={filters.from} today={today} />
      <DateFilter name="to" label="To (UTC)" initial={filters.to} today={today} />
      <div className="flex items-center gap-1">
        <Button type="submit"><Search size={15} aria-hidden="true" /> Apply filters</Button>
        {hasFilters && <Button asChild variant="ghost" size="sm"><Link href={base}>Clear filters</Link></Button>}
      </div>
    </form>
  );
}
