"use client";
import * as React from "react";
import { useFieldArray } from "react-hook-form";
import { Copy, Plus, Trash2 } from "lucide-react";
import { workoutSchema } from "@/lib/validation";
import { saveWorkout } from "@/lib/actions/fitness";
import { WORKOUT_KINDS, WORKOUT_LABEL } from "@/lib/constants";
import { useAction } from "@/components/app/use-action";
import { useNow } from "@/components/app/user-context";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { FormActions, MoreDetails, WhenFields, errorOf, grid2, grid3, useZodForm } from "./common";

export type WorkoutInitial = Partial<{
  id: string;
  date: string;
  time: string;
  kind: (typeof WORKOUT_KINDS)[number];
  title: string;
  durationMin: number | null;
  distanceKm: number | null;
  steps: number | null;
  caloriesBurned: number | null;
  notes: string | null;
  sets: { exercise: string; reps?: number | null; weightKg?: number | null; durationSec?: number | null; restSec?: number | null }[];
}>;

const n = (v: number | null | undefined) => (v === null || v === undefined ? ("" as unknown as number) : v);

export function WorkoutForm({ initial, exercises = [], compact, onDone, onCancel, source = "MANUAL" }: { initial?: WorkoutInitial; exercises?: string[]; compact?: boolean; onDone?: () => void; onCancel?: () => void; source?: "MANUAL" | "QUICK_ADD" }) {
  const now = useNow()();
  const form = useZodForm(workoutSchema, {
    date: initial?.date ?? now.date,
    time: initial?.time ?? now.time,
    kind: initial?.kind ?? "STRENGTH",
    title: initial?.title ?? "",
    durationMin: n(initial?.durationMin),
    distanceKm: n(initial?.distanceKm),
    steps: n(initial?.steps),
    caloriesBurned: n(initial?.caloriesBurned),
    notes: initial?.notes ?? "",
    sets: (initial?.sets ?? []).map((s) => ({ exercise: s.exercise, reps: n(s.reps), weightKg: n(s.weightKg), durationSec: n(s.durationSec), restSec: n(s.restSec) })),
  });
  const sets = useFieldArray({ control: form.control, name: "sets" as never });
  const { pending, run } = useAction();
  const kind = form.watch("kind");
  const isStrength = kind === "STRENGTH";
  const isDistance = ["WALK", "RUN", "CYCLE"].includes(kind as string);

  const onSubmit = form.handleSubmit((v) =>
    run(() => saveWorkout(initial?.id ?? null, { ...v, title: v.title || WORKOUT_LABEL[v.kind] }, source), {
      setError: form.setError as never,
      onSuccess: () => {
        if (!initial?.id) form.reset({ ...form.getValues(), title: "", notes: "", sets: [], durationMin: "" as unknown as number, distanceKm: "" as unknown as number, steps: "" as unknown as number });
        onDone?.();
      },
    }),
  );

  const titleField = form.register("title");
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
      <div className={grid2}>
        <Field label="Type">
          <Select {...form.register("kind")}>
            {WORKOUT_KINDS.map((k) => (
              <option key={k} value={k}>
                {WORKOUT_LABEL[k]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Title" error={errorOf(form, "title")}>
          <Input placeholder={isStrength ? "Push day" : WORKOUT_LABEL[kind as keyof typeof WORKOUT_LABEL]} autoFocus {...titleField} />
        </Field>
      </div>
      <div className={isDistance ? grid3 : grid2}>
        <Field label="Duration (min)" error={errorOf(form, "durationMin")}>
          <Input type="number" inputMode="numeric" {...form.register("durationMin")} />
        </Field>
        {isDistance && (
          <Field label="Distance (km)">
            <Input type="number" step="any" {...form.register("distanceKm")} />
          </Field>
        )}
        {isDistance ? (
          <Field label="Steps">
            <Input type="number" {...form.register("steps")} />
          </Field>
        ) : (
          <Field label="Calories burned">
            <Input type="number" step="any" {...form.register("caloriesBurned")} />
          </Field>
        )}
      </div>

      {isStrength && (!compact || sets.fields.length > 0) && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Sets</span>
            <Button type="button" variant="ghost" size="sm" onClick={() => sets.append({ exercise: "", reps: "", weightKg: "", durationSec: "", restSec: "" } as never)}>
              <Plus /> Add set
            </Button>
          </div>
          <datalist id="exercise-list">
            {exercises.map((e) => (
              <option key={e} value={e} />
            ))}
          </datalist>
          {sets.fields.length === 0 ? (
            <p className="rounded-md border border-dashed border-border px-3 py-3 text-center text-xs text-faint">No sets yet. Add sets to track volume and personal records.</p>
          ) : (
            <div className="overflow-hidden rounded-md border border-border">
              <div className="grid grid-cols-[1fr_64px_72px_64px_56px] gap-1.5 bg-subtle/60 px-2 py-1.5 text-[10.5px] font-medium uppercase tracking-wide text-faint">
                <span>Exercise</span>
                <span>Reps</span>
                <span>Kg</span>
                <span>Rest s</span>
                <span />
              </div>
              {sets.fields.map((f, i) => (
                <div key={f.id} className="grid grid-cols-[1fr_64px_72px_64px_56px] items-center gap-1.5 border-t border-border px-2 py-1.5">
                  <Input list="exercise-list" placeholder="Bench press" className="h-7" aria-invalid={!!errorOf(form, `sets.${i}.exercise`)} {...form.register(`sets.${i}.exercise` as never)} />
                  <Input type="number" className="h-7" {...form.register(`sets.${i}.reps` as never)} />
                  <Input type="number" step="any" className="h-7" {...form.register(`sets.${i}.weightKg` as never)} />
                  <Input type="number" className="h-7" {...form.register(`sets.${i}.restSec` as never)} />
                  <div className="flex">
                    <Button type="button" variant="ghost" size="icon-sm" title="Duplicate set" onClick={() => sets.insert(i + 1, { ...(form.getValues(`sets.${i}` as never) as object) } as never)}>
                      <Copy />
                    </Button>
                    <Button type="button" variant="ghost" size="icon-sm" title="Remove set" onClick={() => sets.remove(i)}>
                      <Trash2 />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      <MoreDetails label="Time & notes" defaultOpen={!compact && !!initial?.id}>
        <WhenFields form={form} />
        <Field label="Notes">
          <Textarea rows={2} {...form.register("notes")} />
        </Field>
      </MoreDetails>
      <FormActions pending={pending} onCancel={onCancel} submitLabel={initial?.id ? "Save changes" : "Log workout"} />
    </form>
  );
}
