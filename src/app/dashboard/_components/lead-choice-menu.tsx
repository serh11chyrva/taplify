import { Check, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popup } from "./popup";

export function LeadChoiceMenu<T extends string>({ label, options, value, onChange, disabled, className = "" }: {
  label: string;
  options: Record<T, string>;
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <Popup label={`${label}: ${options[value]}`} disabled={disabled}
      className={`dashboard-input flex h-10 items-center justify-between gap-2 whitespace-nowrap hover:border-muted-foreground disabled:opacity-50 ${className}`}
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
