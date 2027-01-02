"use client";
import { useState, type FormEvent } from "react";
import Link from "./dashboard-link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { dashboardRequest, jsonRequest, requestMessage } from "@/lib/dashboard/request";

export function DeleteAccount({ hasPassword, hasGoogle }: { hasPassword: boolean; hasGoogle: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState("");
  async function google() {
    setPending(true); setError("");
    try {
      await dashboardRequest("/api/account/deletion/start", jsonRequest("POST", {}));
      const result = await authClient.signIn.social({ provider: "google", callbackURL: "/dashboard/account/delete?confirmed=google", additionalParams: { prompt: "select_account" } });
      if (result.error) setError(result.error.message ?? "Unable to confirm Google sign-in.");
    } catch (problem) { setError(requestMessage(problem)); }
    finally { setPending(false); }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (pending) return;
    const password = String(new FormData(event.currentTarget).get("password") ?? "");
    setPending(true); setError("");
    try {
      if (password) await dashboardRequest("/api/account/deletion/start", jsonRequest("POST", {}));
      await dashboardRequest("/api/account/delete", jsonRequest("POST", { confirmation, password: password || undefined }));
      router.replace("/sign-in");
    } catch (problem) { setError(requestMessage(problem)); setPending(false); }
  }
  return <section className="mx-auto grid max-w-xl gap-5 px-4 py-10"><Link className="text-sm underline" href="/dashboard">Back to dashboard</Link><h1 className="text-3xl font-semibold">Delete account</h1>
    <p>Your account, every session, Personal organization and its pages, leads, analytics and files will be permanently removed. Transfer or delete your teams first.</p>
    {hasGoogle && <Button variant="outline" disabled={pending} onClick={() => void google()}>Confirm sign-in with Google</Button>}
    <form className="grid gap-4 rounded-xl border border-danger/40 bg-surface p-5" onSubmit={submit}>
      {hasPassword && <label className="grid gap-2 text-sm">Current password<input className="dashboard-input" name="password" type="password" autoComplete="current-password" maxLength={1024} /></label>}
      <label className="grid gap-2 text-sm">Type DELETE ACCOUNT to confirm<input className="dashboard-input" autoComplete="off" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></label>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <Button className="justify-self-start" disabled={pending || confirmation !== "DELETE ACCOUNT"}>{pending ? "Processing…" : "Permanently delete account"}</Button>
    </form>
  </section>;
}
