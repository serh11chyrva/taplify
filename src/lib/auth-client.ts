"use client";

import { inferAdditionalFields } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import type { getAuth } from "@/server/auth";

export const authClient = createAuthClient({
  plugins: [inferAdditionalFields<Awaited<ReturnType<typeof getAuth>>>()],
});
