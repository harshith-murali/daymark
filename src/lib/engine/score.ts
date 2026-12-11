// Daily scorecard. Goals are configurable, weighted and scheduled by day of week.
// Days on which a goal isn't scheduled are excluded (rest days never count as failures).
import { GOAL_METRIC_META, type GoalMetricKey } from "@/lib/constants";
import { dayOfWeek, type DateStr } from "@/lib/time";
import { metricFromDay, type DayMetrics } from "./metrics";

export type GoalDef = {
  id: string;
  metric: GoalMetricKey;
  categoryId: string | null;
  label: string;
  target: number;
  period: "DAILY" | "WEEKLY";
  mode: "AT_LEAST" | "AT_MOST" | "NEAR";
  daysOfWeek: number[];
  weight: number;
  enabled: boolean;
};

export type GoalStatus = "met" | "partial" | "missed" | "pending" | "rest" | "na";

export type GoalResult = {
  goalId: string;
  label: string;
  metric: GoalMetricKey;
  unit: string;
  actual: number | null;
  target: number;
  mode: GoalDef["mode"];
  weight: number;
  progress: number;
  status: GoalStatus;
};

export type DayScore = {
  date: DateStr;
  /** 0..100, or null when no goal was scheduled (rest day). */
  score: number | null;
  results: GoalResult[];
  scheduledWeight: number;
};

export const NEAR_TOLERANCE = 0.1;

export function goalProgress(actual: number, target: number, mode: GoalDef["mode"]): number {
  if (target <= 0) return actual > 0 ? 1 : 0;
  if (mode === "AT_LEAST") return Math.max(0, Math.min(1, actual / target));
  if (mode === "AT_MOST") return actual <= target ? 1 : Math.max(0, 1 - (actual - target) / target);
  // NEAR: within ±10% counts as met.
  const lo = target * (1 - NEAR_TOLERANCE);
  const hi = target * (1 + NEAR_TOLERANCE);
  if (actual >= lo && actual <= hi) return 1;
  if (actual < lo) return Math.max(0, actual / lo);
  return Math.max(0, 1 - (actual - hi) / (target * 0.5));
}

const NUTRITION_METRICS: GoalMetricKey[] = ["CALORIES", "PROTEIN"];

export function isScheduledOn(goal: Pick<GoalDef, "daysOfWeek">, date: DateStr) {
  return goal.daysOfWeek.length === 0 || goal.daysOfWeek.includes(dayOfWeek(date));
}

export function scoreDay(date: DateStr, goals: GoalDef[], m: DayMetrics, today: DateStr): DayScore {
  const results: GoalResult[] = [];
  let wSum = 0;
  let pSum = 0;
  for (const g of goals) {
    if (!g.enabled || g.period !== "DAILY") continue;
    const unit = GOAL_METRIC_META[g.metric].unit;
    const base = { goalId: g.id, label: g.label, metric: g.metric, unit, target: g.target, mode: g.mode, weight: g.weight };
    if (!isScheduledOn(g, date)) {
      results.push({ ...base, actual: null, progress: 0, status: "rest" });
      continue;
    }
    const raw = metricFromDay(m, g.metric, g.categoryId);
    if (raw === null) {
      results.push({ ...base, actual: null, progress: 0, status: "na" });
      continue;
    }
    // A nutrition goal is never "met" without logged meals — absence of data is not success.
    const noData = NUTRITION_METRICS.includes(g.metric) && m.meals === 0;
    const progress = noData ? 0 : goalProgress(raw, g.target, g.mode);
    let status: GoalStatus = progress >= 1 ? "met" : progress > 0 ? "partial" : "missed";
    if (status !== "met" && date === today) status = "pending";
    results.push({ ...base, actual: noData ? 0 : raw, progress, status });
    wSum += g.weight;
    pSum += g.weight * progress;
  }
  return { date, score: wSum > 0 ? Math.round((pSum / wSum) * 100) : null, results, scheduledWeight: wSum };
}

export type WeeklyGoalResult = GoalResult & { periodStart: DateStr };

/** Weekly goals (e.g. "4 workouts per week", "1 Codeforces contest per week") summed across the week. */
export function scoreWeeklyGoals(goals: GoalDef[], week: DayMetrics[], weekStart: DateStr, weekComplete: boolean): WeeklyGoalResult[] {
  return goals
    .filter((g) => g.enabled && g.period === "WEEKLY")
    .map((g) => {
      let actual = 0;
      for (const d of week) actual += metricFromDay(d, g.metric, g.categoryId) ?? 0;
      if (g.metric === "HABITS") {
        const sched = week.reduce((s, d) => s + d.habitsScheduled, 0);
        const done = week.reduce((s, d) => s + d.habitsDone, 0);
        actual = sched ? (done / sched) * 100 : 0;
      }
      const progress = goalProgress(actual, g.target, g.mode);
      let status: GoalStatus = progress >= 1 ? "met" : progress > 0 ? "partial" : "missed";
      if (status !== "met" && !weekComplete) status = "pending";
      return {
        goalId: g.id,
        label: g.label,
        metric: g.metric,
        unit: GOAL_METRIC_META[g.metric].unit,
        actual,
        target: g.target,
        mode: g.mode,
        weight: g.weight,
        progress,
        status,
        periodStart: weekStart,
      };
    });
}
