"use client";

import { useEffect, useId, useRef, type ReactNode, type KeyboardEvent } from "react";

export function Popup({ label, trigger, children, className = "", disabled = false }: {
  label: string; trigger: ReactNode; children: ReactNode; className?: string; disabled?: boolean;
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (event: Event) => {
      if (event.target instanceof Node && panel.current?.contains(event.target)) return;
      panel.current?.hidePopover();
    };
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => { window.removeEventListener("resize", close); window.removeEventListener("scroll", close, true); };
  }, []);
  function position() {
    const rect = button.current?.getBoundingClientRect();
    if (!rect || !panel.current) return;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - 288));
    const above = rect.top - 16;
    const below = window.innerHeight - rect.bottom - 16;
    const openAbove = below < 352 && above > below;
    panel.current.style.left = left + "px";
    panel.current.style.maxHeight = `min(70dvh, 32rem, ${Math.max(0, openAbove ? above : below)}px)`;
    panel.current.style.top = openAbove ? "auto" : (rect.bottom + 8) + "px";
    panel.current.style.bottom = openAbove ? (window.innerHeight - rect.top + 8) + "px" : "auto";
  }
  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const items = Array.from(panel.current?.querySelectorAll<HTMLElement>("a[href], button:not(:disabled)") ?? []);
    if (!items.length) return;
    event.preventDefault();
    const index = items.indexOf(document.activeElement as HTMLElement);
    const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : (index + (event.key === "ArrowUp" ? -1 : 1) + items.length) % items.length;
    items[next]?.focus();
  }
  return <>
    <button ref={button} type="button" disabled={disabled} popoverTarget={id} aria-expanded="false" aria-controls={id} aria-label={label} className={className}
      onClick={position} onKeyDown={(event) => {
        if (event.key === "ArrowDown") { event.preventDefault(); position(); panel.current?.showPopover(); panel.current?.querySelector<HTMLElement>("a,button")?.focus(); }
      }}>{trigger}</button>
    <div ref={panel} id={id} popover="auto" className="dashboard-popup" aria-label={label} onKeyDown={navigate}
      onClick={(event) => { if ((event.target as Element).closest("a,button")) panel.current?.hidePopover(); }}
      onToggle={(event) => { button.current?.setAttribute("aria-expanded", event.newState === "open" ? "true" : "false"); }}>
      {children}
    </div>
  </>;
}
