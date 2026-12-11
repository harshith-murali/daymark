"use client";
import * as React from "react";
import { Controller, useFieldArray } from "react-hook-form";
import { Plus, Trash2 } from "lucide-react";
import { categorySchema, goalSchema, projectSchema } from "@/lib/validation";
import { saveCategory, saveGoal, saveProject } from "@/lib/actions/settings";
import { GOAL_METRICS, GOAL_METRIC_META } from "@/lib/constants";
import { useAction } from "@/components/app/use-action";
import { Checkbox, DayPicker, Field, Input, Select, TagInput, Textarea } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Icon, ICON_CHOICES } from "@/components/icon";
import { FormActions, errorOf, grid2, grid3, useZodForm } from "./common";
import { cn } from "@/lib/utils";

export function ProjectForm({ initial, onDone, onCancel }: { initial?: Partial<{ id: string; name: string; description: string | null; status: "ACTIVE" | "PAUSED" | "COMPLETED" | "ARCHIVED"; color: string; repoUrl: string | null; techStack: string[] }>; onDone?: () => void; onCancel?: () => void }) {
  const form = useZodForm(projectSchema, {
    name: initial?.name ?? "",
    description: initial?.description ?? "",
    status: initial?.status ?? "ACTIVE",
    color: initial?.color ?? "#f472b6",
    repoUrl: initial?.repoUrl ?? "",
    techStack: initial?.techStack ?? [],
  });
  const { pending, run } = useAction();
  const onSubmit = form.handleSubmit((v) => run(() => saveProject(initial?.id ?? null, v), { setError: form.setError as never, onSuccess: onDone }));
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
      <div className={grid2}>
        <Field label="Name" error={errorOf(form, "name")}>
          <Input autoFocus {...form.register("name")} />
        </Field>
        <div className="grid grid-cols-[1fr_56px] gap-3">
          <Field label="Status">
            <Select {...form.register("status")}>
              <option value="ACTIVE">Active</option>
              <option value="PAUSED">Paused</option>
              <option value="COMPLETED">Completed</option>
              <option value="ARCHIVED">Archived</option>
            </Select>
          </Field>
          <Field label="Color">
            <Input type="color" className="h-8 p-1" {...form.register("color")} />
          </Field>
        </div>
      </div>
      <Field label="Description">
        <Textarea rows={3} {...form.register("description")} />
      </Field>
      <Field label="Repository URL" error={errorOf(form, "repoUrl")}>
        <Input type="url" placeholder="https://github.com/…" {...form.register("repoUrl")} />
      </Field>
      <Controller control={form.control} name="techStack" render={({ field }) => <Field label="Tech stack"><TagInput value={(field.value as string[]) ?? []} onChange={field.onChange} placeholder="Next.js, Prisma…" /></Field>} />
      <FormActions pending={pending} onCancel={onCancel} />
    </form>
  );
}

export function GoalForm({ initial, categories, onDone, onCancel }: { initial?: Partial<{ id: string; metric: (typeof GOAL_METRICS)[number]; categoryId: string | null; label: string; target: number; period: "DAILY" | "WEEKLY"; mode: "AT_LEAST" | "AT_MOST" | "NEAR"; daysOfWeek: number[]; weight: number; enabled: boolean }>; categories: { id: string; name: string }[]; onDone?: () => void; onCancel?: () => void }) {
  const form = useZodForm(goalSchema, {
    metric: initial?.metric ?? "DSA_PROBLEMS",
    categoryId: initial?.categoryId ?? "",
    label: initial?.label ?? "",
    target: initial?.target ?? GOAL_METRIC_META[initial?.metric ?? "DSA_PROBLEMS"].defaultTarget,
    period: initial?.period ?? "DAILY",
    mode: initial?.mode ?? "AT_LEAST",
    daysOfWeek: initial?.daysOfWeek ?? [],
    weight: initial?.weight ?? 1,
    enabled: initial?.enabled ?? true,
  });
  const { pending, run } = useAction();
  const metric = form.watch("metric") as (typeof GOAL_METRICS)[number];
  const period = form.watch("period");
  const onSubmit = form.handleSubmit((v) => run(() => saveGoal(initial?.id ?? null, { ...v, label: v.label || GOAL_METRIC_META[v.metric].label }), { setError: form.setError as never, onSuccess: onDone }));
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
      <div className={grid2}>
        <Field label="Metric">
          <Select
            {...form.register("metric", {
              onChange: (e) => {
                const m = e.target.value as (typeof GOAL_METRICS)[number];
                if (!initial?.id) form.setValue("target", GOAL_METRIC_META[m].defaultTarget);
                if (m === "CALORIES") form.setValue("mode", "NEAR");
              },
            })}
          >
            {GOAL_METRICS.map((m) => (
              <option key={m} value={m}>
                {GOAL_METRIC_META[m].label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Label">
          <Input placeholder={GOAL_METRIC_META[metric].label} {...form.register("label")} />
        </Field>
      </div>
      {(metric === "CATEGORY_MINUTES" || metric === "CATEGORY_COUNT") && (
        <Field label="Category" error={errorOf(form, "categoryId")}>
          <Select {...form.register("categoryId")}>
            <option value="">Choose…</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <div className={grid3}>
        <Field label="Rule">
          <Select {...form.register("mode")}>
            <option value="AT_LEAST">At least</option>
            <option value="AT_MOST">At most</option>
            <option value="NEAR">About (±10%)</option>
          </Select>
        </Field>
        <Field label={`Target (${GOAL_METRIC_META[metric].unit})`} error={errorOf(form, "target")}>
          <Input type="number" step="any" {...form.register("target")} />
        </Field>
        <Field label="Weight" hint="Importance in the daily score">
          <Select {...form.register("weight")}>
            {[1, 2, 3, 4, 5].map((w) => (
              <option key={w} value={w}>
                {w}×
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className={grid2}>
        <Field label="Period">
          <Select {...form.register("period")}>
            <option value="DAILY">Daily</option>
            <option value="WEEKLY">Weekly total</option>
          </Select>
        </Field>
        {period === "DAILY" && (
          <Controller control={form.control} name="daysOfWeek" render={({ field }) => <Field label="Applies on" hint="Other days are rest days"><DayPicker value={(field.value as number[]) ?? []} onChange={field.onChange} /></Field>} />
        )}
      </div>
      <FormActions pending={pending} onCancel={onCancel} extra={<Checkbox label="Enabled" {...form.register("enabled")} />} />
    </form>
  );
}

export function CategoryForm({ initial, onDone, onCancel }: { initial?: Partial<{ id: string; name: string; icon: string; color: string; productive: boolean; fields: { key: string; label: string; type: "text" | "number" | "boolean" | "select"; unit?: string; options?: string[] }[] }>; onDone?: () => void; onCancel?: () => void }) {
  const form = useZodForm(categorySchema, {
    name: initial?.name ?? "",
    icon: initial?.icon ?? "shapes",
    color: initial?.color ?? "#94a3b8",
    productive: initial?.productive ?? true,
    fields: (initial?.fields ?? []).map((f) => ({ ...f, unit: f.unit ?? "", options: f.options ?? [] })),
  });
  const fields = useFieldArray({ control: form.control, name: "fields" as never });
  const { pending, run } = useAction();
  const onSubmit = form.handleSubmit((v) =>
    run(() => saveCategory(initial?.id ?? null, { ...v, fields: v.fields.map((f) => ({ ...f, options: f.type === "select" ? f.options : undefined })) }), { setError: form.setError as never, onSuccess: onDone }),
  );
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
      <div className="grid grid-cols-[1fr_56px] gap-3">
        <Field label="Name" error={errorOf(form, "name")}>
          <Input autoFocus placeholder="Guitar practice" {...form.register("name")} />
        </Field>
        <Field label="Color">
          <Input type="color" className="h-8 p-1" {...form.register("color")} />
        </Field>
      </div>
      <Controller
        control={form.control}
        name="icon"
        render={({ field }) => (
          <Field label="Icon">
            <div className="flex flex-wrap gap-1">
              {ICON_CHOICES.map((ic) => (
                <button type="button" key={ic} onClick={() => field.onChange(ic)} className={cn("flex size-7 items-center justify-center rounded-md border text-muted hover:text-fg", field.value === ic ? "border-accent bg-accent-soft text-accent" : "border-border")} aria-label={ic}>
                  <Icon name={ic} className="size-3.5" />
                </button>
              ))}
            </div>
          </Field>
        )}
      />
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-muted">Custom fields</span>
          <Button type="button" variant="ghost" size="sm" onClick={() => fields.append({ key: "", label: "", type: "text", unit: "", options: [] } as never)}>
            <Plus /> Add field
          </Button>
        </div>
        {fields.fields.length === 0 && <p className="text-xs text-faint">Optional. Add fields like “Pages” (number) or “Mood” (select) to capture structured data.</p>}
        {fields.fields.map((f, i) => {
          const type = form.watch(`fields.${i}.type` as never) as unknown as string;
          return (
            <div key={f.id} className="flex flex-col gap-2 rounded-lg border border-border p-2.5">
              <div className="grid grid-cols-[1fr_1fr_110px_32px] gap-2">
                <Input
                  placeholder="Label"
                  className="h-7"
                  {...form.register(`fields.${i}.label` as never, {
                    onChange: (e) => {
                      const k = form.getValues(`fields.${i}.key` as never) as unknown as string;
                      if (!k || initial?.fields?.[i]?.key === undefined) form.setValue(`fields.${i}.key` as never, String(e.target.value).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").replace(/^(\d)/, "f_$1").slice(0, 30) as never);
                    },
                  })}
                />
                <Input placeholder="key" className="h-7 font-mono text-xs" aria-invalid={!!errorOf(form, `fields.${i}.key`)} {...form.register(`fields.${i}.key` as never)} />
                <Select className="h-7" {...form.register(`fields.${i}.type` as never)}>
                  <option value="text">Text</option>
                  <option value="number">Number</option>
                  <option value="boolean">Yes / no</option>
                  <option value="select">Select</option>
                </Select>
                <Button type="button" variant="ghost" size="icon-sm" onClick={() => fields.remove(i)} aria-label="Remove field">
                  <Trash2 />
                </Button>
              </div>
              {type === "number" && <Input placeholder="Unit (e.g. pages)" className="h-7" {...form.register(`fields.${i}.unit` as never)} />}
              {type === "select" && (
                <Controller control={form.control} name={`fields.${i}.options` as never} render={({ field }) => <TagInput value={(field.value as string[]) ?? []} onChange={field.onChange} placeholder="Options…" />} />
              )}
              {errorOf(form, `fields.${i}.key`) && <p className="text-[11px] text-danger">Key: {errorOf(form, `fields.${i}.key`)}</p>}
            </div>
          );
        })}
      </div>
      <FormActions pending={pending} onCancel={onCancel} extra={<Checkbox label="Counts as productive time" {...form.register("productive")} />} />
    </form>
  );
}
