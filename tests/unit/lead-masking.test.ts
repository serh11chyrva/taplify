import { expect, test } from "vitest";
import { leadColumnValue, leadTitle, maskLeadContacts, type Lead } from "@/lib/dashboard/leads";

test("masks contact fields in both inquiry titles and columns without modifying the original answers", () => {
  const lead: Lead = {
    id: "lead", status: "new", readAt: null, submittedAt: "", formVersion: 1, source: null,
    answers: [
      { id: "1", label: "Contact", kind: "email", value: "visitor@example.test" },
      { id: "2", label: "Mobile", kind: "phone", value: "+1 (212) 555-0123" },
      { id: "3", label: "Alternate", kind: "email", value: "a@example.test" },
      { id: "4", label: "Text", kind: "text", value: "Hello" },
    ],
  };
  const masked = maskLeadContacts(lead);
  expect(leadTitle(masked)).toBe("v***@example.test");
  expect(leadColumnValue(masked, "answer:1")).toBe("v***@example.test");
  expect(leadColumnValue(masked, "answer:2")).toBe("+* (***) ***-**23");
  expect(leadColumnValue(masked, "answer:3")).toBe("***@example.test");
  expect(leadColumnValue(masked, "answer:4")).toBe("Hello");
  expect(leadTitle(lead)).toBe("visitor@example.test");
  expect(leadColumnValue(lead, "answer:2")).toBe("+1 (212) 555-0123");
});
