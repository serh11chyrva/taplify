import { Check, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popup } from "./popup";

export function LeadChoiceMenu<T extends string>({ label, options, value, onChange, disabled, variant = "input", className = "" }: {
  label: string;
  options: Record<T, string>;
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  variant?: "input" | "inline";
  className?: string;
}) {
  const appearance = variant === "inline"
    ? "group/choice relative z-10 inline-flex h-7 cursor-pointer text-muted-foreground"
    : "dashboard-input flex h-10 hover:border-muted-foreground";
  const chevron = variant === "inline"
    ? "opacity-0 transition-opacity group-hover/choice:opacity-100 group-focus-visible/choice:opacity-100 group-aria-expanded/choice:opacity-100 pointer-coarse:opacity-100"
    : undefined;
  return (
    <Popup label={`${label}: ${options[value]}`} disabled={disabled}
      className={`${appearance} items-center justify-between gap-2 whitespace-nowrap disabled:opacity-50 ${className}`}
      trigger={<>{options[value]}<ChevronDown size={15} className={chevron} aria-hidden="true" /></>}>
      {(Object.keys(options) as T[]).map((key) => (
        <Button key={key} type="button" variant="ghost" size="sm" aria-pressed={value === key}
          className="w-full justify-between aria-pressed:bg-muted" onClick={() => onChange(key)}>
          {options[key]}{value === key && <Check size={15} aria-hidden="true" />}
        </Button>
      ))}
    </Popup>
  );
}
