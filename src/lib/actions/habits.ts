"use server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { habitCheckSchema, habitSchema } from "@/lib/validation";
import { todayIn, toLocalTime } from "@/lib/time";
import { activityCreateData, fail, ok, parse, refresh, safe, type ActionResult } from "./utils";

export async function saveHabit(id: string | null, input: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const p = parse(habitSchema, input);
  if (!p.ok) return p.result;
  const d = p.data;
  if (d.tracking === "AUTO" && !d.autoMetric) return fail("Choose which records complete this habit automatically.", { autoMetric: "Required" });
  if (d.frequency === "WEEKLY" && !d.weeklyTarget) return fail("Set how many times per week.", { weeklyTarget: "Required" });
  const data = {
    name: d.name,
    description: d.description ?? null,
    icon: d.icon,
    color: d.color,
    frequency: d.frequency,
    daysOfWeek: d.frequency === "DAILY" ? d.daysOfWeek : [],
    weeklyTarget: d.frequency === "WEEKLY" ? (d.weeklyTarget ?? 1) : null,
    target: d.target,
    unit: d.unit ?? null,
    tracking: d.tracking,
    autoMetric: d.tracking === "AUTO" ? (d.autoMetric ?? null) : null,
    autoCategoryId: d.tracking === "AUTO" ? (d.autoCategoryId ?? null) : null,
  };
  return safe(async () => {
    if (id) {
      const r = await db.habit.updateMany({ where: { id, userId: user.id }, data });
      if (!r.count) return fail("Habit not found");
      refresh();
      return ok({ id }, "Habit updated");
    }
    const count = await db.habit.count({ where: { userId: user.id } });
    const h = await db.habit.create({ data: { ...data, userId: user.id, sortOrder: count } });
    refresh();
    return ok({ id: h.id }, "Habit created");
  });
}

export async function archiveHabit(id: string, archived: boolean): Promise<ActionResult> {
  const user = await requireUser();
  return safe(async () => {
    const r = await db.habit.updateMany({ where: { id, userId: user.id }, data: { archived } });
    if (!r.count) return fail("Habit not found");
    refresh();
    return ok(undefined, archived ? "Habit archived" : "Habit restored");
  });
}

export async function deleteHabit(id: string): Promise<ActionResult> {
  const user = await requireUser();
  return safe(async () => {
    const h = await db.habit.findFirst({ where: { id, userId: user.id }, include: { completions: true } });
    if (!h) return fail("Habit not found");
    const actIds = h.completions.map((c) => c.activityId).filter((x): x is string => !!x);
    await db.$transaction([db.activity.deleteMany({ where: { id: { in: actIds }, userId: user.id } }), db.habit.delete({ where: { id } })]);
    refresh();
    return ok(undefined, "Habit deleted");
  });
}

/** Logs (or updates) a manual habit completion for a date. value=0 removes it. */
export async function checkHabit(input: unknown, source: "MANUAL" | "QUICK_ADD" = "MANUAL"): Promise<ActionResult> {
  const user = await requireUser();
  const p = parse(habitCheckSchema, input);
  if (!p.ok) return p.result;
  const d = p.data;
  const today = todayIn(user.timezone);
  if (d.date > today) return fail("You can't complete a habit for a future date.");
  return safe(async () => {
    const habit = await db.habit.findFirst({ where: { id: d.habitId, userId: user.id } });
    if (!habit) return fail("Habit not found");
    if (habit.tracking === "AUTO") return fail("This habit completes automatically from your logged records.");
    const value = d.value ?? habit.target;
    const existing = await db.habitCompletion.findUnique({ where: { habitId_date: { habitId: habit.id, date: d.date } } });
    if (value <= 0) {
      if (existing) {
        if (existing.activityId) await db.activity.delete({ where: { id: existing.activityId } });
        else await db.habitCompletion.delete({ where: { id: existing.id } });
      }
      refresh();
      return ok(undefined, "Unchecked");
    }
    const title = `${habit.name}${habit.unit ? `: ${value} ${habit.unit}` : ""}`;
    if (existing) {
      await db.habitCompletion.update({ where: { id: existing.id }, data: { value, note: d.note ?? existing.note } });
      if (existing.activityId) await db.activity.update({ where: { id: existing.activityId }, data: { title, value, unit: habit.unit } });
    } else {
      const time = d.date === today ? toLocalTime(new Date(), user.timezone) : "20:00";
      await db.$transaction(async (tx) => {
        const act = await tx.activity.create({ data: activityCreateData(user, { type: "HABIT", title, date: d.date, time, value, unit: habit.unit, source }) });
        await tx.habitCompletion.create({ data: { habitId: habit.id, userId: user.id, date: d.date, value, note: d.note ?? null, activityId: act.id } });
      });
    }
    refresh();
    return ok(undefined, "Habit checked in");
  });
}
