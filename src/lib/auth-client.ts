"use client";

import { inferAdditionalFields, InferServerPlugin } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import type { getAuth } from "@/server/auth";

type TaplifyAuth = Awaited<ReturnType<typeof getAuth>>;

export const authClient = createAuthClient({
  plugins: [inferAdditionalFields<TaplifyAuth>(), InferServerPlugin<TaplifyAuth, "username">()],
});
