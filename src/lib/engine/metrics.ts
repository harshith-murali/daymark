// Pure aggregation of activity records into per-day metrics. Every number shown in
// Daymark (dashboard, scorecard, heatmap, analytics, weekly review, AI context)
// is computed here from actual stored records.
import { PRODUCTIVE_TYPES, type ActivityTypeKey, type GoalMetricKey } from "@/lib/constants";
import { dayOfWeek, type DateStr } from "@/lib/time";

export type ActivityRow = {
  id: string;
  type: ActivityTypeKey;
  localDate: DateStr;
  durationMin: number | null;
  categoryId: string | null;
  projectId: string | null;
  subjectId: string | null;
  categoryProductive?: boolean | null;
  nutrition?: { calories: number; protein: number; carbs: number; fat: number } | null;
  problem?: { platform: string; status: string; difficulty: string | null; topics: unknown } | null;
  revisionPlatform?: string | null;
  contest?: { platform: string } | null;
  workout?: { kind: string } | null;
  /** True for the activity created by the structured daily reflection. */
  isReflection?: boolean;
};

export type HabitDef = {
  id: string;
  name: string;
  frequency: "DAILY" | "WEEKLY";
  daysOfWeek: number[];
  weeklyTarget: number | null;
  target: number;
  tracking: "MANUAL" | "AUTO";
  autoMetric: GoalMetricKey | null;
  autoCategoryId: string | null;
  createdDate: DateStr;
  archived: boolean;
};

export type HabitCompletionRow = { habitId: string; date: DateStr; value: number };

export type DayMetrics = {
  date: DateStr;
  activities: number;
  productiveMin: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  meals: number;
  workouts: number;
  activeMin: number;
  dsa: number;
  leetcode: number;
  codeforces: number;
  attempted: number;
  revisions: number;
  contests: number;
  studyMin: number;
  lectures: number;
  assignmentsDone: number;
  projectMin: number;
  journalEntries: number;
  reflection: boolean;
  habitsScheduled: number;
  habitsDone: number;
  habitCompletions: number;
  customCount: number;
  categoryMin: Record<string, number>;
  categoryCount: Record<string, number>;
  minutesByType: Partial<Record<ActivityTypeKey, number>>;
  countByType: Partial<Record<ActivityTypeKey, number>>;
  /** Activity counts per heatmap/streak module key. */
  modules: Record<string, number>;
};

export function emptyDay(date: DateStr): DayMetrics {
  return {
    date,
    activities: 0,
    productiveMin: 0,
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    meals: 0,
    workouts: 0,
    activeMin: 0,
    dsa: 0,
    leetcode: 0,
    codeforces: 0,
    attempted: 0,
    revisions: 0,
    contests: 0,
    studyMin: 0,
    lectures: 0,
    assignmentsDone: 0,
    projectMin: 0,
    journalEntries: 0,
    reflection: false,
    habitsScheduled: 0,
    habitsDone: 0,
    habitCompletions: 0,
    customCount: 0,
    categoryMin: {},
    categoryCount: {},
    minutesByType: {},
    countByType: {},
    modules: {},
  };
}

const bump = (rec: Record<string, number>, key: string, by = 1) => {
  rec[key] = (rec[key] ?? 0) + by;
};

export function aggregateDays(
  days: DateStr[],
  rows: ActivityRow[],
  habits: HabitDef[] = [],
  completions: HabitCompletionRow[] = [],
): Map<DateStr, DayMetrics> {
  const map = new Map<DateStr, DayMetrics>();
  for (const d of days) map.set(d, emptyDay(d));

  for (const r of rows) {
    const m = map.get(r.localDate);
    if (!m) continue;
    const dur = r.durationMin ?? 0;
    m.activities += 1;
    bump(m.countByType as Record<string, number>, r.type);
    bump(m.minutesByType as Record<string, number>, r.type, dur);
    const productive = PRODUCTIVE_TYPES.includes(r.type) || (r.type === "CUSTOM" && r.categoryProductive === true);
    if (productive) m.productiveMin += dur;
    if (r.categoryId) {
      bump(m.categoryCount, r.categoryId);
      bump(m.categoryMin, r.categoryId, dur);
    }

    switch (r.type) {
      case "MEAL":
        m.meals += 1;
        bump(m.modules, "nutrition");
        if (r.nutrition) {
          m.calories += r.nutrition.calories;
          m.protein += r.nutrition.protein;
          m.carbs += r.nutrition.carbs;
          m.fat += r.nutrition.fat;
        }
        break;
      case "WORKOUT":
        m.workouts += 1;
        m.activeMin += dur;
        bump(m.modules, "fitness");
        break;
      case "PROBLEM": {
        const p = r.problem;
        if (p?.status === "SOLVED") {
          m.dsa += 1;
          if (p.platform === "LEETCODE") m.leetcode += 1;
          if (p.platform === "CODEFORCES") m.codeforces += 1;
        } else {
          m.attempted += 1;
        }
        bump(m.modules, "dsa");
        if (p?.platform === "LEETCODE") bump(m.modules, "leetcode");
        if (p?.platform === "CODEFORCES") bump(m.modules, "codeforces");
        break;
      }
      case "REVISION":
        m.revisions += 1;
        bump(m.modules, "dsa");
        if (r.revisionPlatform === "LEETCODE") bump(m.modules, "leetcode");
        if (r.revisionPlatform === "CODEFORCES") bump(m.modules, "codeforces");
        break;
      case "CONTEST":
        m.contests += 1;
        if (r.contest?.platform === "LEETCODE") bump(m.modules, "leetcode");
        else if (r.contest?.platform === "CODEFORCES") bump(m.modules, "codeforces");
        else bump(m.modules, "dsa");
        break;
      case "LECTURE":
        m.lectures += 1;
        m.studyMin += dur;
        bump(m.modules, "college");
        break;
      case "STUDY":
        m.studyMin += dur;
        bump(m.modules, "college");
        break;
      case "ASSIGNMENT":
        m.assignmentsDone += 1;
        m.studyMin += dur;
        bump(m.modules, "college");
        break;
      case "PROJECT":
        m.projectMin += dur;
        bump(m.modules, "projects");
        break;
      case "JOURNAL":
        // Free-form entries count as entries; the structured reflection sets its own flag.
        if (r.isReflection) m.reflection = true;
        else m.journalEntries += 1;
        bump(m.modules, "journal");
        break;
      case "HABIT":
        m.habitCompletions += 1;
        bump(m.modules, "habits");
        break;
      case "CUSTOM":
        m.customCount += 1;
        bump(m.modules, "custom");
        break;
    }
  }

  // Habits: scheduled-vs-done per day. AUTO habits read the metrics above, so no duplicate records exist.
  if (habits.length) {
    const byHabitDate = new Map<string, number>();
    for (const c of completions) byHabitDate.set(`${c.habitId}|${c.date}`, c.value);
    for (const m of map.values()) {
      for (const h of habits) {
        if (h.archived || m.date < h.createdDate) continue;
        const value = habitValue(h, m, byHabitDate.get(`${h.id}|${m.date}`));
        const done = value >= h.target;
        if (h.tracking === "AUTO" && done) bump(m.modules, "habits");
        if (h.frequency !== "DAILY") continue;
        const scheduled = h.daysOfWeek.length === 0 || h.daysOfWeek.includes(dayOfWeek(m.date));
        if (!scheduled) continue;
        m.habitsScheduled += 1;
        if (done) m.habitsDone += 1;
      }
    }
  }
  return map;
}

export function habitValue(h: HabitDef, m: DayMetrics, manualValue: number | undefined): number {
  if (h.tracking === "MANUAL") return manualValue ?? 0;
  if (!h.autoMetric) return 0;
  return metricFromDay(m, h.autoMetric, h.autoCategoryId) ?? 0;
}

/** Value of a goal metric for a single day. Returns null when the metric is not applicable (e.g. no habits scheduled). */
export function metricFromDay(m: DayMetrics, metric: GoalMetricKey, categoryId?: string | null): number | null {
  switch (metric) {
    case "CALORIES":
      return m.calories;
    case "PROTEIN":
      return m.protein;
    case "WORKOUT":
      return m.workouts;
    case "ACTIVE_MINUTES":
      return m.activeMin;
    case "DSA_PROBLEMS":
      return m.dsa;
    case "LEETCODE_PROBLEMS":
      return m.leetcode;
    case "CODEFORCES_PROBLEMS":
      return m.codeforces;
    case "STUDY_MINUTES":
      return m.studyMin;
    case "LECTURES":
      return m.lectures;
    case "PROJECT_MINUTES":
      return m.projectMin;
    case "JOURNAL":
      return m.journalEntries + (m.reflection ? 1 : 0);
    case "HABITS":
      return m.habitsScheduled ? (m.habitsDone / m.habitsScheduled) * 100 : null;
    case "CATEGORY_MINUTES":
      return categoryId ? (m.categoryMin[categoryId] ?? 0) : 0;
    case "CATEGORY_COUNT":
      return categoryId ? (m.categoryCount[categoryId] ?? 0) : 0;
  }
}

export function sumMetrics(days: DayMetrics[]) {
  const total = emptyDay(days[0]?.date ?? "");
  for (const d of days) {
    for (const k of Object.keys(total) as (keyof DayMetrics)[]) {
      const v = d[k];
      if (typeof v === "number") (total[k] as number) += v;
    }
    if (d.reflection) total.reflection = true;
    for (const [k, v] of Object.entries(d.modules)) bump(total.modules, k, v);
    for (const [k, v] of Object.entries(d.categoryMin)) bump(total.categoryMin, k, v);
    for (const [k, v] of Object.entries(d.categoryCount)) bump(total.categoryCount, k, v);
    for (const [k, v] of Object.entries(d.minutesByType)) bump(total.minutesByType as Record<string, number>, k, v ?? 0);
    for (const [k, v] of Object.entries(d.countByType)) bump(total.countByType as Record<string, number>, k, v ?? 0);
  }
  return total;
}

/** Dates on which a module key had activity. */
export function activeDatesFor(days: Iterable<DayMetrics>, key: string): DateStr[] {
  const out: DateStr[] = [];
  for (const d of days) {
    if (key === "any" ? d.activities > 0 : key === "learning" ? d.dsa + d.revisions + d.contests + d.lectures + d.studyMin + d.attempted > 0 : (d.modules[key] ?? 0) > 0) {
      out.push(d.date);
    }
  }
  return out;
}
