"use server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { activitySchema } from "@/lib/validation";
import { activityCreateData, activityUpdateData, fail, ok, parse, refresh, safe, type ActionResult } from "./utils";
import type { Prisma } from "@/generated/prisma/client";

async function checkRefs(userId: string, d: { categoryId?: string; projectId?: string; subjectId?: string }) {
  if (d.categoryId && !(await db.category.findFirst({ where: { id: d.categoryId, userId } }))) return "Unknown category";
  if (d.projectId && !(await db.project.findFirst({ where: { id: d.projectId, userId } }))) return "Unknown project";
  if (d.subjectId && !(await db.subject.findFirst({ where: { id: d.subjectId, userId } }))) return "Unknown subject";
  return null;
}

export async function createActivity(input: unknown, source: "MANUAL" | "QUICK_ADD" = "MANUAL"): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const p = parse(activitySchema, input);
  if (!p.ok) return p.result;
  const d = p.data;
  return safe(async () => {
    const err = await checkRefs(user.id, d);
    if (err) return fail(err);
    const a = await db.activity.create({
      data: activityCreateData(user, { ...d, fields: (d.fields ?? null) as Prisma.InputJsonValue | null, source }),
    });
    refresh();
    return ok({ id: a.id }, "Activity logged");
  });
}

export async function updateActivity(id: string, input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const p = parse(activitySchema, input);
  if (!p.ok) return p.result;
  const d = p.data;
  return safe(async () => {
    const existing = await db.activity.findFirst({ where: { id, userId: user.id } });
    if (!existing) return fail("Activity not found");
    if (!["CUSTOM", "STUDY", "PROJECT"].includes(existing.type)) return fail("Edit this record from its own module.");
    const err = await checkRefs(user.id, d);
    if (err) return fail(err);
    await db.activity.update({
      where: { id },
      data: {
        ...activityUpdateData(user, { ...d, categoryId: d.categoryId ?? null, projectId: d.projectId ?? null, subjectId: d.subjectId ?? null, durationMin: d.durationMin ?? null, description: d.description ?? null, value: d.value ?? null, unit: d.unit ?? null }),
        type: d.type,
        fields: (d.fields ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });
    refresh();
    return ok(undefined, "Activity updated");
  });
}

/** Deletes any activity (from the timeline or a module) plus records that only exist because of it. */
export async function deleteActivity(id: string): Promise<ActionResult> {
  const user = await requireUser();
  return safe(async () => {
    const a = await db.activity.findFirst({ where: { id, userId: user.id }, include: { problem: { include: { revisions: true } } } });
    if (!a) return fail("Activity not found");
    const extra = a.problem?.revisions.map((r) => r.activityId) ?? [];
    await db.$transaction(async (tx) => {
      if (a.type === "REVISION") {
        const rev = await tx.problemRevision.findUnique({ where: { activityId: id } });
        if (rev) await tx.problem.update({ where: { id: rev.problemId }, data: { revisionCount: { decrement: 1 } } });
      }
      if (extra.length) await tx.activity.deleteMany({ where: { id: { in: extra }, userId: user.id } });
      await tx.activity.delete({ where: { id } });
    });
    refresh();
    return ok(undefined, "Deleted");
  });
}
