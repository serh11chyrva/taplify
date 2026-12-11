import "server-only";
import { getAuth } from "@/server/auth";
import { getSession } from "@/server/services/session";
import { DashboardError } from "./errors";

export async function accountSession(headers: Headers) {
  const session = await getSession(headers);
  if (!session) throw new DashboardError(401, "UNAUTHENTICATED", "Sign in to continue.");
  return session;
}

export async function activeSessions(headers: Headers) {
  const current = await accountSession(headers);
  const context = await (await getAuth()).$context;
  const sessions = await context.internalAdapter.listSessions(current.user.id, { onlyActiveSessions: true });
  return {
    canRevokeAt: new Date(new Date(current.session.createdAt).getTime() + 86400000).toISOString(),
    sessions: sessions.filter((item) => new Date(item.expiresAt).getTime() > Date.now()).map((item) => {
      const agent = item.userAgent ?? "";
      const browser = agent.includes("Edg/") ? "Edge" : agent.includes("Firefox/") ? "Firefox" : agent.includes("Chrome/") ? "Chrome" : agent.includes("Safari/") ? "Safari" : "Unknown browser";
      const system = /Android/.test(agent) ? "Android" : /iPhone|iPad/.test(agent) ? "iOS" : /Windows/.test(agent) ? "Windows" : /Macintosh/.test(agent) ? "macOS" : /Linux/.test(agent) ? "Linux" : "Unknown system";
      return { id: item.id, label: browser + " · " + system, signedInAt: new Date(item.createdAt).toISOString(), current: item.id === current.session.id };
    }),
  };
}

export async function endSession(headers: Headers, id: string) {
  const current = await accountSession(headers);
  if (Date.now() < new Date(current.session.createdAt).getTime() + 86400000) {
    throw new DashboardError(403, "SESSION_TOO_NEW", "Wait 24 hours after signing in to end other sessions.");
  }
  const auth = await getAuth();
  const sessions = await (await auth.$context).internalAdapter.listSessions(current.user.id, { onlyActiveSessions: true });
  const target = sessions.find((item) => item.id === id && item.id !== current.session.id);
  if (!target) throw new DashboardError(404, "NOT_FOUND", "This session is unavailable.");
  await auth.api.revokeSession({ headers, body: { token: target.token } });
  return { ended: true };
}
