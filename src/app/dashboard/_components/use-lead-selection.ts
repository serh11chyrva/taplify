"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";

type Drag = { pointerId: number; start: number; end: number };

function rowAt(table: HTMLTableSectionElement | null, y: number) {
  if (!table) return;
  const index = Array.from(table.rows).findIndex((row) => y < row.getBoundingClientRect().bottom);
  return index < 0 ? table.rows.length - 1 : index;
}

export function useLeadSelection<T extends { id: string }>(rows: T[], disabled: boolean) {
  const [checked, setChecked] = useState<string[]>([]);
  const [drag, setDrag] = useState<Drag>();
  const body = useRef<HTMLTableSectionElement>(null);
  const pointerY = useRef<number | null>(null);
  const dragging = Boolean(drag);

  const extend = useCallback((y: number) => {
    const end = rowAt(body.current, y);
    if (end !== undefined) setDrag((current) => current && current.end !== end ? { ...current, end } : current);
  }, []);

  useEffect(() => {
    if (!dragging) return;
    const timer = window.setInterval(() => {
      const y = pointerY.current;
      if (y === null) return;
      const step = y < 40 ? -10 : y > window.innerHeight - 64 ? 10 : 0;
      if (!step) return;
      const previous = window.scrollY;
      window.scrollBy({ top: step, behavior: "instant" });
      if (window.scrollY !== previous) extend(y);
    }, 25);
    return () => window.clearInterval(timer);
  }, [dragging, extend]);

  // Always derive the preview from the original selection so reversing the drag restores rows.
  function range(start: number, end: number) {
    const result = new Set(checked);
    if (!rows[start] || !rows[end]) return result;
    const selecting = !result.has(rows[start].id);
    for (let i = Math.min(start, end); i <= Math.max(start, end); i++) {
      if (selecting) result.add(rows[i].id);
      else result.delete(rows[i].id);
    }
    return result;
  }

  const preview = drag ? range(drag.start, drag.end) : new Set(checked);
  const selected = rows.filter((row) => preview.has(row.id));

  function start(event: PointerEvent<HTMLTableCellElement>, index: number) {
    if (disabled || !event.isPrimary || event.button !== 0) return;
    // Capture on the cell so the release cannot also click the checkbox or the row link.
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.querySelector("input")?.focus({ preventScroll: true });
    pointerY.current = null;
    setDrag({ pointerId: event.pointerId, start: index, end: index });
  }

  function move(event: PointerEvent<HTMLTableCellElement>) {
    if (drag?.pointerId !== event.pointerId) return;
    pointerY.current = event.clientY;
    extend(event.clientY);
  }

  function finish(event: PointerEvent<HTMLTableCellElement>) {
    if (drag?.pointerId !== event.pointerId) return;
    setChecked([...range(drag.start, rowAt(body.current, event.clientY) ?? drag.end)]);
    setDrag(undefined);
  }

  function cancel(event: PointerEvent<HTMLTableCellElement>) {
    if (event.pointerId === drag?.pointerId) setDrag(undefined);
  }

  function toggle(id: string) {
    setChecked((current) => current.includes(id) ? current.filter((key) => key !== id) : [...current, id]);
  }

  return { body, preview, selected, setChecked, start, move, finish, cancel, toggle };
}
