import { timingSafeEqual } from "node:crypto";
import { runDeletionJobs } from "@/server/dashboard/deletion";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const expected = process.env.CRON_SECRET;
  const supplied = request.headers.get("authorization") ?? "";
  const token = "Bearer " + expected;
  if (!expected || Buffer.byteLength(supplied) !== Buffer.byteLength(token) || !timingSafeEqual(Buffer.from(supplied), Buffer.from(token))) return new Response("Unauthorized", { status: 401 });
  return Response.json(await runDeletionJobs(), { headers: { "Cache-Control": "no-store" } });
}
