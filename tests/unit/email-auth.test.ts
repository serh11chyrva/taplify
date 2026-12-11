import { randomBytes } from "node:crypto";
import { afterEach, expect, test, vi } from "vitest";
import { app } from "@/server/api/app";
import { googleUsername } from "@/server/google-username";

vi.mock("@/server/dashboard/lifecycle", () => ({ accountDeleted: async () => false }));

vi.mock("@/server/db/mongodb", () => ({
  getMongoClient: async () => ({
    db: () => ({ collection: () => ({ createIndex: async () => "username_1" }) }),
  }),
}));

vi.mock("@better-auth/mongo-adapter", async () => {
  const { memoryAdapter } = await import("better-auth/adapters/memory");
  return { mongodbAdapter: () => memoryAdapter({ user: [], account: [], session: [], verification: [] }) };
});

const origin = "http://localhost:3000";
const authUrl = `${origin}/api/auth`;

function postAuth(path: string, body: Record<string, unknown>, cookie?: string) {
  const headers = new Headers({ Origin: origin, "Content-Type": "application/json" });
  if (cookie) headers.set("Cookie", cookie);
  return app.request(`${authUrl}${path}`, { method: "POST", headers, body: JSON.stringify(body) });
}

function sessionCookie(response: Response) {
  const cookie = response.headers.getSetCookie().find((value) => value.startsWith("better-auth.session_token="));
  if (!cookie) throw new Error("Expected a session cookie.");
  expect(cookie).toMatch(/;\s*HttpOnly\b/i);
  return cookie.split(";", 1)[0];
}

afterEach(() => vi.unstubAllEnvs());

test("registers by email and signs in by email or username without Google credentials", async () => {
  vi.stubEnv("MONGODB_URI", "mongodb://localhost:27017/taplify");
  vi.stubEnv("MONGODB_DB_NAME", "taplify");
  vi.stubEnv("BETTER_AUTH_SECRET", randomBytes(32).toString("base64"));
  vi.stubEnv("BETTER_AUTH_URL", origin);
  vi.stubEnv("GOOGLE_CLIENT_ID", "");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "");

  const credentials = { email: "alex@example.com", password: "test-password-only" };
  const registration = { ...credentials, name: "  Alex Méndez  ", username: "Alex_42" };
  const shortPassword = await postAuth("/sign-up/email", { ...registration, password: "short" });
  expect(shortPassword.status).toBe(400);

  for (const username of [undefined, "", "алекс", "alex.42", "alex-42", "alex 42", "a".repeat(33), 42]) {
    const invalidUsername = await postAuth("/sign-up/email", { ...registration, username });
    expect(invalidUsername.status).toBe(400);
    expect(await invalidUsername.json()).toMatchObject({ code: "INVALID_USERNAME" });
  }

  const invalidName = await postAuth("/sign-up/email", { ...registration, name: "  " });
  expect(invalidName.status).toBe(400);
  expect(await invalidName.json()).toMatchObject({ code: "INVALID_PUBLIC_NAME" });

  const signUp = await postAuth("/sign-up/email", registration);
  expect(signUp.status).toBe(200);
  const { user } = await signUp.json();
  expect(user).toMatchObject({ email: credentials.email, name: "Alex Méndez", username: "alex_42", emailVerified: false });
  const getSession = (cookie: string) => app.request(`${authUrl}/get-session`, { headers: { Cookie: cookie } });
  const cookie = sessionCookie(signUp);
  expect(await (await getSession(cookie)).json()).toMatchObject({ user: { id: user.id, username: "alex_42" } });
  const update = await postAuth("/update-user", { username: "different_name" }, cookie);
  expect(update.status).toBe(200);
  expect(await (await getSession(cookie)).json()).toMatchObject({ user: { username: "different_name" } });
  const restoreUsername = await postAuth("/update-user", { username: "Alex_42" }, cookie);
  expect(restoreUsername.status).toBe(200);

  const duplicate = await postAuth("/sign-up/email", { ...registration, email: credentials.email.toUpperCase() });
  expect(duplicate.status).toBe(422);
  const taken = await postAuth("/sign-up/email", { ...registration, email: "other@example.com", username: "alex_42" });
  expect(taken.status).toBe(409);
  expect(await taken.json()).toMatchObject({ code: "USERNAME_TAKEN" });

  const usernameCredentials = { username: registration.username.toUpperCase(), password: credentials.password };
  for (const [method, body] of [["email", credentials], ["username", usernameCredentials]] as const) {
    const wrongPassword = await postAuth(`/sign-in/${method}`, { ...body, password: "incorrect-password" });
    expect(wrongPassword.status).toBe(401);

    const signIn = await postAuth(`/sign-in/${method}`, body);
    expect(signIn.status).toBe(200);
    expect(await signIn.json()).toMatchObject({ user: { id: user.id, username: "alex_42" } });
    const signedInCookie = sessionCookie(signIn);
    expect(await (await getSession(signedInCookie)).json()).toMatchObject({ user: { id: user.id } });
    const signOut = await postAuth("/sign-out", {}, signedInCookie);
    expect(signOut.status).toBe(200);
    expect(await (await getSession(signedInCookie)).json()).toBeNull();
  }
});

test("generates distinct ASCII usernames from Google profile names", () => {
  const name = "Олена Дяченко";
  const username = googleUsername(name);
  expect(username).toMatch(/^olena_dyachenko_[a-f0-9]{12}$/);
  expect(googleUsername(name)).not.toBe(username);
  expect(googleUsername("  🙌  ")).toMatch(/^user_[a-f0-9]{12}$/);
  expect(googleUsername("É".repeat(100))).toMatch(/^e{19}_[a-f0-9]{12}$/);
});
