"use client";
import * as React from "react";
import { useForm, type DefaultValues, type FieldValues, type UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { ChevronDown } from "lucide-react";
import { Field, Input } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function useZodForm<S extends z.ZodType<any, any>>(schema: S, defaultValues: Partial<z.input<S>>) {
  return useForm<z.input<S> & FieldValues, unknown, z.output<S> & FieldValues>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(schema as any) as any,
    defaultValues: defaultValues as DefaultValues<z.input<S> & FieldValues>,
    mode: "onSubmit",
  });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function errorOf(form: UseFormReturn<any, any, any>, name: string): string | undefined {
  const parts = name.split(".");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let cur: any = form.formState.errors;
  for (const p of parts) cur = cur?.[p];
  return cur?.message as string | undefined;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function WhenFields({ form, className, dateLabel = "Date", timeLabel = "Time" }: { form: UseFormReturn<any, any, any>; className?: string; dateLabel?: string; timeLabel?: string }) {
  return (
    <div className={cn("grid grid-cols-2 gap-3", className)}>
      <Field label={dateLabel} error={errorOf(form, "date")}>
        <Input type="date" {...form.register("date")} />
      </Field>
      <Field label={timeLabel} error={errorOf(form, "time")}>
        <Input type="time" {...form.register("time")} />
      </Field>
    </div>
  );
}

export function FormActions({ pending, onCancel, submitLabel = "Save", extra }: { pending: boolean; onCancel?: () => void; submitLabel?: string; extra?: React.ReactNode }) {
  return (
    <div className="-mx-5 -mb-4 mt-5 flex items-center gap-2 border-t border-border bg-subtle/40 px-5 py-3">
      {extra}
      <div className="ml-auto flex items-center gap-2">
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" variant="primary" loading={pending}>
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}

export function MoreDetails({ children, defaultOpen = false, label = "More details" }: { children: React.ReactNode; defaultOpen?: boolean; label?: string }) {
  const [open, setOpen] = React.useState(defaultOpen);
  return (
    <div>
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex items-center gap-1 text-xs text-muted hover:text-fg" aria-expanded={open}>
        <ChevronDown className={cn("size-3.5 transition-transform", !open && "-rotate-90")} />
        {label}
      </button>
      {open && <div className="mt-3 flex flex-col gap-3">{children}</div>}
    </div>
  );
}

export const grid2 = "grid grid-cols-2 gap-3";
export const grid3 = "grid grid-cols-3 gap-3";
export const grid4 = "grid grid-cols-2 gap-3 sm:grid-cols-4";
