"use client";
import * as React from "react";
import { Controller } from "react-hook-form";
import { reflectionSchema } from "@/lib/validation";
import { saveReflection } from "@/lib/actions/journal";
import { useAction } from "@/components/app/use-action";
import { Field, Input, Textarea } from "@/components/ui/form";
import { FormActions, useZodForm } from "./common";
import { cn } from "@/lib/utils";

export type ReflectionInitial = Partial<{ highlight: string | null; wentWell: string | null; couldImprove: string | null; biggestWin: string | null; learned: string | null; tomorrowFocus: string | null; mood: number | null; energy: number | null }>;

const QUESTIONS = [
  { key: "wentWell", label: "What went well today?" },
  { key: "couldImprove", label: "What could have gone better?" },
  { key: "biggestWin", label: "What was my biggest win?" },
  { key: "learned", label: "What did I learn?" },
  { key: "tomorrowFocus", label: "What should I focus on tomorrow?" },
] as const;

const MOODS = ["😞", "😕", "😐", "🙂", "😄"];

function Scale({ value, onChange, labels }: { value: number | null | undefined; onChange: (v: number | null) => void; labels: string[] }) {
  return (
    <div className="flex gap-1">
      {labels.map((l, i) => (
        <button
          type="button"
          key={i}
          onClick={() => onChange(value === i + 1 ? null : i + 1)}
          className={cn("flex h-8 min-w-8 items-center justify-center rounded-md border px-1.5 text-[13px] transition-colors", value === i + 1 ? "border-accent bg-accent-soft" : "border-border hover:bg-hover")}
          aria-pressed={value === i + 1}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

export function ReflectionForm({ date, initial, onDone }: { date: string; initial?: ReflectionInitial | null; onDone?: () => void }) {
  const form = useZodForm(reflectionSchema, {
    date,
    highlight: initial?.highlight ?? "",
    wentWell: initial?.wentWell ?? "",
    couldImprove: initial?.couldImprove ?? "",
    biggestWin: initial?.biggestWin ?? "",
    learned: initial?.learned ?? "",
    tomorrowFocus: initial?.tomorrowFocus ?? "",
    mood: (initial?.mood ?? "") as unknown as number,
    energy: (initial?.energy ?? "") as unknown as number,
  });
  React.useEffect(() => {
    form.reset({
      date,
      highlight: initial?.highlight ?? "",
      wentWell: initial?.wentWell ?? "",
      couldImprove: initial?.couldImprove ?? "",
      biggestWin: initial?.biggestWin ?? "",
      learned: initial?.learned ?? "",
      tomorrowFocus: initial?.tomorrowFocus ?? "",
      mood: (initial?.mood ?? "") as unknown as number,
      energy: (initial?.energy ?? "") as unknown as number,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, initial]);
  const { pending, run } = useAction();
  const onSubmit = form.handleSubmit((v) => run(() => saveReflection(v), { setError: form.setError as never, onSuccess: onDone }));
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
      <Field label="Highlight of the day" hint="Shown in your daily highlights list">
        <Input placeholder="One line to remember this day by" {...form.register("highlight")} />
      </Field>
      {QUESTIONS.map((q) => (
        <Field key={q.key} label={q.label}>
          <Textarea rows={2} className="min-h-[52px]" {...form.register(q.key)} />
        </Field>
      ))}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Controller control={form.control} name="mood" render={({ field }) => <Field label="Mood"><Scale value={field.value as number | null} onChange={(v) => field.onChange(v ?? "")} labels={MOODS} /></Field>} />
        <Controller control={form.control} name="energy" render={({ field }) => <Field label="Energy"><Scale value={field.value as number | null} onChange={(v) => field.onChange(v ?? "")} labels={["1", "2", "3", "4", "5"]} /></Field>} />
      </div>
      <FormActions pending={pending} submitLabel="Save reflection" />
    </form>
  );
}
