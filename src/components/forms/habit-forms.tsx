"use client";
import * as React from "react";
import { Controller } from "react-hook-form";
import { Check, Zap } from "lucide-react";
import { habitSchema } from "@/lib/validation";
import { checkHabit, saveHabit } from "@/lib/actions/habits";
import { GOAL_METRICS, GOAL_METRIC_META } from "@/lib/constants";
import { useAction } from "@/components/app/use-action";
import { DayPicker, Field, Input, Select } from "@/components/ui/form";
import { Icon, ICON_CHOICES } from "@/components/icon";
import { FormActions, errorOf, grid2, grid3, useZodForm } from "./common";
import { cn } from "@/lib/utils";
import type { Lookups } from "@/lib/actions/lookups";

export type HabitInitial = Partial<{
  id: string;
  name: string;
  description: string | null;
  icon: string;
  color: string;
  frequency: "DAILY" | "WEEKLY";
  daysOfWeek: number[];
  weeklyTarget: number | null;
  target: number;
  unit: string | null;
  tracking: "MANUAL" | "AUTO";
  autoMetric: string | null;
  autoCategoryId: string | null;
}>;

const AUTO_METRICS = GOAL_METRICS.filter((m) => !["HABITS", "CALORIES"].includes(m));

export function HabitForm({ initial, categories = [], onDone, onCancel }: { initial?: HabitInitial; categories?: Lookups["categories"]; onDone?: () => void; onCancel?: () => void }) {
  const form = useZodForm(habitSchema, {
    name: initial?.name ?? "",
    description: initial?.description ?? "",
    icon: initial?.icon ?? "check",
    color: initial?.color ?? "#34d399",
    frequency: initial?.frequency ?? "DAILY",
    daysOfWeek: initial?.daysOfWeek ?? [],
    weeklyTarget: initial?.weeklyTarget ?? ("" as unknown as number),
    target: initial?.target ?? 1,
    unit: initial?.unit ?? "",
    tracking: initial?.tracking ?? "MANUAL",
    autoMetric: initial?.autoMetric ?? "",
    autoCategoryId: initial?.autoCategoryId ?? "",
  });
  const { pending, run } = useAction();
  const freq = form.watch("frequency");
  const tracking = form.watch("tracking");
  const autoMetric = form.watch("autoMetric") as string;
  const onSubmit = form.handleSubmit((v) => run(() => saveHabit(initial?.id ?? null, v), { setError: form.setError as never, onSuccess: onDone }));
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
      <div className={grid2}>
        <Field label="Habit" error={errorOf(form, "name")}>
          <Input autoFocus placeholder="Read 20 pages" {...form.register("name")} />
        </Field>
        <Field label="Description">
          <Input {...form.register("description")} />
        </Field>
      </div>
      <Controller
        control={form.control}
        name="icon"
        render={({ field }) => (
          <Field label="Icon & color">
            <div className="flex items-center gap-2">
              <Input type="color" className="h-8 w-12 shrink-0 p-1" {...form.register("color")} />
              <div className="flex flex-wrap gap-1">
                {ICON_CHOICES.slice(0, 28).map((ic) => (
                  <button
                    type="button"
                    key={ic}
                    onClick={() => field.onChange(ic)}
                    className={cn("flex size-7 items-center justify-center rounded-md border text-muted hover:text-fg", field.value === ic ? "border-accent bg-accent-soft text-accent" : "border-border")}
                    aria-label={ic}
                  >
                    <Icon name={ic} className="size-3.5" />
                  </button>
                ))}
              </div>
            </div>
          </Field>
        )}
      />
      <div className={grid2}>
        <Field label="Frequency">
          <Select {...form.register("frequency")}>
            <option value="DAILY">Daily / specific days</option>
            <option value="WEEKLY">N times per week</option>
          </Select>
        </Field>
        {freq === "WEEKLY" ? (
          <Field label="Times per week" error={errorOf(form, "weeklyTarget")}>
            <Input type="number" min={1} max={7} {...form.register("weeklyTarget")} />
          </Field>
        ) : (
          <Controller
            control={form.control}
            name="daysOfWeek"
            render={({ field }) => (
              <Field label="Scheduled days" hint="Unscheduled days never break the streak">
                <DayPicker value={(field.value as number[]) ?? []} onChange={field.onChange} />
              </Field>
            )}
          />
        )}
      </div>
      <Field label="How is it completed?">
        <div className="grid grid-cols-2 gap-2">
          {(["MANUAL", "AUTO"] as const).map((t) => (
            <label key={t} className={cn("flex cursor-pointer items-start gap-2 rounded-lg border p-2.5 text-[12.5px]", tracking === t ? "border-accent/50 bg-accent-soft" : "border-border hover:bg-hover")}>
              <input type="radio" value={t} className="mt-0.5 accent-[var(--accent)]" {...form.register("tracking")} />
              <span>
                <span className="flex items-center gap-1 font-medium">{t === "MANUAL" ? <><Check className="size-3.5" /> Check in manually</> : <><Zap className="size-3.5" /> Automatically</>}</span>
                <span className="text-[11.5px] text-faint">{t === "MANUAL" ? "Tick it off each day" : "From records you already log — no duplicates"}</span>
              </span>
            </label>
          ))}
        </div>
      </Field>
      {tracking === "AUTO" ? (
        <div className={grid2}>
          <Field label="Completed when…" error={errorOf(form, "autoMetric")}>
            <Select {...form.register("autoMetric")}>
              <option value="">Choose a metric…</option>
              {AUTO_METRICS.map((m) => (
                <option key={m} value={m}>
                  {GOAL_METRIC_META[m].label} ({GOAL_METRIC_META[m].unit})
                </option>
              ))}
            </Select>
          </Field>
          <Field label="reaches at least" error={errorOf(form, "target")}>
            <Input type="number" step="any" {...form.register("target")} />
          </Field>
          {(autoMetric === "CATEGORY_MINUTES" || autoMetric === "CATEGORY_COUNT") && (
            <Field label="Category">
              <Select {...form.register("autoCategoryId")}>
                <option value="">Choose…</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
        </div>
      ) : (
        <div className={grid3}>
          <Field label="Daily target" error={errorOf(form, "target")}>
            <Input type="number" step="any" {...form.register("target")} />
          </Field>
          <Field label="Unit (optional)">
            <Input placeholder="pages, min…" {...form.register("unit")} />
          </Field>
        </div>
      )}
      <FormActions pending={pending} onCancel={onCancel} submitLabel={initial?.id ? "Save changes" : "Create habit"} />
    </form>
  );
}

/** Today's manual habits with one-click check-ins (used in Quick Add). */
export function HabitChecklist({ habits, completions, date, source = "QUICK_ADD" }: { habits: Lookups["habits"]; completions: { habitId: string; value: number }[]; date: string; source?: "MANUAL" | "QUICK_ADD" }) {
  const { run } = useAction();
  const [local, setLocal] = React.useState(() => new Map(completions.map((c) => [c.habitId, c.value])));
  const dow = new Date(date + "T00:00:00Z").getUTCDay();
  const manual = habits.filter((h) => h.tracking === "MANUAL");
  if (!manual.length) return <p className="py-4 text-center text-[13px] text-muted">No manual habits yet. Create habits on the Habits page.</p>;
  return (
    <div className="flex flex-col gap-1">
      {manual.map((h) => {
        const val = local.get(h.id) ?? 0;
        const done = val >= h.target;
        const scheduled = h.frequency === "WEEKLY" || h.daysOfWeek.length === 0 || h.daysOfWeek.includes(dow);
        return (
          <button
            key={h.id}
            type="button"
            onClick={() => {
              const next = done ? 0 : h.target;
              setLocal(new Map(local).set(h.id, next));
              run(() => checkHabit({ habitId: h.id, date, value: next }, source), { successMessage: next ? `${h.name} ✓` : "Unchecked" }).then((ok) => {
                if (!ok) setLocal(new Map(local));
              });
            }}
            className={cn("flex items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors", done ? "border-success/30 bg-success/10" : "border-border hover:bg-hover")}
          >
            <span className={cn("flex size-5 items-center justify-center rounded-md border", done ? "border-success bg-success text-bg" : "border-border-strong")}>{done && <Check className="size-3.5" />}</span>
            <Icon name={h.icon} className="size-4" style={{ color: h.color }} />
            <span className="flex-1 text-[13px]">{h.name}</span>
            {!scheduled && <span className="text-[11px] text-faint">not scheduled today</span>}
            {h.unit && (
              <span className="text-[11px] text-faint">
                {h.target} {h.unit}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
