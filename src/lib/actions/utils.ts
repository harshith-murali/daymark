import "server-only";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { CurrentUser } from "@/lib/auth";
import { zonedToUtc, type DateStr } from "@/lib/time";
import type { Prisma } from "@/generated/prisma/client";
import type { ActivityTypeKey } from "@/lib/constants";

export type ActionResult<T = undefined> = { ok: true; data?: T; message?: string } | { ok: false; error: string; fieldErrors?: Record<string, string> };

export function ok<T>(data?: T, message?: string): ActionResult<T> {
  return { ok: true, data, message };
}
export function fail(error: string, fieldErrors?: Record<string, string>): ActionResult<never> {
  return { ok: false, error, fieldErrors };
}

export function parse<S extends z.ZodType>(schema: S, input: unknown): { ok: true; data: z.output<S> } | { ok: false; result: ActionResult<never> } {
  const r = schema.safeParse(input);
  if (r.success) return { ok: true, data: r.data };
  const fieldErrors: Record<string, string> = {};
  for (const issue of r.error.issues) {
    const key = issue.path.join(".");
    if (!fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  return { ok: false, result: fail(r.error.issues[0]?.message ?? "Invalid input", fieldErrors) };
}

export function refresh() {
  revalidatePath("/", "layout");
}

export async function safe<T>(fn: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await fn();
  } catch (e: unknown) {
    const code = (e as { code?: string })?.code;
    if (code === "P2002") return fail("A record with these details already exists.");
    if (code === "P2003") return fail("This record is referenced by other records and can't be removed.");
    if (code === "P2025") return fail("Record not found.");
    if ((e as Error)?.message?.includes("NEXT_REDIRECT")) throw e;
    console.error("[action]", e);
    return fail("Something went wrong. Please try again.");
  }
}

export type ActivityData = {
  type: ActivityTypeKey;
  title: string;
  date: DateStr;
  time: string;
  durationMin?: number | null;
  description?: string | null;
  categoryId?: string | null;
  projectId?: string | null;
  subjectId?: string | null;
  value?: number | null;
  unit?: string | null;
  fields?: Prisma.InputJsonValue | null;
  source?: "MANUAL" | "QUICK_ADD" | "IMPORT" | "SEED";
};

export function activityCreateData(user: Pick<CurrentUser, "id" | "timezone">, a: ActivityData): Prisma.ActivityUncheckedCreateInput {
  return {
    userId: user.id,
    type: a.type,
    title: a.title.slice(0, 200),
    description: a.description ?? null,
    occurredAt: zonedToUtc(a.date, a.time, user.timezone),
    localDate: a.date,
    durationMin: a.durationMin ?? null,
    categoryId: a.categoryId ?? null,
    projectId: a.projectId ?? null,
    subjectId: a.subjectId ?? null,
    value: a.value ?? null,
    unit: a.unit ?? null,
    fields: a.fields ?? undefined,
    source: a.source ?? "MANUAL",
  };
}

export function activityUpdateData(user: CurrentUser, a: Partial<ActivityData> & { date: DateStr; time: string }): Prisma.ActivityUncheckedUpdateInput {
  const out: Prisma.ActivityUncheckedUpdateInput = {
    occurredAt: zonedToUtc(a.date, a.time, user.timezone),
    localDate: a.date,
  };
  if (a.title !== undefined) out.title = a.title.slice(0, 200);
  if (a.durationMin !== undefined) out.durationMin = a.durationMin;
  if (a.description !== undefined) out.description = a.description;
  if (a.categoryId !== undefined) out.categoryId = a.categoryId;
  if (a.projectId !== undefined) out.projectId = a.projectId;
  if (a.subjectId !== undefined) out.subjectId = a.subjectId;
  if (a.value !== undefined) out.value = a.value;
  if (a.unit !== undefined) out.unit = a.unit;
  return out;
}

export function slugify(s: string) {
  return (
    s
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 50) || "category"
  );
}
