import "server-only";
import { cache } from "react";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { draftSchema } from "@/lib/dashboard/draft";
import { pageForm } from "@/lib/dashboard/forms";
import { leadNoteMaxLength, leadStatus, type Lead, type LeadFilters } from "@/lib/dashboard/leads";
import { resourceId } from "@/lib/dashboard/organizations";
import { escapeRegex } from "@/lib/dashboard/pages";
import { connectMongoose } from "@/server/db/mongoose";
import { getLeadModel, type LeadRecord } from "@/server/db/models/lead";
import { DashboardError, missingResource, validate } from "./errors";
import { requirePage } from "./pages";
import { formPublicationDate, formVersionHash } from "./publication";

const inboxPageSize = 25;
export const leadSelection = z.array(resourceId).min(1).max(inboxPageSize).transform((ids) => [...new Set(ids)]);
const noteInput = z.object({ text: z.string().trim().min(1, "Enter a note.").max(leadNoteMaxLength) });
const leadPatch = z.object({ status: leadStatus.optional(), read: z.boolean().optional() })
  .refine((patch) => patch.status !== undefined || patch.read !== undefined, "Choose a change to save.");

export function leadDto(lead: LeadRecord): Lead {
  return {
    id: lead._id, status: lead.status, readAt: lead.readAt?.toISOString() ?? null, submittedAt: lead.submittedAt.toISOString(),
    formVersion: lead.formVersion, answers: lead.answers, source: lead.source ?? null,
  };
}

export function leadQuery(organizationId: string, pageId: string, filters: LeadFilters) {
  const search = { $regex: escapeRegex(filters.search), $options: "i" };
  const until = filters.to ? new Date(new Date(`${filters.to}T00:00:00.000Z`).getTime() + 86400 * 1000) : undefined;
  return {
    organizationId, pageId,
    status: filters.status ?? { $ne: "archived" as const },
    ...(filters.read ? { readAt: filters.read === "unread" ? null : { $ne: null } } : {}),
    ...(filters.search ? { $or: [{ "answers.value": search }, { source: search }] } : {}),
    ...(filters.from || until ? { submittedAt: {
      ...(filters.from ? { $gte: new Date(`${filters.from}T00:00:00.000Z`) } : {}),
      ...(until ? { $lt: until } : {}),
    } } : {}),
  };
}

export async function requireInbox(userId: string, organizationId: string, pageId: string, permission: "leads:manage" | "leads:delete" | "leads:export" = "leads:manage") {
  return requirePage(userId, organizationId, pageId, permission);
}

function leadKey(organizationId: string, pageId: string, leadId: string) {
  if (!resourceId.safeParse(leadId).success) throw missingResource();
  return { _id: leadId, organizationId, pageId };
}

// Share a single count between the authorized project layout and inbox in each server render.
export const countUnreadLeads = cache(async (organizationId: string, pageId: string) =>
  getLeadModel().countDocuments({ organizationId, pageId, status: { $ne: "archived" }, readAt: null }).exec()
);

export async function listLeads(userId: string, organizationId: string, pageId: string, filters: LeadFilters) {
  await requireInbox(userId, organizationId, pageId);
  const size = inboxPageSize;
  const query = leadQuery(organizationId, pageId, filters);
  const [items, total, unread] = await Promise.all([
    getLeadModel().find(query).sort({ submittedAt: -1, _id: 1 }).skip((filters.page - 1) * size).limit(size).lean(),
    getLeadModel().countDocuments(query),
    countUnreadLeads(organizationId, pageId),
  ]);
  return { items: items.map(leadDto), total, unread, size };
}

export async function readLead(userId: string, organizationId: string, pageId: string, leadId: string) {
  const { page } = await requireInbox(userId, organizationId, pageId);
  const record = await getLeadModel().findOne(leadKey(organizationId, pageId, leadId)).select("+notes").lean();
  if (!record) throw missingResource();
  let { formHash, formPublishedAt } = record;
  if (!formHash && record.formVersion === page.formVersion && page.publishedDraft) {
    const form = pageForm(draftSchema.parse(page.publishedDraft));
    if (form) formHash = formVersionHash(record.formVersion, form);
    formPublishedAt = formPublicationDate(page);
  }
  const notes = (record.notes ?? []).map((note) => ({
    ...note, createdAt: note.createdAt.toISOString(), editedAt: note.editedAt?.toISOString(),
  })).reverse();
  return { ...leadDto(record), formHash, formPublishedAt: formPublishedAt?.toISOString(), notes };
}

export async function addLeadNote(
  author: { id: string; name: string }, organizationId: string, pageId: string, leadId: string, input: unknown,
) {
  await requireInbox(author.id, organizationId, pageId);
  const { text } = validate(noteInput, input);
  const note = { id: randomUUID(), text, authorId: author.id, authorName: author.name, createdAt: new Date() };
  const result = await getLeadModel().updateOne(leadKey(organizationId, pageId, leadId), { $push: { notes: note } });
  if (!result.matchedCount) throw missingResource();
  return note;
}

export async function changeLeadNote(
  userId: string, organizationId: string, pageId: string, leadId: string, noteId: string,
  action: { type: "edit"; input: unknown } | { type: "delete" },
) {
  const { organization } = await requireInbox(userId, organizationId, pageId);
  if (!resourceId.safeParse(noteId).success) throw missingResource();
  const key = leadKey(organizationId, pageId, leadId);
  const model = getLeadModel();
  const lead = await model.findOne(key).select("notes").lean();
  const note = lead?.notes?.find((item) => item.id === noteId);
  if (!note) throw missingResource();
  if (note.authorId !== userId && !(action.type === "delete" && organization.role === "owner")) {
    throw new DashboardError(403, "FORBIDDEN", "You do not have permission to change this note.");
  }

  if (action.type === "delete") {
    const result = await model.updateOne(key, { $pull: { notes: { id: noteId } } });
    if (!result.modifiedCount) throw missingResource();
    return { deleted: true };
  }

  const { text } = validate(noteInput, action.input);
  if (text === note.text) return { updated: false };
  const result = await model.updateOne(
    { ...key, "notes.id": noteId },
    { $set: { "notes.$.text": text, "notes.$.editedAt": new Date() } },
  );
  if (!result.matchedCount) throw missingResource();
  return { updated: true };
}

function leadChanges({ read, status }: z.infer<typeof leadPatch>) {
  return {
    ...(status ? { status } : {}),
    ...(read !== undefined ? { readAt: read ? { $ifNull: ["$readAt", new Date()] } : null } : {}),
  };
}

function requireCompleteSelection(count: number, ids: string[]) {
  if (count !== ids.length) {
    throw new DashboardError(409, "SELECTION_CHANGED", "Some inquiries are no longer available. Reload the list and try again.");
  }
}

export async function updateLeads(userId: string, organizationId: string, pageId: string, input: unknown) {
  await requireInbox(userId, organizationId, pageId);
  const patch = validate(leadPatch.safeExtend({ ids: leadSelection }), input);
  const mongoose = await connectMongoose();
  return mongoose.connection.transaction(async (session) => {
    const result = await getLeadModel().updateMany(
      { organizationId, pageId, _id: { $in: patch.ids } },
      [{ $set: leadChanges(patch) }],
      { session, updatePipeline: true },
    );
    requireCompleteSelection(result.matchedCount, patch.ids);
    return { updated: result.modifiedCount };
  });
}

export async function removeLeads(userId: string, organizationId: string, pageId: string, input: unknown) {
  await requireInbox(userId, organizationId, pageId, "leads:delete");
  const { ids } = validate(z.object({ ids: leadSelection }), input);
  const mongoose = await connectMongoose();
  return mongoose.connection.transaction(async (session) => {
    const result = await getLeadModel().deleteMany({ organizationId, pageId, _id: { $in: ids } }, { session });
    requireCompleteSelection(result.deletedCount, ids);
    return { deleted: result.deletedCount };
  });
}

export async function updateLead(userId: string, organizationId: string, pageId: string, leadId: string, input: unknown) {
  await requireInbox(userId, organizationId, pageId);
  const changes = leadChanges(validate(leadPatch, input));
  const record = await getLeadModel().findOneAndUpdate(
    leadKey(organizationId, pageId, leadId), [{ $set: changes }],
    { returnDocument: "after", updatePipeline: true },
  ).lean();
  if (!record) throw missingResource();
  return leadDto(record);
}

export async function removeLead(userId: string, organizationId: string, pageId: string, leadId: string) {
  await requireInbox(userId, organizationId, pageId, "leads:delete");
  const result = await getLeadModel().deleteOne(leadKey(organizationId, pageId, leadId));
  if (!result.deletedCount) throw missingResource();
  return { deleted: true };
}
