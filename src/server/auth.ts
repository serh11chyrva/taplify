import "server-only";
import { createHash } from "node:crypto";
import { betterAuth } from "better-auth/minimal";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { username } from "better-auth/plugins/username";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import {
  isValidPublicName, isValidUsername, maxUsernameLength, publicNameError, usernameFormatError, usernameTakenError,
} from "@/lib/registration";
import { getMongoClient } from "@/server/db/mongodb";
import { getAuthEnv, getDatabaseEnv, getGoogleAuthEnv } from "@/server/env";
import { mailConfigured, sendTransactionalMail } from "@/server/dashboard/mail";
import { accountDeleted } from "@/server/dashboard/lifecycle";
import { googleUsername } from "@/server/google-username";

async function createAuth() {
  const env = getAuthEnv();
  const google = getGoogleAuthEnv();
  const client = await getMongoClient();
  const db = client.db(getDatabaseEnv().MONGODB_DB_NAME);
  // Keep legacy users without usernames outside the unique index.
  await db.collection("user").createIndex(
    { username: 1 },
    { unique: true, partialFilterExpression: { username: { $gte: "" } } },
  );

  const { id, endpoints: { signInUsername }, $ERROR_CODES } = username({
    displayUsername: false,
    minUsernameLength: 1,
    maxUsernameLength,
    usernameValidator: isValidUsername,
  });

  return betterAuth({
    appName: "Taplify",
    disabledPaths: ["/list-sessions"],
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    database: mongodbAdapter(db, { client }),
    // Taplify's registration hooks manage the username field and its index.
    plugins: [{ id, endpoints: { signInUsername }, $ERROR_CODES }],
    advanced: process.env.VERCEL === "1" ? { ipAddress: { ipAddressHeaders: ["x-vercel-forwarded-for"] } } : undefined,
    socialProviders: google ? {
      google: { clientId: google.GOOGLE_CLIENT_ID, clientSecret: google.GOOGLE_CLIENT_SECRET },
    } : {},
    user: {
      additionalFields: { username: { type: "string", required: false } },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        const remoteRevocation = ["/revoke-session", "/revoke-other-sessions", "/revoke-sessions"].includes(ctx.path)
          || (ctx.path === "/change-password" && ctx.body?.revokeOtherSessions === true);
        if (remoteRevocation) {
          const session = await getSessionFromCtx(ctx, { disableCookieCache: true });
          if (!session || Date.now() - new Date(session.session.createdAt).getTime() < 86400000) {
            throw new APIError("FORBIDDEN", { code: "SESSION_TOO_NEW", message: "Wait 24 hours after signing in to end other sessions." });
          }
        }
        if (ctx.path === "/update-user") {
          const session = await getSessionFromCtx(ctx, { disableCookieCache: true });
          if (!session || await accountDeleted(session.user.id)) throw new APIError("UNAUTHORIZED", { message: "Sign in to continue." });
          const body = { ...ctx.body };
          if (body.name !== undefined) {
            if (!isValidPublicName(body.name)) throw new APIError("BAD_REQUEST", { code: "INVALID_PUBLIC_NAME", message: publicNameError });
            body.name = body.name.trim();
          }
          if (body.username !== undefined) {
            if (!isValidUsername(body.username)) throw new APIError("BAD_REQUEST", { code: "INVALID_USERNAME", message: usernameFormatError });
            body.username = body.username.toLowerCase();
            const existing = await ctx.context.adapter.findOne<{ id: string }>({ model: "user", where: [{ field: "username", value: body.username }] });
            if (existing && existing.id !== session.user.id) throw new APIError("CONFLICT", { code: "USERNAME_TAKEN", message: usernameTakenError });
          }
          return { context: { body } };
        }
        if (ctx.path !== "/sign-up/email") return;

        const { name, username } = ctx.body;
        if (!isValidPublicName(name)) {
          throw new APIError("BAD_REQUEST", { code: "INVALID_PUBLIC_NAME", message: publicNameError });
        }
        if (!isValidUsername(username)) {
          throw new APIError("BAD_REQUEST", { code: "INVALID_USERNAME", message: usernameFormatError });
        }
        return { context: { body: { ...ctx.body, name: name.trim(), username: username.toLowerCase() } } };
      }),
    },
    databaseHooks: {
      session: {
        create: {
          async before(session) {
            if (await accountDeleted(session.userId)) return false;
          },
        },
      },
      user: {
        create: {
          async before(user, ctx) {
            if (typeof user.username !== "string") {
              const name = user.name.trim() || "Taplify user";
              return { data: { name, username: googleUsername(user.name) } };
            }

            const existing = await ctx?.context.adapter.findOne({
              model: "user",
              where: [{ field: "username", value: user.username }],
            });
            if (existing) {
              throw new APIError("CONFLICT", { code: "USERNAME_TAKEN", message: usernameTakenError });
            }
          },
        },
      },
    },
    emailAndPassword: { enabled: true, requireEmailVerification: false, autoSignIn: true },
    emailVerification: mailConfigured() ? {
      sendOnSignUp: false,
      sendOnSignIn: false,
      expiresIn: 3600,
      async sendVerificationEmail({ user, url, token }) {
        await sendTransactionalMail({
          recipient: user.email,
          subject: "Verify your Taplify email address",
          text: `Verify your email address to continue in Taplify:\n\n${url}\n\nThis link expires in one hour.`,
          requestKey: `verify-${createHash("sha256").update(token).digest("hex")}`,
        });
      },
    } : undefined,
    account: { accountLinking: { requireLocalEmailVerified: true } },
  });
}

const cache = globalThis as typeof globalThis & {
  taplifyAuth?: ReturnType<typeof createAuth>;
};

export function getAuth() {
  cache.taplifyAuth ??= createAuth().catch((error: unknown) => {
    cache.taplifyAuth = undefined;
    throw error;
  });
  return cache.taplifyAuth;
}
