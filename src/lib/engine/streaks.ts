import { addDays, dayOfWeek, diffDays, eachDay, startOfWeek, type DateStr } from "@/lib/time";

export type StreakOptions = {
  today: DateStr;
  /** Days of week (0=Sun..6=Sat) on which activity is expected. Empty/undefined = every day. */
  scheduledDays?: number[];
  /** Ignore activity before this date (e.g. habit creation). */
  since?: DateStr;
};

export type StreakResult = {
  current: number;
  longest: number;
  totalActiveDays: number;
  lastActiveDate: DateStr | null;
  /** Share of expected days in the last 7 days that were active (0..1). null when nothing was expected. */
  weeklyConsistency: number | null;
  /** Same for the last 30 days. */
  monthlyConsistency: number | null;
};

const isScheduled = (d: DateStr, days?: number[]) => !days || days.length === 0 || days.includes(dayOfWeek(d));

/**
 * Streak rules:
 * - Future dates are ignored.
 * - An active day extends the streak (even on an unscheduled day).
 * - A scheduled day without activity breaks the streak — except today, which is still in progress.
 * - Unscheduled days without activity (rest days) are neutral: they neither break nor extend the streak.
 */
export function computeStreak(activeInput: Iterable<DateStr>, opts: StreakOptions): StreakResult {
  const { today, scheduledDays, since } = opts;
  const active = new Set<DateStr>();
  for (const d of activeInput) if (d <= today && (!since || d >= since)) active.add(d);
  const sorted = [...active].sort();
  const empty = {
    current: 0,
    longest: 0,
    totalActiveDays: 0,
    lastActiveDate: null,
    weeklyConsistency: consistency(active, today, 7, scheduledDays, since),
    monthlyConsistency: consistency(active, today, 30, scheduledDays, since),
  };
  if (sorted.length === 0) return empty;

  let run = 0;
  let longest = 0;
  for (const d of eachDay(sorted[0], today)) {
    if (active.has(d)) {
      run += 1;
      if (run > longest) longest = run;
    } else if (isScheduled(d, scheduledDays) && d !== today) {
      run = 0;
    }
  }
  return {
    current: run,
    longest,
    totalActiveDays: sorted.length,
    lastActiveDate: sorted[sorted.length - 1],
    weeklyConsistency: empty.weeklyConsistency,
    monthlyConsistency: empty.monthlyConsistency,
  };
}

function consistency(active: Set<DateStr>, today: DateStr, windowDays: number, scheduledDays?: number[], since?: DateStr) {
  let expected = 0;
  let hit = 0;
  for (let i = 0; i < windowDays; i++) {
    const d = addDays(today, -i);
    if (since && d < since) break;
    const sched = isScheduled(d, scheduledDays);
    const isActive = active.has(d);
    // Today only counts once it has activity — the day isn't over yet.
    if (d === today && !isActive) continue;
    if (sched) {
      expected += 1;
      if (isActive) hit += 1;
    }
  }
  return expected === 0 ? null : hit / expected;
}

/** Returns the first date on which a run of `n` consecutive (schedule-aware) active days was reached. */
export function firstDateRunReached(activeInput: Iterable<DateStr>, n: number, opts: StreakOptions): DateStr | null {
  const active = new Set([...activeInput].filter((d) => d <= opts.today));
  const sorted = [...active].sort();
  if (!sorted.length) return null;
  let run = 0;
  for (const d of eachDay(sorted[0], opts.today)) {
    if (active.has(d)) {
      run += 1;
      if (run >= n) return d;
    } else if (isScheduled(d, opts.scheduledDays) && d !== opts.today) {
      run = 0;
    }
  }
  return null;
}

export type WeeklyStreakResult = { current: number; longest: number; weeksMet: number };

/** Streak in weeks for "N times per week" habits. The current week is neutral until it is met. */
export function computeWeeklyStreak(
  activeInput: Iterable<DateStr>,
  target: number,
  opts: { today: DateStr; weekStartsOn?: number; since?: DateStr },
): WeeklyStreakResult {
  const wso = opts.weekStartsOn ?? 1;
  const counts = new Map<DateStr, number>();
  for (const d of activeInput) {
    if (d > opts.today || (opts.since && d < opts.since)) continue;
    const w = startOfWeek(d, wso);
    counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  const weeks = [...counts.keys()].sort();
  if (!weeks.length) return { current: 0, longest: 0, weeksMet: 0 };
  const currentWeek = startOfWeek(opts.today, wso);
  let run = 0;
  let longest = 0;
  let weeksMet = 0;
  for (let w = weeks[0]; w <= currentWeek; w = addDays(w, 7)) {
    const met = (counts.get(w) ?? 0) >= target;
    if (met) {
      run += 1;
      weeksMet += 1;
      longest = Math.max(longest, run);
    } else if (w !== currentWeek) {
      run = 0;
    }
  }
  return { current: run, longest, weeksMet };
}

/** Number of days between two dates inclusive. */
export function spanDays(from: DateStr, to: DateStr) {
  return diffDays(to, from) + 1;
}
