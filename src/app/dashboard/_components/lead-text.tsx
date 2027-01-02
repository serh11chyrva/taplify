"use client";

import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { leadTextParts } from "@/lib/dashboard/lead-links";

function showDialog(dialog: HTMLDialogElement | null) {
  dialog?.showModal();
}

export function LeadText({ value }: { value: string }) {
  const [destination, setDestination] = useState<string>();
  return (
    <>
      {leadTextParts(value).map((part, index) => typeof part === "string" ? part : (
        <button key={index} type="button" aria-haspopup="dialog" dir="ltr"
          className="relative z-10 max-w-full cursor-pointer text-left wrap-anywhere text-sky-300 underline underline-offset-2 hover:text-sky-200"
          onClick={() => setDestination(part.href)}>{part.text}</button>
      ))}
      {destination && (
        <dialog ref={showDialog} aria-label="Open external link?" className="dashboard-dialog shadow-xl"
          onClose={() => setDestination(undefined)}>
          <div className="grid min-w-0 gap-4 text-base font-normal whitespace-normal tracking-normal">
            <h2 className="flex items-center gap-2 text-lg font-semibold"><ExternalLink size={18} /> Open external link?</h2>
            <p className="text-sm text-muted-foreground">This link opens in a new tab. Only continue if you trust the destination.</p>
            <bdi dir="ltr" className="max-h-40 overflow-auto rounded-md bg-muted p-3 text-sm wrap-anywhere">{destination}</bdi>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={(event) => event.currentTarget.closest("dialog")?.close()}>Cancel</Button>
              <Button asChild>
                <a href={destination} target="_blank" rel="noopener noreferrer"
                  onClick={(event) => event.currentTarget.closest("dialog")?.close()}>Open link</a>
              </Button>
            </div>
          </div>
        </dialog>
      )}
    </>
  );
}
