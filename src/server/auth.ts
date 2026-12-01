import "server-only";
import { createHash } from "node:crypto";
import { betterAuth } from "better-auth/minimal";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { username } from "better-auth/plugins/username";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import {
  isValidPublicName, isValidUsername, maxUsernameLength, publicNameError, usernameFormatError, usernameTakenError,
} from "@/lib/registration";
import { getMongoClient } from "@/server/db/mongodb";
import { getAuthEnv, getDatabaseEnv, getGoogleAuthEnv } from "@/server/env";
import { mailConfigured, sendTransactionalMail } from "@/server/dashboard/mail";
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
        if (ctx.path === "/update-user" && ctx.body?.username !== undefined) {
          throw new APIError("BAD_REQUEST", { code: "FIELD_NOT_ALLOWED", message: "Username can only be set during registration." });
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
