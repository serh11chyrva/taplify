import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { compactId, expandId, legacyDashboardPath } from "@/lib/dashboard/paths";

const id = "11bbc987-ab19-4aaa-a516-df4d5fb863f8";
const short = "EbvJh6sZSqqlFt9NX7hj-A";
const organization = "0d76d425-98f9-4457-9839-cb9f198538dd";
const page = "ed397af3-fad9-423c-8980-d5e9a7f032d8";
const oldPage = `${organization}/pages/${page}`;
const orgPath = "org/DXbUJZj5RFeYOcufGYU43Q";
const projectPath = "pages/7Tl68_rZQjyJgNXpp_Ay2A";

test("encodes all UUID bytes as unpadded Base64URL", () => {
  expect(compactId(id)).toBe(short);
  for (const value of [id, randomUUID(), "ffffffff-ffff-4fff-bfff-ffffffffffff"]) {
    const encoded = compactId(value);
    expect(encoded).toEqual(Buffer.from(value.replaceAll("-", ""), "hex").toString("base64url"));
    expect(expandId(encoded)).toBe(value);
  }
});

test.each([id, "", short.slice(1), short + "==", short.replace("-", "+"), short.slice(0, -1) + "B", "B".repeat(21) + "A"])(
  "rejects malformed or non-canonical route IDs (%s)", (value) => {
    expect(expandId(value)).toBeNull();
  },
);

test.each([
  [organization, orgPath],
  [`${organization}/account`, "account"],
  [`${organization}/settings`, `${orgPath}/settings`],
  [`${organization}/analytics`, `${orgPath}/analytics`],
  [`${organization}/pages/new`, `${orgPath}/pages/new`],
  [oldPage, projectPath],
  [`${oldPage}/focus`, projectPath],
  ...["editor", "preview", "settings", "analytics", "leads"].map((tab) => [`${oldPage}/${tab}`, `${projectPath}/${tab}`]),
  [`${oldPage}/leads/${id}`, `leads/${short}`],
  [`invitations/${id}`, `invitations/${short}`],
])("redirects the old dashboard path %s once", (before, after) => {
  expect(legacyDashboardPath(`/dashboard/${before}`)).toBe(`/dashboard/${after}`);
  expect(legacyDashboardPath(`/dashboard/${after}`)).toBeNull();
});

test.each(["account/delete", "invitations/invalid", `${organization}/pages/invalid`, `${oldPage}/unknown`, `${oldPage}/leads/${id}/extra`])(
  "leaves unrelated or invalid routes alone (%s)", (path) => {
    expect(legacyDashboardPath(`/dashboard/${path}`)).toBeNull();
  },
);
