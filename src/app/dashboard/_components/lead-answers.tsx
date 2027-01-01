"use client";

import { Copy } from "lucide-react";
import { toast, Toaster } from "sonner";
import type { LeadAnswer } from "@/lib/dashboard/leads";

async function copyAnswer(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success("Text copied to clipboard.", { id: "copy-answer" });
  } catch {
    toast.error("Couldn't copy text. Check clipboard permissions.", { id: "copy-answer", duration: 4000 });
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
                <button type="button" title={`Copy ${answer.label}`} onClick={() => void copyAnswer(value)}
                  className="group -mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-start gap-3 rounded-lg px-2 py-3 text-left hover:bg-muted/50 focus-visible:outline-2">
                  <span className="grid min-w-0 flex-1 gap-1 wrap-anywhere">
                    <span className="text-sm text-muted-foreground"><span className="sr-only">Copy </span>{answer.label}</span>
                    <span className="whitespace-pre-wrap">{value}</span>
                  </span>
                  <Copy size={16} aria-hidden="true"
                    className="mt-1 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 pointer-coarse:opacity-100" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : <p className="pb-3 text-sm text-muted-foreground">The visitor left the optional fields blank.</p>}
      <Toaster theme="dark" position="bottom-center" duration={1800} />
    </section>
  );
}
