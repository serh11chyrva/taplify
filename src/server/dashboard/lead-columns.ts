import "server-only";
import { z } from "zod";
import { draftSchema } from "@/lib/dashboard/draft";
import { pageForm } from "@/lib/dashboard/forms";
import { leadColumnValue, systemLeadColumns, type LeadColumn, type LeadFilters } from "@/lib/dashboard/leads";
import { getLeadModel } from "@/server/db/models/lead";
import { getLeadColumnsModel } from "@/server/db/models/lead-columns";
import type { TaplifyPage } from "@/server/db/models/page";
import { DashboardError, validate } from "./errors";
import { leadWorkbook } from "./lead-workbook";
import { leadDto, leadQuery, leadSelection, requireInbox } from "./leads";

async function availableColumns(organizationId: string, pageId: string, page: TaplifyPage): Promise<LeadColumn[]> {
  const historic = await getLeadModel().aggregate<{ _id: string; label: string }>([
    { $match: { organizationId, pageId } },
    { $sort: { submittedAt: -1, _id: 1 } },
    { $unwind: "$answers" },
    { $group: { _id: "$answers.id", label: { $first: "$answers.label" } } },
    { $sort: { label: 1, _id: 1 } },
  ]);
  const snapshot = page.publishedDraft ? draftSchema.parse(page.publishedDraft) : undefined;
  const current = snapshot ? pageForm(snapshot)?.fields ?? [] : [];
  const fields = new Map(current.map((field) => [field.id, field.label]));
  for (const field of historic) {
    if (!fields.has(field._id)) fields.set(field._id, field.label);
  }
  return [...systemLeadColumns, ...[...fields].map(([id, label]) => ({ key: `answer:${id}`, label }))];
}

export async function leadColumns(userId: string, organizationId: string, pageId: string) {
  const { page } = await requireInbox(userId, organizationId, pageId);
  const [available, preference] = await Promise.all([
    availableColumns(organizationId, pageId, page),
    getLeadColumnsModel().findOne({ organizationId, pageId, userId }).lean(),
  ]);
  const lookup = new Map(available.map((column) => [column.key, column]));
  const automatic = ["status", "submittedAt", ...available.filter((column) => column.key.startsWith("answer:")).slice(0, 3).map((column) => column.key)];
  const selected = preference?.columns?.filter((key) => lookup.has(key)) ?? automatic;
  const order = new Set([...(preference?.order ?? selected), ...lookup.keys()]);
  const ordered = [...order].flatMap((key) => lookup.get(key) ?? []);
  return { available: ordered, selected, automatic: !preference?.columns, maskSensitive: preference?.maskSensitive ?? false };
}

export async function setLeadColumns(userId: string, organizationId: string, pageId: string, raw: unknown) {
  const { page } = await requireInbox(userId, organizationId, pageId);
  const columnKey = z.string().max(48);
  const { columns, order, maskSensitive } = validate(z.object({
    maskSensitive: z.boolean().optional(),
    columns: z.array(columnKey).max(100).nullable(),
    order: z.array(columnKey).optional(),
  }), raw);
  const key = { organizationId, pageId, userId };
  if (!columns) {
    // Restoring the column layout should not reveal previously masked contacts.
    await getLeadColumnsModel().updateOne(key, { $unset: { columns: 1, order: 1 } });
    return { saved: true };
  }
  const available = new Set((await availableColumns(organizationId, pageId, page)).map((column) => column.key));
  const ordered = [...new Set([...(order ?? []), ...columns])];
  if (ordered.some((column) => !available.has(column))) {
    throw new DashboardError(422, "UNKNOWN_COLUMN", "The available columns changed. Reload the list before saving.");
  }
  const visible = new Set(columns);
  await getLeadColumnsModel().updateOne(key, {
    $set: {
      columns: ordered.filter((column) => visible.has(column)), order: ordered,
      ...(maskSensitive !== undefined && { maskSensitive }),
    },
    $setOnInsert: key,
  }, { upsert: true });
  return { saved: true };
}

export function csvCell(value: string) {
  const escaped = /^[\t\r\n]|^\s*[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${escaped.replaceAll('"', '""')}"`;
}

const exportTypes = {
  csv: "text/csv; charset=utf-8",
  json: "application/json; charset=utf-8",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

export async function leadExport(userId: string, organizationId: string, pageId: string, filters: LeadFilters, rawFormat = "csv", rawIds?: string) {
  const { page } = await requireInbox(userId, organizationId, pageId, "leads:export");
  const format = validate(z.enum(["csv", "json", "xlsx"]), rawFormat);
  const query = rawIds === undefined
    ? leadQuery(organizationId, pageId, filters)
    : { organizationId, pageId, _id: { $in: validate(leadSelection, rawIds.split(",")) } };
  const columns = format === "json" ? [] : await availableColumns(organizationId, pageId, page);
  const cursor = getLeadModel().find(query).sort({ submittedAt: -1, _id: 1 }).lean().cursor();
  const encoder = new TextEncoder();
  const line = (values: string[]) => encoder.encode(`${values.map(csvCell).join(",")}\r\n`);
  let workbook: ReturnType<typeof leadWorkbook> | undefined;
  let first = true;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const labels = columns.map((column) => column.key === "submittedAt" ? "Submitted (UTC)" : column.label);
      if (format === "json") {
        controller.enqueue(encoder.encode("["));
      } else if (format === "xlsx") {
        workbook = leadWorkbook((chunk) => controller.enqueue(chunk));
        workbook.row(labels);
      } else {
        controller.enqueue(encoder.encode("\ufeff"));
        controller.enqueue(line(labels));
      }
    },
    async pull(controller) {
      try {
        // Compression can buffer several rows before emitting a chunk.
        do {
          const record = await cursor.next();
          if (!record) {
            await cursor.close();
            if (format === "json") controller.enqueue(encoder.encode("]"));
            workbook?.finish();
            controller.close();
            return;
          }
          const lead = leadDto(record);
          if (format === "json") {
            controller.enqueue(encoder.encode((first ? "" : ",") + JSON.stringify(lead)));
            first = false;
          } else {
            const values = columns.map((column) => leadColumnValue(lead, column.key));
            if (workbook) workbook.row(values);
            else controller.enqueue(line(values));
          }
        } while ((controller.desiredSize ?? 0) > 0);
      } catch {
        await cursor.close().catch(() => {});
        controller.error(new Error("Unable to export this inbox."));
      }
    },
    async cancel() {
      await cursor.close();
    },
  });
  return new Response(stream, { headers: {
    "Content-Type": exportTypes[format],
    "Content-Disposition": `attachment; filename="taplify-leads-${pageId}.${format}"`,
    "Cache-Control": "private, no-store",
  } });
}
