import { Check, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popup } from "./popup";

export function LeadChoiceMenu<T extends string>({ label, options, value, onChange, disabled, variant = "input", className = "" }: {
  label: string;
  options: Record<T, string>;
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  variant?: "input" | "badge";
  className?: string;
}) {
  const appearance = variant === "badge"
    ? "relative z-10 inline-flex h-7 cursor-pointer rounded-full border px-2.5 text-xs font-medium transition-colors"
    : "dashboard-input flex h-10 hover:border-muted-foreground";
  return (
    <Popup label={`${label}: ${options[value]}`} disabled={disabled}
      className={`${appearance} items-center justify-between gap-2 whitespace-nowrap disabled:opacity-50 ${className}`}
      trigger={<>{options[value]}<ChevronDown size={15} aria-hidden="true" /></>}>
      {(Object.keys(options) as T[]).map((key) => (
        <Button key={key} type="button" variant="ghost" size="sm" aria-pressed={value === key}
          className="w-full justify-between aria-pressed:bg-muted" onClick={() => onChange(key)}>
          {options[key]}{value === key && <Check size={15} aria-hidden="true" />}
        </Button>
      ))}
    </Popup>
  );
}
