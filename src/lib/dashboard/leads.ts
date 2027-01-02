import { z } from "zod";
import type { ContactField } from "./forms";
import type { DashboardSearch } from "./pages";

export const leadNoteMaxLength = 4000;
export const leadStatus = z.enum(["new", "in_progress", "closed", "archived"]);
export const leadStatusLabels = { new: "New", in_progress: "In Progress", closed: "Closed", archived: "Archived" } as const;
export type LeadStatus = z.infer<typeof leadStatus>;
export type LeadAnswer = { id: string; label: string; kind: ContactField["kind"]; value: string | string[] };
export type Lead = {
  id: string;
  status: LeadStatus;
  readAt: string | null;
  submittedAt: string;
  formVersion: number;
  answers: LeadAnswer[];
  source: string | null;
};

export type LeadFilters = {
  search: string;
  status?: LeadStatus;
  read?: "read" | "unread";
  from?: string;
  to?: string;
  page: number;
};

export type LeadColumn = { key: string; label: string };
export const systemLeadColumns: LeadColumn[] = [
  { key: "status", label: "Status" }, { key: "read", label: "Read state" },
  { key: "submittedAt", label: "Submitted" }, { key: "source", label: "Source" },
  { key: "formVersion", label: "Form version" },
];

export function maskLeadContacts(lead: Lead): Lead {
  const answers = lead.answers.map((answer) => {
    const { kind, value } = answer;
    if (typeof value !== "string") return answer;
    if (kind === "email") {
      const at = value.lastIndexOf("@");
      const masked = at > 0 ? `${at > 1 ? value[0] : ""}***${value.slice(at)}` : "***";
      return { ...answer, value: masked };
    }
    if (kind === "phone") {
      // Preserve formatting and the last two digits.
      return { ...answer, value: value.replace(/\d(?=(?:\D*\d){2})/g, "*") };
    }
    return answer;
  });
  return { ...lead, answers };
}

export function leadColumnValue(lead: Lead, key: string) {
  switch (key) {
    case "status": return leadStatusLabels[lead.status];
    case "read": return lead.readAt ? "Read" : "Unread";
    case "submittedAt": return lead.submittedAt;
    case "source": return lead.source ?? "";
    case "formVersion": return String(lead.formVersion);
    default: {
      const answer = lead.answers.find((item) => key === `answer:${item.id}`)?.value;
      return Array.isArray(answer) ? answer.join(", ") : answer ?? "";
    }
  }
}

export function utcDate(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : undefined;
}

export const leadSearchField = "taplify-leads-search";

export function leadFilters(query: DashboardSearch): LeadFilters {
  const search = query.search ?? query[leadSearchField];
  const status = leadStatus.safeParse(query.status);
  const page = Number(typeof query.page === "string" ? query.page : 1);
  return {
    search: typeof search === "string" ? search.trim().slice(0, 100) : "",
    status: status.success ? status.data : undefined,
    read: query.read === "read" || query.read === "unread" ? query.read : undefined,
    from: utcDate(query.from), to: utcDate(query.to),
    page: Number.isInteger(page) && page >= 1 && page <= 1000 ? page : 1,
  };
}

export function leadPageNumbers(current: number, last: number): (number | null)[] {
  if (last <= 7) return Array.from({ length: last }, (_, index) => index + 1);
  if (current <= 4) return [1, 2, 3, 4, 5, null, last];
  if (current >= last - 3) return [1, null, last - 4, last - 3, last - 2, last - 1, last];
  return [1, null, current - 1, current, current + 1, null, last];
}

export function leadQueryString(filters: LeadFilters, page = filters.page) {
  const query = new URLSearchParams();
  for (const key of ["search", "status", "read", "from", "to"] as const) {
    const value = filters[key];
    if (value) query.set(key, value);
  }
  if (page > 1) query.set("page", String(page));
  return query.size ? `?${query}` : "";
}

export function leadTitle(lead: Lead) {
  const identity = lead.answers.find((answer) => answer.kind === "email" || answer.kind === "text");
  return typeof identity?.value === "string" ? identity.value : `Inquiry ${lead.id.slice(0, 8)}`;
}
