"use client";

import { X } from "lucide-react";
import { toast, Toaster } from "sonner";
import type { LeadAnswer } from "@/lib/dashboard/leads";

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
              <li key={answer.id} className="border-t">
                <button type="button" onClick={() => void copyAnswer(value)}
                  className="group grid w-full cursor-pointer gap-1 py-3 text-left wrap-anywhere focus-visible:outline-2">
                  <span className="text-sm text-muted-foreground"><span className="sr-only">Copy </span>{answer.label}</span>
                  <span className="whitespace-pre-wrap">
                    {value}
                    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"
                      className="ml-1.5 inline-block align-[-0.125em] text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 pointer-coarse:opacity-100">
                      <path d="M3.5 10.5h-2v-9h9v2" />
                      <rect x="5.5" y="5.5" width="9" height="9" />
                    </svg>
                  </span>
                </button>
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
