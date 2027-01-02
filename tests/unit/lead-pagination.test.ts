import { expect, test } from "vitest";
import { leadFilters, leadPageNumbers, leadQueryString } from "@/lib/dashboard/leads";

test("shows nearby pages and keeps both ends of a long inbox reachable", () => {
  expect(leadPageNumbers(1, 2)).toEqual([1, 2]);
  expect(leadPageNumbers(4, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  expect(leadPageNumbers(1, 20)).toEqual([1, 2, 3, 4, 5, null, 20]);
  expect(leadPageNumbers(8, 20)).toEqual([1, null, 7, 8, 9, null, 20]);
  expect(leadPageNumbers(20, 20)).toEqual([1, null, 16, 17, 18, 19, 20]);
});

test("keeps inquiry filters when moving to another page", () => {
  const filters = leadFilters({ search: "demo", status: "new", read: "unread", page: "3" });
  expect(leadQueryString(filters, 2)).toBe("?search=demo&status=new&read=unread&page=2");
  expect(leadQueryString(filters, 1)).toBe("?search=demo&status=new&read=unread");
});
