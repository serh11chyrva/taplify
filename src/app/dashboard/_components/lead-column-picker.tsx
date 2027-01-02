"use client";

import { useEffect, useRef, useState } from "react";
import { Columns3, Eye, EyeOff, GripVertical } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { moveItem } from "@/lib/dashboard/draft";
import type { LeadColumn } from "@/lib/dashboard/leads";
import { dashboardRequest, jsonRequest, requestMessage } from "@/lib/dashboard/request";

type Drag = { pointerId: number; from: number; to: number };

function dropIndex(list: HTMLUListElement, y: number) {
  const rowHeight = list.firstElementChild!.getBoundingClientRect().height;
  const index = Math.floor((y - list.getBoundingClientRect().top - list.clientTop + list.scrollTop) / rowHeight);
  return Math.max(0, Math.min(index, list.childElementCount - 1));
}

export function LeadColumnPicker({ api, available, selected, automatic, maskSensitive }: {
  api: string; available: LeadColumn[]; selected: string[]; automatic: boolean; maskSensitive: boolean;
}) {
  const router = useRouter();
  const popup = useRef<HTMLDetailsElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const pointerY = useRef(0);
  const [order, setOrder] = useState(available);
  const [visible, setVisible] = useState(() => new Set(selected));
  const [masked, setMasked] = useState(maskSensitive);
  const [drag, setDrag] = useState<Drag>();
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; error?: boolean }>();
  const rows = drag ? moveItem(order, drag.from, drag.to) : order;

  useEffect(() => {
    function dismiss(event: PointerEvent) {
      if (popup.current?.open && !popup.current.contains(event.target as Node)) popup.current.open = false;
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, []);

  const dragging = Boolean(drag);
  useEffect(() => {
    const element = list.current;
    if (!dragging || !element) return;
    // Keep scrolling when the handle is held at the edge of a long list.
    const timer = window.setInterval(() => {
      const { top, bottom } = element.getBoundingClientRect();
      const y = pointerY.current;
      if (y > top + 22 && y < bottom - 22) return;
      const previous = element.scrollTop;
      element.scrollTop += y <= top + 22 ? -8 : 8;
      if (element.scrollTop !== previous) {
        const to = dropIndex(element, y);
        setDrag((current) => current && { ...current, to });
      }
    }, 25);
    return () => window.clearInterval(timer);
  }, [dragging]);

  function move(from: number, to: number) {
    if (from === to || to < 0 || to >= order.length) return;
    setOrder(moveItem(order, from, to));
    setFeedback(undefined);
  }

  function toggle(key: string) {
    const next = new Set(visible);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setVisible(next);
    setFeedback(undefined);
  }

  async function save(reset = false) {
    if (pending) return;
    setPending(true);
    setFeedback(undefined);
    const keys = order.map((column) => column.key);
    try {
      await dashboardRequest(api, jsonRequest("PUT", reset ? { columns: null } : {
        columns: keys.filter((key) => visible.has(key)), order: keys, maskSensitive: masked,
      }));
      setFeedback({ message: reset ? "Automatic columns restored." : "Columns saved." });
      router.refresh();
    } catch (error) {
      setFeedback({ message: requestMessage(error), error: true });
    } finally {
      setPending(false);
    }
  }

  return (
    <details ref={popup} className="relative" onKeyDown={(event) => {
      if (event.key !== "Escape") return;
      if (drag) setDrag(undefined);
      else {
        event.currentTarget.open = false;
        event.currentTarget.querySelector("summary")?.focus();
      }
    }}>
      <summary className="flex min-h-9 cursor-pointer list-none items-center gap-2 rounded-md border bg-surface px-3 text-sm font-medium hover:bg-muted">
        <Columns3 size={15} aria-hidden="true" /> Columns
      </summary>
      <div className="mt-2 grid w-[min(22rem,calc(100vw-3rem))] gap-3 rounded-xl border bg-surface p-3 shadow-xl sm:absolute sm:right-0 sm:z-10">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-semibold">Table columns</h2>
          <span className="text-xs text-muted-foreground">{visible.size} of {order.length} visible</span>
        </div>
        <ul ref={list} aria-label="Table columns" className="max-h-[min(22rem,50dvh)] overflow-y-auto overscroll-contain border-y"
          onPointerMove={(event) => {
            if (drag?.pointerId !== event.pointerId) return;
            pointerY.current = event.clientY;
            const to = dropIndex(event.currentTarget, event.clientY);
            if (to !== drag.to) setDrag({ ...drag, to });
          }}
          onPointerUp={(event) => {
            if (drag?.pointerId !== event.pointerId) return;
            move(drag.from, dropIndex(event.currentTarget, event.clientY));
            setDrag(undefined);
          }}
          onLostPointerCapture={() => setDrag(undefined)}>
          {rows.map(({ key, label }, index) => {
            const shown = visible.has(key);
            const Icon = shown ? Eye : EyeOff;
            return (
              <li key={key} data-dragging={drag?.to === index}
                className="flex h-11 select-none items-center gap-1 rounded-md text-sm hover:bg-muted/50 data-[dragging=true]:bg-muted data-[dragging=true]:ring-1 data-[dragging=true]:ring-inset data-[dragging=true]:ring-ring">
                <Button type="button" variant="ghost" size="sm" disabled={pending}
                  className="size-9 touch-none cursor-grab px-0 text-muted-foreground active:cursor-grabbing"
                  aria-label={`Reorder ${label}, position ${index + 1} of ${rows.length}`}
                  title="Drag or use the up and down arrow keys to reorder"
                  onPointerDown={(event) => {
                    if (!event.isPrimary || event.button !== 0 || drag) return;
                    list.current?.setPointerCapture(event.pointerId);
                    pointerY.current = event.clientY;
                    setDrag({ pointerId: event.pointerId, from: index, to: index });
                  }}
                  onKeyDown={(event) => {
                    if (drag || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
                    event.preventDefault();
                    const handle = event.currentTarget;
                    move(index, index + (event.key === "ArrowUp" ? -1 : 1));
                    requestAnimationFrame(() => handle.focus());
                  }}>
                  <GripVertical size={16} aria-hidden="true" />
                </Button>
                <span title={label} className={`min-w-0 flex-1 truncate ${shown ? "" : "text-muted-foreground"}`}>{label}</span>
                <Button type="button" variant="ghost" size="sm" disabled={pending}
                  className="size-9 px-0 text-muted-foreground aria-pressed:text-foreground"
                  aria-label={`Show ${label}`} aria-pressed={shown} title={`${shown ? "Hide" : "Show"} ${label}`}
                  onClick={() => toggle(key)}>
                  <Icon size={16} aria-hidden="true" />
                </Button>
              </li>
            );
          })}
        </ul>
        <label className="flex cursor-pointer items-center justify-between gap-3 px-1">
          <span className="grid gap-0.5">
            <span className="text-sm font-medium">Hide sensitive data</span>
            <span className="text-xs text-muted-foreground">Mask emails and phone numbers in this table only.</span>
          </span>
          <input type="checkbox" role="switch" aria-label="Hide sensitive data" checked={masked} disabled={pending}
            onChange={(event) => { setMasked(event.target.checked); setFeedback(undefined); }}
            className="h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full border bg-muted p-0.5
              before:block before:size-3.5 before:rounded-full before:bg-muted-foreground before:transition-transform
              checked:bg-primary checked:before:translate-x-4 checked:before:bg-primary-foreground
              focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50 forced-colors:appearance-auto" />
        </label>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button type="button" size="sm" variant="ghost" disabled={pending || automatic} onClick={() => void save(true)}>Reset to automatic</Button>
          <Button type="button" size="sm" disabled={pending} onClick={() => void save()}>Save columns</Button>
        </div>
        {feedback && <p role={feedback.error ? "alert" : "status"} className={feedback.error ? "text-sm text-danger" : "text-sm text-muted-foreground"}>{feedback.message}</p>}
      </div>
    </details>
  );
}
