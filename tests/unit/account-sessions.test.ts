import { afterEach, expect, test, vi } from "vitest";
import { activeSessions, endSession } from "@/server/dashboard/account";

const state = vi.hoisted(() => ({
  current: { user: { id: "user-1" }, session: { id: "current", createdAt: new Date("2026-12-10T12:00:00Z") } },
  sessions: [
    { id: "current", userId: "user-1", token: "current-secret", userAgent: "Chrome/100 Windows", createdAt: new Date("2026-12-10T12:00:00Z"), expiresAt: new Date("2026-12-20T12:00:00Z") },
    { id: "other", userId: "user-1", token: "other-secret", userAgent: "Firefox/100 Linux", createdAt: new Date("2026-12-09T12:00:00Z"), expiresAt: new Date("2026-12-20T12:00:00Z") },
  ],
  revoke: vi.fn(),
}));
vi.mock("@/server/services/session", () => ({ getSession: async () => state.current }));
vi.mock("@/server/auth", () => ({ getAuth: async () => ({ $context: Promise.resolve({ internalAdapter: { listSessions: async () => state.sessions } }), api: { revokeSession: state.revoke } }) }));
afterEach(() => { vi.useRealTimers(); vi.clearAllMocks(); });

test("shows sessions during the first day without exposing tokens", async () => {
  vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-10T13:00:00Z"));
  const result = await activeSessions(new Headers());
  expect(result.sessions).toHaveLength(2);
  expect(result.sessions[0]).toMatchObject({ current: true, label: "Chrome · Windows" });
  expect(JSON.stringify(result)).not.toContain("secret");
  expect(result.canRevokeAt).toBe("2026-12-11T12:00:00.000Z");
});

test("denies remote revocation until exactly 24 hours after the current login", async () => {
  vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-11T11:59:59.999Z"));
  await expect(endSession(new Headers(), "other")).rejects.toMatchObject({ code: "SESSION_TOO_NEW" });
  expect(state.revoke).not.toHaveBeenCalled();
  vi.setSystemTime(new Date("2026-12-11T12:00:00Z"));
  await expect(endSession(new Headers(), "other")).resolves.toEqual({ ended: true });
  expect(state.revoke).toHaveBeenCalledWith({ headers: expect.any(Headers), body: { token: "other-secret" } });
});

test("rejects the current session and session IDs outside the caller's active list", async () => {
  vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-11T13:00:00Z"));
  for (const id of ["current", "someone-else"]) await expect(endSession(new Headers(), id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect(state.revoke).not.toHaveBeenCalled();
});
