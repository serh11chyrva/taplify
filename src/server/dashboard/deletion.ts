import "server-only";
import { getMongoClient } from "@/server/db/mongodb";
import { limitPublicRequest } from "./rate-limit";
import { randomUUID } from "node:crypto";
import type { Document } from "mongodb";
import { z } from "zod";
import { getAuth } from "@/server/auth";
import { discardImage } from "@/server/storage/blob";
import { requireOrganization } from "./organizations";
import { accountSession } from "./account";
import { DashboardError, validate } from "./errors";
import { lifecycleDb, withLifecycleLock } from "./lifecycle";

type Job = { _id: string; actorId: string; organizationId: string; pageIds: string[]; kind: "pages" | "organization" | "account"; createdAt: Date; completedAt?: Date };
const deletionInput = z.object({ requestId: z.uuid(), confirmation: z.string().max(128) });

export async function deleteWorkspace(actorId: string, organizationId: string, raw: unknown, pagesOnly: boolean) {
  const input = validate(deletionInput, raw);
  const db = await lifecycleDb();
  const jobs = db.collection<Job>("deletion_jobs");
  const existing = await jobs.findOne({ _id: input.requestId });
  if (existing) {
    if (existing.actorId !== actorId || existing.organizationId !== organizationId || existing.kind !== (pagesOnly ? "pages" : "organization")) throw new DashboardError(409, "DELETION_CONFLICT", "This request has already been used.");
    return { accepted: true };
  }
  const org = await requireOrganization(actorId, organizationId, "workspace:manage");
  if (org.personal !== pagesOnly) throw new DashboardError(403, "INVALID_ACTION", "Use Delete all pages for your Personal organization.");
  if (input.confirmation !== (pagesOnly ? "DELETE ALL PAGES" : org.name)) throw new DashboardError(422, "CONFIRMATION_MISMATCH", "Enter the confirmation exactly as shown.");
  const client = await getMongoClient();
  const session = client.startSession();
  try {
    await session.withTransaction(async () => {
      const pages = await db.collection<Document & { _id: string }>("pages").find({ organizationId }, { session, projection: { _id: 1 } }).toArray();
      const pageIds = pages.map((page) => page._id);
      await jobs.insertOne({ _id: input.requestId, actorId, organizationId, pageIds, kind: pagesOnly ? "pages" : "organization", createdAt: new Date() }, { session });
      if (!pagesOnly) await db.collection<Document & { _id: string }>("organizations").updateOne({ _id: organizationId }, { $set: { deleting: true } }, { session });
      await db.collection<Document & { _id: string }>("pages").updateMany({ _id: { $in: pageIds } }, { $set: { deleting: true, publishedAt: null } }, { session });
    });
  } finally { await session.endSession(); }
  return { accepted: true };
}

export async function beginDeleteAccount(headers: Headers) {
  const current = await accountSession(headers);
  const db = await lifecycleDb();
  const owned = await db.collection("organization_memberships").find({ userId: current.user.id, role: "owner" }).toArray();
  const teams = await db.collection<Document & { _id: string }>("organizations").find({ _id: { $in: owned.map((item) => String(item.organizationId)) }, personalOwnerId: { $exists: false } }).toArray();
  if (teams.length) throw new DashboardError(409, "OWNED_TEAMS", "Transfer or delete your teams before deleting your account.");
  await db.collection("account_deletion_intents").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  const id = randomUUID();
  await db.collection<{ _id: string; userId: string; sessionId: string; createdAt: Date; expiresAt: Date }>("account_deletion_intents").insertOne({ _id: id, userId: current.user.id, sessionId: current.session.id, createdAt: new Date(), expiresAt: new Date(Date.now() + 600000) });
  return id;
}

export async function deleteAccount(headers: Headers, intentId: string, raw: unknown) {
  const { password, confirmation } = validate(z.object({ password: z.string().max(1024).optional(), confirmation: z.literal("DELETE ACCOUNT") }), raw);
  const current = await accountSession(headers);
  return withLifecycleLock("user:" + current.user.id, async () => {
    const db = await lifecycleDb();
    const intent = await db.collection<{ _id: string; userId: string; sessionId: string; createdAt: Date; expiresAt: Date }>("account_deletion_intents").findOne({ _id: intentId, userId: current.user.id, expiresAt: { $gt: new Date() } });
    if (!intent || confirmation !== "DELETE ACCOUNT") throw new DashboardError(403, "CONFIRMATION_REQUIRED", "Start account deletion again.");
    const auth = await getAuth();
    const context = await auth.$context;
    await limitPublicRequest(new Request("https://taplify.local", { headers }), "account-deletion-confirmation", current.user.id, 5);
    if (password) {
      const credential = await context.internalAdapter.findCredentialAccount(current.user.id);
      if (!credential?.password || !await context.password.verify({ hash: credential.password, password })) throw new DashboardError(403, "INVALID_PASSWORD", "Check your current password.");
    } else {
      const accounts = await context.internalAdapter.findAccounts(current.user.id);
      if (!accounts.some((account) => account.providerId === "google") || current.session.id === intent.sessionId || new Date(current.session.createdAt) < intent.createdAt) throw new DashboardError(403, "REAUTHENTICATION_REQUIRED", "Sign in again with Google to confirm deletion.");
    }
    const memberships = await db.collection("organization_memberships").find({ userId: current.user.id, role: "owner" }).toArray();
    const teams = await db.collection<Document & { _id: string }>("organizations").countDocuments({ _id: { $in: memberships.map((item) => String(item.organizationId)) }, personalOwnerId: { $exists: false } });
    if (teams) throw new DashboardError(409, "OWNED_TEAMS", "Transfer or delete your teams before deleting your account.");
    const personal = await db.collection<Document & { _id: string }>("organizations").findOne({ personalOwnerId: current.user.id });
    // Persist the cutoff before ending sessions so cleanup can continue without a signed-in user.
    const transaction = (await getMongoClient()).startSession();
    try {
      await transaction.withTransaction(async () => {
        await db.collection<{ _id: string }>("deleted_accounts").updateOne({ _id: current.user.id }, { $setOnInsert: { _id: current.user.id } }, { upsert: true, session: transaction });
        await db.collection<Job>("deletion_jobs").updateOne({ _id: "account:" + current.user.id }, { $setOnInsert: { actorId: current.user.id, organizationId: personal?._id ?? "", pageIds: [], kind: "account", createdAt: new Date() } }, { upsert: true, session: transaction });
      });
    } finally { await transaction.endSession(); }
    try { await context.internalAdapter.deleteUserSessions(current.user.id); }
    catch { console.error(JSON.stringify({ event: "account_session_cleanup_pending" })); }
    return { accepted: true };
  });
}

export async function runDeletionJobs() {
  const db = await lifecycleDb();
  const jobs = db.collection<Job>("deletion_jobs");
  const pending = await jobs.find({ completedAt: { $exists: false } }).sort({ createdAt: 1 }).limit(20).toArray();
  for (const job of pending) {
    try {
      await withLifecycleLock("organization:" + job.organizationId, async () => {
        if (job.kind === "account" && job.organizationId) {
          const org = db.collection<Document & { _id: string }>("organizations");
          await org.updateOne({ _id: job.organizationId }, { $set: { deleting: true } });
          job.pageIds = (await db.collection<Document & { _id: string }>("pages").find({ organizationId: job.organizationId }, { projection: { _id: 1 } }).toArray()).map((item) => item._id);
        }
        const pages = { pageId: { $in: job.pageIds } };
        for (const name of ["leads", "submission_receipts", "lead_columns", "page_events"]) await db.collection(name).deleteMany(pages);
        await db.collection<Document & { _id: string }>("pages").deleteMany({ _id: { $in: job.pageIds } });
        if (job.kind !== "pages" && job.organizationId) {
          const assets = db.collection("media_assets");
          for await (const asset of assets.find({ organizationId: job.organizationId })) {
            await discardImage(String(asset.url));
            await assets.deleteOne({ _id: asset._id });
          }
          await db.collection("organization_invitations").deleteMany({ organizationId: job.organizationId });
          await db.collection("organization_memberships").deleteMany({ organizationId: job.organizationId });
          await db.collection("ownership_transfers").deleteMany({ organizationId: job.organizationId });
          await db.collection<Document & { _id: string }>("organizations").deleteOne({ _id: job.organizationId });
        }
        if (job.kind === "account") {
          await db.collection("organization_memberships").deleteMany({ userId: job.actorId });
          await db.collection("lead_columns").deleteMany({ userId: job.actorId });
          await db.collection("organization_invitations").updateMany({ acceptedBy: job.actorId }, { $unset: { acceptedBy: "" } });
          await db.collection("media_assets").updateMany({ ownerId: job.actorId }, { $unset: { ownerId: "" } });
          const context = await (await getAuth()).$context;
          await context.internalAdapter.deleteUserSessions(job.actorId);
          await context.internalAdapter.deleteUser(job.actorId);
          await db.collection("account_deletion_intents").deleteMany({ userId: job.actorId });
        }
        await jobs.updateOne({ _id: job._id }, { $set: { completedAt: new Date() }, $unset: { pageIds: "" } });
      });
    } catch { console.error(JSON.stringify({ event: "deletion_cleanup_pending", jobId: job._id })); }
  }
  return { processed: pending.length };
}
