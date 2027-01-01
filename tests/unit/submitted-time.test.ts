import { expect, test } from "vitest";
import { createSubmittedFormatter } from "@/lib/dashboard/submitted-time";

const timestamp = Date.parse("2026-09-05T18:07:00Z");

test.each([
  ["en-US", "America/New_York", "September 5, 2026, 2:07 PM"],
  ["uk-UA", "Europe/Kyiv", "5 September 2026, 21:07"],
  ["ja-JP", "UTC", "2026 September 5, 18:07"],
  ["ko-KR", "Asia/Seoul", "2026 September 6, AM 3:07"],
])("formats Submitted in English with the %s field order and clock", (locale, zone, expected) => {
  expect(createSubmittedFormatter(locale, zone)(timestamp)).toBe(expected);
});
