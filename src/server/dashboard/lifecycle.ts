import "server-only";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { getMongoClient } from "@/server/db/mongodb";
import { getDatabaseEnv } from "@/server/env";
import { DashboardError, isDuplicateKey } from "./errors";

export async function lifecycleDb() {
  return (await getMongoClient()).db(getDatabaseEnv().MONGODB_DB_NAME);
}

// Leases serialize mutations across server instances. Failed requests release them on expiry.
export async function withLifecycleLock<T>(key: string, action: () => Promise<T>): Promise<T> {
  const locks = (await lifecycleDb()).collection<{ _id: string; token: string; expiresAt: Date }>("lifecycle_locks");
  const token = randomUUID();
  // Retry only acquisition so concurrent requests can reach their own idempotency checks.
  const deadline = Date.now() + 2000;
  for (let backoff = 20; ; backoff = Math.min(backoff * 2, 200)) {
    try {
      await locks.updateOne(
        { _id: key, expiresAt: { $lte: new Date() } },
        { $set: { token, expiresAt: new Date(Date.now() + 300000) } },
        { upsert: true },
      );
      break;
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;
      const remaining = deadline - Date.now();
      if (remaining <= 0) throw new DashboardError(409, "BUSY", "Another operation is in progress. Please try again.");
      await delay(Math.min(backoff, remaining));
    }
  }
  try { return await action(); }
  finally { await locks.deleteOne({ _id: key, token }); }
}

export async function accountDeleted(userId: string) {
  return Boolean(await (await lifecycleDb()).collection<{ _id: string }>("deleted_accounts").findOne({ _id: userId }));
}
