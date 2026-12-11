import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth";
import { aggregateDays, sumMetrics, type ActivityRow, type DayMetrics, type HabitCompletionRow, type HabitDef } from "@/lib/engine/metrics";
import type { GoalDef } from "@/lib/engine/score";
import type { ActivityTypeKey, GoalMetricKey } from "@/lib/constants";
import { addDays, eachDay, toLocalDate, todayIn, type DateStr } from "@/lib/time";

const asDays = (v: unknown): number[] => (Array.isArray(v) ? v.filter((x): x is number => typeof x === "number") : []);

/** Loads every activity row (lean select) for the user once per request. */
export const loadActivityRows = cache(async (userId: string): Promise<ActivityRow[]> => {
  const rows = await db.activity.findMany({
    where: { userId },
    select: {
      id: true,
      type: true,
      localDate: true,
      durationMin: true,
      categoryId: true,
      projectId: true,
      subjectId: true,
      category: { select: { productive: true } },
      nutrition: { select: { calories: true, protein: true, carbs: true, fat: true } },
      problem: { select: { platform: true, status: true, difficulty: true, topics: true } },
      revision: { select: { problem: { select: { platform: true } } } },
      contest: { select: { platform: true } },
      workout: { select: { kind: true } },
      dailyJournal: { select: { id: true } },
    },
    orderBy: { occurredAt: "asc" },
  });
  return rows.map((r) => ({
    id: r.id,
    type: r.type as ActivityTypeKey,
    localDate: r.localDate,
    durationMin: r.durationMin,
    categoryId: r.categoryId,
    projectId: r.projectId,
    subjectId: r.subjectId,
    categoryProductive: r.category?.productive ?? null,
    nutrition: r.nutrition,
    problem: r.problem,
    revisionPlatform: r.revision?.problem.platform ?? null,
    contest: r.contest,
    workout: r.workout,
    isReflection: !!r.dailyJournal,
  }));
});

export const loadGoals = cache(async (userId: string): Promise<GoalDef[]> => {
  const goals = await db.goal.findMany({ where: { userId }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
  return goals.map((g) => ({
    id: g.id,
    metric: g.metric as GoalMetricKey,
    categoryId: g.categoryId,
    label: g.label,
    target: g.target,
    period: g.period,
    mode: g.mode,
    daysOfWeek: asDays(g.daysOfWeek),
    weight: g.weight,
    enabled: g.enabled,
  }));
});

export const loadHabits = cache(async (userId: string, tz: string) => {
  const [habits, completions] = await Promise.all([
    db.habit.findMany({ where: { userId }, orderBy: [{ archived: "asc" }, { sortOrder: "asc" }, { createdAt: "asc" }] }),
    db.habitCompletion.findMany({ where: { userId }, select: { habitId: true, date: true, value: true } }),
  ]);
  const defs: HabitDef[] = habits.map((h) => ({
    id: h.id,
    name: h.name,
    frequency: h.frequency,
    daysOfWeek: asDays(h.daysOfWeek),
    weeklyTarget: h.weeklyTarget,
    target: h.target,
    tracking: h.tracking,
    autoMetric: (h.autoMetric as GoalMetricKey | null) ?? null,
    autoCategoryId: h.autoCategoryId,
    // Back-filled check-ins before the habit was created still count.
    createdDate: completions.reduce((min, c) => (c.habitId === h.id && c.date < min ? c.date : min), toLocalDate(h.createdAt, tz)),
    archived: h.archived,
  }));
  return { habits, defs, completions: completions as HabitCompletionRow[] };
});

export type History = {
  today: DateStr;
  firstDate: DateStr;
  /** First day that counts for scores/consistency: account creation or first record, whichever is earlier. */
  since: DateStr;
  days: Map<DateStr, DayMetrics>;
  goals: GoalDef[];
  habitDefs: HabitDef[];
  completions: HabitCompletionRow[];
  rows: ActivityRow[];
};

/** Per-day metrics from the user's first record (or `minDays` ago) through today. */
export const loadHistory = cache(async (user: CurrentUser, minFrom?: DateStr): Promise<History> => {
  const today = todayIn(user.timezone);
  const [rows, goals, habitData] = await Promise.all([loadActivityRows(user.id), loadGoals(user.id), loadHabits(user.id, user.timezone)]);
  let first = rows.length ? rows.reduce((min, r) => (r.localDate < min ? r.localDate : min), today) : today;
  const fallback = minFrom ?? addDays(today, -400);
  if (fallback < first) first = fallback;
  // Never aggregate future-dated rows into "today or earlier" views.
  const days = aggregateDays(eachDay(first, today), rows, habitData.defs, habitData.completions);
  const firstRecord = rows.length ? rows.reduce((min, r) => (r.localDate < min ? r.localDate : min), today) : today;
  const since = [user.createdDate, firstRecord, today].sort()[0];
  return { today, firstDate: first, since, days, goals, habitDefs: habitData.defs, completions: habitData.completions, rows };
});

export function rangeDays(h: History, from: DateStr, to: DateStr): DayMetrics[] {
  const out: DayMetrics[] = [];
  for (const d of eachDay(from, to)) {
    const m = h.days.get(d);
    if (m) out.push(m);
  }
  return out;
}

export function rangeTotals(h: History, from: DateStr, to: DateStr) {
  return sumMetrics(rangeDays(h, from, to));
}
