"use client";

import { Copy, X } from "lucide-react";
import { toast, Toaster } from "sonner";
import type { LeadAnswer } from "@/lib/dashboard/leads";
import { LeadText } from "./lead-text";

async function copyAnswer(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success("Text copied to clipboard.");
  } catch {
    toast.error("Couldn't copy text. Check clipboard permissions.", { duration: 4000 });
  }
}

export function LeadAnswers({ answers }: { answers: LeadAnswer[] }) {
  return (
    <section className="min-w-0 rounded-xl border bg-surface p-5 pb-2">
      <h2 className="mb-3 font-semibold">Answers</h2>
      {answers.length ? (
        <ul>
          {answers.map((answer) => {
            const value = Array.isArray(answer.value) ? answer.value.join(", ") : answer.value;
            return (
              <li key={answer.id} className="group relative grid gap-1 border-t py-3 wrap-anywhere">
                <span className="text-sm text-muted-foreground">{answer.label}</span>
                <div className="whitespace-pre-wrap">
                  <LeadText value={value} />
                  <button type="button" aria-label={`Copy ${answer.label} ${value}`} onClick={() => void copyAnswer(value)}
                    className="ml-1.5 cursor-pointer align-[-0.125em] after:absolute after:inset-0 focus-visible:after:outline-2">
                    <Copy size={15} aria-hidden="true"
                      className="opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:opacity-100" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : <p className="pb-3 text-sm text-muted-foreground">The visitor left the optional fields blank.</p>}
      <Toaster
        theme="dark"
        position="bottom-center"
        mobileOffset={{ left: 0, right: 0, bottom: 16 }}
        duration={1800}
        visibleToasts={3}
        expand={false}
        closeButton
        icons={{ success: null, close: <X size={14} aria-hidden="true" /> }}
        toastOptions={{
          style: {
            width: "max-content", maxWidth: "min(100%, 100vw - 2rem)", left: 0, right: 0, marginInline: "auto",
            padding: "10px 10px 10px 16px", gap: 12,
          },
          closeButtonAriaLabel: "Dismiss notification",
          classNames: { closeButton: "static! order-last size-6! shrink-0 transform-none!" },
        }}
      />
    </section>
  );
}
