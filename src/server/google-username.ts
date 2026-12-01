import "server-only";
import { randomBytes } from "node:crypto";
import anyAscii from "any-ascii";
import { maxUsernameLength } from "@/lib/registration";

export function googleUsername(name: string) {
  const lettersAndDigits = name.normalize("NFC").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ");
  const base = anyAscii(lettersAndDigits)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  const suffix = `_${randomBytes(6).toString("hex")}`;
  const stem = (base || "user").slice(0, maxUsernameLength - suffix.length).replace(/_+$/, "");
  return `${stem}${suffix}`;
}
