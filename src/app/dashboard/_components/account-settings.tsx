"use client";
import { useEffect, useState, type FormEvent } from "react";
import Link from "./dashboard-link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { dashboardRequest, jsonRequest, requestMessage } from "@/lib/dashboard/request";
import type { activeSessions } from "@/server/dashboard/account";

type Sessions = Awaited<ReturnType<typeof activeSessions>>;
export function AccountSettings({ account }: { account: { name: string; email: string; username?: string | null } }) {
  const router = useRouter();
  const [sessions, setSessions] = useState<Sessions>();
  const [pending, setPending] = useState("");
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const [now, setNow] = useState(0);
  useEffect(() => {
    let alive = true;
    dashboardRequest<Sessions>("/api/account/sessions").then((value) => { if (alive) setSessions(value); }).catch((problem) => { if (alive) setError(requestMessage(problem)); });
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => { alive = false; window.clearInterval(timer); };
  }, []);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    setPending("profile"); setError(""); setFeedback("");
    try {
      const result = await authClient.updateUser({ name: String(data.get("name")), username: String(data.get("username")) });
      if (result.error) { setError(result.error.message ?? "Unable to save profile."); return; }
      setFeedback("Profile saved."); router.refresh();
    } catch { setError("Unable to save profile. Please try again."); }
    finally { setPending(""); }
  }
  async function end(id: string) {
    if (pending) return;
    setPending(id); setError("");
    try {
      await dashboardRequest("/api/account/sessions/end", jsonRequest("POST", { id }));
      setSessions(await dashboardRequest<Sessions>("/api/account/sessions"));
    } catch (problem) { setError(requestMessage(problem)); }
    finally { setPending(""); }
  }
  const eligible = sessions && now >= Date.parse(sessions.canRevokeAt);
  return <div className="grid max-w-2xl gap-5">
    <form className="grid gap-4 rounded-xl border bg-surface p-5" onSubmit={save}>
      <h2 className="font-semibold">Profile</h2>
      <label className="grid gap-2 text-sm">Public name<input className="dashboard-input" name="name" defaultValue={account.name} maxLength={100} required /></label>
      <label className="grid gap-2 text-sm">Username<input className="dashboard-input" name="username" defaultValue={account.username ?? ""} maxLength={32} pattern="[A-Za-z0-9_]+" required autoCapitalize="none" /></label>
      <p className="break-all text-sm text-muted-foreground">{account.email}</p>
      <Button className="justify-self-start" disabled={Boolean(pending)}>{pending === "profile" ? "Saving…" : "Save profile"}</Button>
      {feedback && <p role="status" className="text-sm">{feedback}</p>}
    </form>
    <section className="grid gap-3 rounded-xl border bg-surface p-5"><h2 className="font-semibold">Active sessions</h2>
      {!sessions && <p role="status">{error ? "Sessions could not be loaded. Reload this page to try again." : "Loading sessions…"}</p>}
      {sessions && !eligible && <p className="text-sm text-muted-foreground">You can end other sessions after {new Date(sessions.canRevokeAt).toLocaleString()}.</p>}
      <ul className="divide-y">{sessions?.sessions.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
        <div><p>{item.label}{item.current && " · This session"}</p><p className="text-muted-foreground">Signed in {new Date(item.signedInAt).toLocaleString()}</p></div>
        {!item.current && <Button type="button" variant="outline" size="sm" disabled={!eligible || Boolean(pending)} onClick={() => void end(item.id)}>{pending === item.id ? "Ending…" : "End session"}</Button>}
      </li>)}</ul>
    </section>
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    <section className="grid gap-3 rounded-xl border border-danger/40 bg-surface p-5"><h2 className="font-semibold">Delete account</h2><p className="text-sm text-muted-foreground">Permanently delete your account and Personal organization. Transfer or delete your teams first.</p><Link className="dashboard-nav-link w-fit text-danger" href="/dashboard/account/delete">Delete account</Link></section>
  </div>;
}
