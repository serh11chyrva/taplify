import "server-only";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { after } from "next/server";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { beginDeleteAccount, deleteAccount, runDeletionJobs } from "@/server/dashboard/deletion";
import { z } from "zod";
import { activeSessions, endSession } from "@/server/dashboard/account";
import { validate } from "@/server/dashboard/errors";
import { checkWriteOrigin, jsonBody } from "./dashboard";

export const accountApi = new Hono().basePath("/account");
accountApi.use("*", bodyLimit({ maxSize: 16384 }));
accountApi.use("*", async (c, next) => {
  c.header("Cache-Control", "private, no-store");
  if (c.req.method !== "GET") checkWriteOrigin(c.req.raw);
  await next();
});
accountApi.get("/sessions", async (c) => c.json(await activeSessions(c.req.raw.headers)));
accountApi.post("/sessions/end", async (c) => {
  const { id } = validate(z.object({ id: z.string().min(1).max(128) }), await jsonBody(c.req.raw));
  return c.json(await endSession(c.req.raw.headers, id));
});

accountApi.post("/deletion/start", async (c) => {
  const id = await beginDeleteAccount(c.req.raw.headers);
  setCookie(c, "taplify_delete_account", id, { path: "/api/account", httpOnly: true, sameSite: "Lax", secure: new URL(c.req.url).protocol === "https:", maxAge: 600 });
  return c.json({ ready: true });
});
accountApi.post("/delete", async (c) => {
  const result = await deleteAccount(c.req.raw.headers, getCookie(c, "taplify_delete_account") ?? "", await jsonBody(c.req.raw));
  deleteCookie(c, "taplify_delete_account", { path: "/api/account" });
  after(async () => { await runDeletionJobs(); });
  return c.json(result, 202);
});
