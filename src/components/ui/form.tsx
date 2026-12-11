import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

const fieldBase =
  "w-full rounded-md border border-border bg-panel px-2.5 text-[13px] text-fg placeholder:text-faint transition-colors outline-none hover:border-border-strong focus:border-accent/60 focus:ring-2 focus:ring-ring disabled:opacity-50 aria-[invalid=true]:border-danger/60";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, ...props }, ref) => (
  <input ref={ref} className={cn(fieldBase, "h-8", props.type === "number" && "tabular", className)} {...props} />
));
Input.displayName = "Input";

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...props }, ref) => (
  <textarea ref={ref} className={cn(fieldBase, "min-h-[72px] py-2 leading-relaxed resize-y", className)} {...props} />
));
Textarea.displayName = "Textarea";

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(({ className, children, ...props }, ref) => (
  <div className="relative">
    <select ref={ref} className={cn(fieldBase, "h-8 appearance-none pr-7 cursor-pointer", className)} {...props}>
      {children}
    </select>
    <ChevronDown className="pointer-events-none absolute right-2 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
  </div>
));
Select.displayName = "Select";

export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn("text-xs font-medium text-muted", className)} {...props} />;
}

export function Field({ label, error, hint, className, children, htmlFor }: { label?: React.ReactNode; error?: string; hint?: React.ReactNode; className?: string; children: React.ReactNode; htmlFor?: string }) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      {label && <Label htmlFor={htmlFor}>{label}</Label>}
      {children}
      {error ? <p className="text-[11px] text-danger">{error}</p> : hint ? <p className="text-[11px] text-faint">{hint}</p> : null}
    </div>
  );
}

export function Checkbox({ label, className, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: React.ReactNode }) {
  return (
    <label className={cn("inline-flex cursor-pointer items-center gap-2 text-[13px] text-fg select-none", className)}>
      <input type="checkbox" className="size-3.5 rounded border-border accent-[var(--accent)]" {...props} />
      {label}
    </label>
  );
}

/** Pill toggles for days of the week. */
export function DayPicker({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  const labels = ["S", "M", "T", "W", "T", "F", "S"];
  const full = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  return (
    <div className="flex gap-1">
      {labels.map((l, i) => {
        const on = value.length === 0 || value.includes(i);
        return (
          <button
            type="button"
            key={i}
            title={full[i]}
            aria-pressed={on}
            onClick={() => {
              const base = value.length === 0 ? [0, 1, 2, 3, 4, 5, 6] : value;
              const next = base.includes(i) ? base.filter((d) => d !== i) : [...base, i].sort();
              onChange(next.length === 7 ? [] : next);
            }}
            className={cn(
              "h-7 w-7 rounded-md border text-[11px] font-medium transition-colors",
              on ? "border-accent/40 bg-accent-soft text-accent" : "border-border text-faint hover:text-muted",
            )}
          >
            {l}
          </button>
        );
      })}
    </div>
  );
}

/** Comma/enter separated tag input. */
export function TagInput({ value, onChange, placeholder, suggestions = [] }: { value: string[]; onChange: (v: string[]) => void; placeholder?: string; suggestions?: string[] }) {
  const [draft, setDraft] = React.useState("");
  const add = (t: string) => {
    const tag = t.trim();
    if (tag && !value.includes(tag)) onChange([...value, tag]);
    setDraft("");
  };
  const listId = React.useId();
  return (
    <div className={cn(fieldBase, "flex min-h-8 flex-wrap items-center gap-1 px-1.5 py-1 focus-within:border-accent/60 focus-within:ring-2 focus-within:ring-ring")}>
      {value.map((t) => (
        <span key={t} className="inline-flex items-center gap-1 rounded bg-subtle px-1.5 py-0.5 text-[11px] text-fg">
          {t}
          <button type="button" className="text-faint hover:text-fg" onClick={() => onChange(value.filter((x) => x !== t))} aria-label={`Remove ${t}`}>
            ×
          </button>
        </span>
      ))}
      <input
        list={suggestions.length ? listId : undefined}
        value={draft}
        onChange={(e) => {
          const v = e.target.value;
          if (v.endsWith(",")) add(v.slice(0, -1));
          else if (suggestions.includes(v)) add(v);
          else setDraft(v);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add(draft);
          } else if (e.key === "Backspace" && !draft && value.length) onChange(value.slice(0, -1));
        }}
        onBlur={() => draft && add(draft)}
        placeholder={value.length ? "" : placeholder}
        className="h-6 min-w-[80px] flex-1 bg-transparent px-1 text-[13px] outline-none placeholder:text-faint"
      />
      {suggestions.length > 0 && (
        <datalist id={listId}>
          {suggestions.filter((s) => !value.includes(s)).map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      )}
    </div>
  );
}
