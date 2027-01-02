import { expect, test } from "vitest";
import { leadTextParts } from "@/lib/dashboard/lead-links";

test("keeps surrounding text and punctuation separate from web links", () => {
  expect(leadTextParts("See (https://example.test/a?b=1&c=2).\nOr www.example.test!")).toEqual([
    "See (", { text: "https://example.test/a?b=1&c=2", href: "https://example.test/a?b=1&c=2" },
    ").\nOr ", { text: "www.example.test", href: "https://www.example.test/" }, "!",
  ]);
});

test("leaves unsupported schemes, invalid hosts and embedded credentials as plain text", () => {
  const text = "javascript:alert(1) data:text/html,test https://[bad http://user@example.test";
  expect(leadTextParts(text)).toEqual([text]);
});
