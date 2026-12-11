"use server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { workoutSchema } from "@/lib/validation";
import { activityCreateData, activityUpdateData, fail, ok, parse, refresh, safe, type ActionResult } from "./utils";
import type { Prisma } from "@/generated/prisma/client";

async function resolveExercises(tx: Prisma.TransactionClient, userId: string, names: string[]) {
  const unique = [...new Set(names.map((n) => n.trim()).filter(Boolean))];
  const map = new Map<string, string>();
  for (const name of unique) {
    const ex = await tx.exercise.upsert({ where: { userId_name: { userId, name } }, create: { userId, name }, update: {} });
    map.set(name, ex.id);
  }
  return map;
}

export async function saveWorkout(id: string | null, input: unknown, source: "MANUAL" | "QUICK_ADD" = "MANUAL"): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const p = parse(workoutSchema, input);
  if (!p.ok) return p.result;
  const d = p.data;
  return safe(async () => {
    const detail = { kind: d.kind, distanceKm: d.distanceKm ?? null, steps: d.steps ?? null, caloriesBurned: d.caloriesBurned ?? null };
    const result = await db.$transaction(async (tx) => {
      const exMap = await resolveExercises(tx, user.id, d.sets.map((s) => s.exercise));
      const sets = d.sets.map((s, i) => ({
        exerciseId: exMap.get(s.exercise.trim())!,
        setIndex: i,
        reps: s.reps ?? null,
        weightKg: s.weightKg ?? null,
        durationSec: s.durationSec ?? null,
        restSec: s.restSec ?? null,
      }));
      if (id) {
        const w = await tx.workout.findFirst({ where: { id, userId: user.id } });
        if (!w) return null;
        await tx.activity.update({ where: { id: w.activityId }, data: activityUpdateData(user, { date: d.date, time: d.time, title: d.title, durationMin: d.durationMin ?? null, description: d.notes ?? null }) });
        await tx.workout.update({ where: { id }, data: detail });
        await tx.workoutSet.deleteMany({ where: { workoutId: id } });
        if (sets.length) await tx.workoutSet.createMany({ data: sets.map((s) => ({ ...s, workoutId: id })) });
        return id;
      }
      const act = await tx.activity.create({ data: activityCreateData(user, { type: "WORKOUT", title: d.title, date: d.date, time: d.time, durationMin: d.durationMin ?? null, description: d.notes ?? null, source }) });
      const w = await tx.workout.create({ data: { ...detail, userId: user.id, activityId: act.id } });
      if (sets.length) await tx.workoutSet.createMany({ data: sets.map((s) => ({ ...s, workoutId: w.id })) });
      return w.id;
    });
    if (!result) return fail("Workout not found");
    refresh();
    return ok({ id: result }, id ? "Workout updated" : "Workout logged");
  });
}

export async function renameExercise(id: string, name: string, muscleGroup?: string): Promise<ActionResult> {
  const user = await requireUser();
  const n = name.trim().slice(0, 80);
  if (!n) return fail("Name is required");
  return safe(async () => {
    const r = await db.exercise.updateMany({ where: { id, userId: user.id }, data: { name: n, muscleGroup: muscleGroup?.trim().slice(0, 40) || null } });
    if (!r.count) return fail("Exercise not found");
    refresh();
    return ok(undefined, "Exercise updated");
  });
}

export async function deleteExercise(id: string): Promise<ActionResult> {
  const user = await requireUser();
  return safe(async () => {
    const used = await db.workoutSet.count({ where: { exerciseId: id, workout: { userId: user.id } } });
    if (used) return fail(`This exercise is used in ${used} logged set(s). Delete those workouts first.`);
    await db.exercise.deleteMany({ where: { id, userId: user.id } });
    refresh();
    return ok(undefined, "Exercise deleted");
  });
}
