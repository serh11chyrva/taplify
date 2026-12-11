import "server-only";
import { randomUUID } from "node:crypto";
import { getMongoClient } from "@/server/db/mongodb";
import { getDatabaseEnv } from "@/server/env";
import { DashboardError } from "./errors";

export async function lifecycleDb() {
  return (await getMongoClient()).db(getDatabaseEnv().MONGODB_DB_NAME);
}

// Leases serialize mutations across server instances. Failed requests release them on expiry.
export async function withLifecycleLock<T>(key: string, action: () => Promise<T>): Promise<T> {
  const locks = (await lifecycleDb()).collection<{ _id: string; token: string; expiresAt: Date }>("lifecycle_locks");
  const token = randomUUID();
  try {
    await locks.updateOne({ _id: key, expiresAt: { $lte: new Date() } }, { $set: { token, expiresAt: new Date(Date.now() + 300000) } }, { upsert: true });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === 11000) throw new DashboardError(409, "BUSY", "Another operation is in progress. Please try again.");
    throw error;
  }
  try { return await action(); }
  finally { await locks.deleteOne({ _id: key, token }); }
}

export async function accountDeleted(userId: string) {
  return Boolean(await (await lifecycleDb()).collection<{ _id: string }>("deleted_accounts").findOne({ _id: userId }));
}
