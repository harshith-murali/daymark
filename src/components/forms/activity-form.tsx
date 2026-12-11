"use client";
import * as React from "react";
import { Controller } from "react-hook-form";
import { activitySchema } from "@/lib/validation";
import { createActivity, updateActivity } from "@/lib/actions/activities";
import { useAction } from "@/components/app/use-action";
import { useNow } from "@/components/app/user-context";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormActions, MoreDetails, WhenFields, errorOf, grid2, useZodForm } from "./common";
import type { Lookups } from "@/lib/actions/lookups";

type Kind = "CUSTOM" | "STUDY" | "PROJECT";
const n = (v: number | null | undefined) => (v === null || v === undefined ? ("" as unknown as number) : v);

export type ActivityInitial = Partial<{
  id: string;
  type: Kind;
  title: string;
  categoryId: string | null;
  projectId: string | null;
  subjectId: string | null;
  date: string;
  time: string;
  durationMin: number | null;
  value: number | null;
  unit: string | null;
  description: string | null;
  fields: Record<string, string | number | boolean | null> | null;
}>;

/** Universal activity logger: custom categories (with custom fields), study sessions and project work. */
export function ActivityForm({
  kind = "CUSTOM",
  initial,
  lookups,
  compact,
  onDone,
  onCancel,
  source = "MANUAL",
}: {
  kind?: Kind;
  initial?: ActivityInitial;
  lookups: Pick<Lookups, "categories" | "projects" | "subjects">;
  compact?: boolean;
  onDone?: () => void;
  onCancel?: () => void;
  source?: "MANUAL" | "QUICK_ADD";
}) {
  const now = useNow()();
  const type = initial?.type ?? kind;
  const form = useZodForm(activitySchema, {
    type,
    title: initial?.title ?? "",
    categoryId: initial?.categoryId ?? (type === "CUSTOM" ? (lookups.categories[0]?.id ?? "") : ""),
    projectId: initial?.projectId ?? (type === "PROJECT" ? (lookups.projects[0]?.id ?? "") : ""),
    subjectId: initial?.subjectId ?? (type === "STUDY" ? (lookups.subjects.find((s) => s.current)?.id ?? "") : ""),
    date: initial?.date ?? now.date,
    time: initial?.time ?? now.time,
    durationMin: n(initial?.durationMin ?? (type === "CUSTOM" ? null : 60)),
    value: n(initial?.value),
    unit: initial?.unit ?? "",
    description: initial?.description ?? "",
    fields: initial?.fields ?? {},
  });
  const { pending, run } = useAction();
  const categoryId = form.watch("categoryId") as string;
  const category = lookups.categories.find((c) => c.id === categoryId);

  const onSubmit = form.handleSubmit((v) => {
    const title =
      v.title ||
      (type === "PROJECT" ? `Worked on ${lookups.projects.find((p) => p.id === v.projectId)?.name ?? "project"}` : type === "STUDY" ? `Studied ${lookups.subjects.find((s) => s.id === v.subjectId)?.name ?? ""}`.trim() : (category?.name ?? "Activity"));
    // keep only fields defined on the category
    const fields = category ? Object.fromEntries(category.fields.map((f) => [f.key, v.fields?.[f.key] ?? null]).filter(([, x]) => x !== "" && x !== null)) : undefined;
    const payload = { ...v, title, fields };
    return run(() => (initial?.id ? updateActivity(initial.id, payload) : createActivity(payload, source)), {
      setError: form.setError as never,
      onSuccess: () => {
        if (!initial?.id) form.reset({ ...form.getValues(), title: "", description: "", value: "" as unknown as number, fields: {} });
        onDone?.();
      },
    });
  });

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
      {type === "CUSTOM" && (
        <Field label="Category" hint={!lookups.categories.length ? "Create categories in Settings → Categories" : undefined}>
          <Select {...form.register("categoryId")}>
            <option value="">Uncategorized</option>
            {lookups.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {type === "PROJECT" && (
        <Field label="Project" error={errorOf(form, "projectId")} hint={!lookups.projects.length ? "Create a project on the Projects page" : undefined}>
          <Select {...form.register("projectId")}>
            <option value="">No project</option>
            {lookups.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {type === "STUDY" && (
        <Field label="Subject" error={errorOf(form, "subjectId")}>
          <Select {...form.register("subjectId")}>
            <option value="">General study</option>
            {lookups.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {!s.current ? ` · ${s.semester}` : ""}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <div className={grid2}>
        <Field label={type === "PROJECT" ? "What did you work on?" : "Title"} error={errorOf(form, "title")}>
          <Input autoFocus placeholder={type === "PROJECT" ? "Implemented authentication" : type === "STUDY" ? "Revised process scheduling" : (category?.name ?? "Activity")} {...form.register("title")} />
        </Field>
        <Field label="Duration (min)" error={errorOf(form, "durationMin")}>
          <Input type="number" inputMode="numeric" {...form.register("durationMin")} />
        </Field>
      </div>
      {category && category.fields.length > 0 && (
        <div className={grid2}>
          {category.fields.map((f) => (
            <Controller
              key={f.key}
              control={form.control}
              name={`fields.${f.key}` as never}
              render={({ field }) => {
                const val = field.value as unknown;
                return (
                  <Field label={`${f.label}${f.unit ? ` (${f.unit})` : ""}`}>
                    {f.type === "select" ? (
                      <Select value={(val as string) ?? ""} onChange={(e) => field.onChange(e.target.value)}>
                        <option value="">—</option>
                        {(f.options ?? []).map((o) => (
                          <option key={o} value={o}>
                            {o}
                          </option>
                        ))}
                      </Select>
                    ) : f.type === "boolean" ? (
                      <label className="flex h-8 items-center gap-2 text-[13px]">
                        <input type="checkbox" className="accent-[var(--accent)]" checked={!!val} onChange={(e) => field.onChange(e.target.checked)} /> Yes
                      </label>
                    ) : (
                      <Input
                        type={f.type === "number" ? "number" : "text"}
                        step="any"
                        value={(val as string | number | undefined) ?? ""}
                        onChange={(e) => field.onChange(f.type === "number" ? (e.target.value === "" ? "" : Number(e.target.value)) : e.target.value)}
                      />
                    )}
                  </Field>
                );
              }}
            />
          ))}
        </div>
      )}
      <MoreDetails label="Time, value & description" defaultOpen={!compact && !!initial?.id}>
        <WhenFields form={form} />
        {type === "CUSTOM" && (
          <div className={grid2}>
            <Field label="Value (optional)">
              <Input type="number" step="any" {...form.register("value")} />
            </Field>
            <Field label="Unit">
              <Input placeholder="pages, km…" {...form.register("unit")} />
            </Field>
          </div>
        )}
        <Field label="Description">
          <Textarea rows={3} {...form.register("description")} />
        </Field>
      </MoreDetails>
      <FormActions pending={pending} onCancel={onCancel} submitLabel={initial?.id ? "Save changes" : "Log activity"} />
    </form>
  );
}
