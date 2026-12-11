"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { openQuickAdd, type QuickAddKey } from "./command-palette";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { addDays, formatDay, relativeDayLabel, type DateStr } from "@/lib/time";
import { useNow } from "./user-context";
import { cn } from "@/lib/utils";

export function QuickAddButton({ form, preset, children, ...props }: { form: QuickAddKey; preset?: Record<string, string>; children?: React.ReactNode } & ButtonProps) {
  return (
    <Button size="sm" variant="primary" {...props} onClick={() => openQuickAdd(form, preset)}>
      {children ?? (
        <>
          <Plus /> Log
        </>
      )}
    </Button>
  );
}

/** Button that opens a dialog containing any form; the form receives `close`. */
export function DialogButton({ label, title, description, wide, children, ...props }: { label: React.ReactNode; title: string; description?: string; wide?: boolean; children: (close: () => void) => React.ReactNode } & Omit<ButtonProps, "children">) {
  const [open, setOpen] = React.useState(false);
  const router = useRouter();
  const close = React.useCallback(() => {
    setOpen(false);
    router.refresh();
  }, [router]);
  return (
    <>
      <Button size="sm" variant="secondary" {...props} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title={title} description={description} wide={wide}>
          {open && children(close)}
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Controlled dialog for editing an existing item from a list. */
export function useEditDialog<T>() {
  const [item, setItem] = React.useState<T | null>(null);
  const router = useRouter();
  const close = React.useCallback(() => {
    setItem(null);
    router.refresh();
  }, [router]);
  return { item, open: (i: T) => setItem(i), close, setItem };
}
export function EditDialog({ open, onOpenChange, title, wide, children }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={title} wide={wide}>
        {open && children}
      </DialogContent>
    </Dialog>
  );
}

/** Updates one search param (keeps others). */
export function useSetParam() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  return React.useCallback(
    (updates: Record<string, string | null>, opts: { scroll?: boolean } = {}) => {
      const next = new URLSearchParams(sp.toString());
      for (const [k, v] of Object.entries(updates)) {
        if (v === null || v === "") next.delete(k);
        else next.set(k, v);
      }
      const qs = next.toString();
      router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: opts.scroll ?? false });
    },
    [router, pathname, sp],
  );
}

export function DateNav({ date, param = "date", allowFuture = false }: { date: DateStr; param?: string; allowFuture?: boolean }) {
  const set = useSetParam();
  const today = useNow()().date;
  const go = (d: DateStr) => set({ [param]: d === today ? null : d });
  return (
    <div className="flex items-center gap-1">
      <Button variant="ghost" size="icon-sm" onClick={() => go(addDays(date, -1))} aria-label="Previous day">
        <ChevronLeft />
      </Button>
      <label className="relative">
        <span className="flex h-7 min-w-[150px] items-center justify-center rounded-md border border-border px-2.5 text-[12.5px] font-medium">
          {relativeDayLabel(date, today) !== formatDay(date) ? `${relativeDayLabel(date, today)} · ${formatDay(date)}` : formatDay(date, { weekday: true })}
        </span>
        <input type="date" className="absolute inset-0 cursor-pointer opacity-0" value={date} max={allowFuture ? undefined : today} onChange={(e) => e.target.value && go(e.target.value)} aria-label="Pick a date" />
      </label>
      <Button variant="ghost" size="icon-sm" onClick={() => go(addDays(date, 1))} disabled={!allowFuture && date >= today} aria-label="Next day">
        <ChevronRight />
      </Button>
      {date !== today && (
        <Button variant="ghost" size="sm" onClick={() => go(today)}>
          Today
        </Button>
      )}
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange, className }: { value: T; options: { value: T; label: React.ReactNode }[]; onChange: (v: T) => void; className?: string }) {
  return (
    <div className={cn("inline-flex rounded-md border border-border bg-subtle/60 p-0.5", className)} role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn("h-6 rounded px-2.5 text-[12px] transition-colors", value === o.value ? "bg-panel text-fg shadow-card" : "text-muted hover:text-fg")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Segmented control bound to a search param. */
export function ParamTabs({ param, value, options, className }: { param: string; value: string; options: { value: string; label: React.ReactNode }[]; className?: string }) {
  const set = useSetParam();
  return <Segmented className={className} value={value} options={options} onChange={(v) => set({ [param]: v === options[0].value ? null : v })} />;
}

export function LinkTabs({ value, options }: { value: string; options: { value: string; label: string; href: string }[] }) {
  return (
    <div className="flex gap-1 border-b border-border">
      {options.map((o) => (
        <Link key={o.value} href={o.href} scroll={false} className={cn("-mb-px border-b-2 px-2.5 pb-2 text-[13px] transition-colors", value === o.value ? "border-fg font-medium text-fg" : "border-transparent text-muted hover:text-fg")}>
          {o.label}
        </Link>
      ))}
    </div>
  );
}
