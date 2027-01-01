"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Download, FileJson, FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";

const formats = [
  { format: "json", Icon: FileJson },
  { format: "xlsx", Icon: FileSpreadsheet },
];

export function LeadExportButton({ href }: { href: string }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    function dismiss(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  return (
    <div ref={root} className="relative flex"
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
      onKeyDown={(event) => { if (open && event.key === "Escape") close(); }}>
      <ButtonGroup aria-label="Export leads">
        <Button asChild variant="outline" size="sm">
          <a href={href} download onClick={() => setOpen(false)}>
            <Download size={15} aria-hidden="true" /> Export CSV
          </a>
        </Button>
        <Button ref={trigger} type="button" variant="outline" size="sm" className="px-2"
          aria-label="More export formats" aria-expanded={open} aria-controls={id}
          onClick={() => setOpen(!open)}>
          <ChevronDown size={16} aria-hidden="true" />
        </Button>
      </ButtonGroup>
      <div id={id} hidden={!open} className="absolute right-0 top-full z-20 mt-1 min-w-full rounded-lg border bg-surface p-1 shadow-lg">
        {formats.map(({ format, Icon }) => (
          <Button key={format} asChild variant="ghost" size="sm" className="w-full justify-start">
            <a href={`${href}${href.includes("?") ? "&" : "?"}format=${format}`} download onClick={close}>
              <Icon size={15} aria-hidden="true" /> Export {format.toUpperCase()}
            </a>
          </Button>
        ))}
      </div>
    </div>
  );
}
