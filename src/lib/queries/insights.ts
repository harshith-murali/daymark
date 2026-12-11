import "server-only";
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth";
import { loadHistory, rangeDays, type History } from "./history";
import { activeDatesFor, metricFromDay } from "@/lib/engine/metrics";
import { computeStreak, computeWeeklyStreak, type StreakResult } from "@/lib/engine/streaks";
import { scoreDay, scoreWeeklyGoals, type DayScore } from "@/lib/engine/score";
import { ACHIEVEMENTS, evaluateAchievements } from "@/lib/engine/achievements";
import { MODULES } from "@/lib/constants";
import { addDays, startOfWeek, zonedToUtc, type DateStr } from "@/lib/time";

export type StreakRow = StreakResult & { key: string; label: string; color: string; icon: string; scheduleNote?: string; unit: "days" | "weeks" };

const BASE_STREAKS: { key: string; label: string; color: string; icon: string }[] = [
  { key: "any", label: "Any activity", color: "#e4e4e7", icon: "flame" },
  { key: "journal", label: "Journaling", ...pick("journal") },
  { key: "dsa", label: "DSA", ...pick("dsa") },
  { key: "leetcode", label: "LeetCode", ...pick("leetcode") },
  { key: "codeforces", label: "Codeforces", ...pick("codeforces") },
  { key: "fitness", label: "Fitness", ...pick("fitness") },
  { key: "college", label: "College study", ...pick("college") },
  { key: "projects", label: "Projects", ...pick("projects") },
  { key: "learning", label: "Learning", color: "#c084fc", icon: "graduation-cap" },
];
function pick(k: keyof typeof MODULES) {
  return { color: MODULES[k].color, icon: MODULES[k].icon };
}

export async function getStreaks(user: CurrentUser, h?: History): Promise<{ core: StreakRow[]; habits: StreakRow[]; custom: StreakRow[] }> {
  const hist = h ?? (await loadHistory(user));
  const days = [...hist.days.values()];
  const today = hist.today;

  // Workout streak respects scheduled training days from the workout goal (rest days don't break it).
  const workoutGoal = hist.goals.find((g) => g.enabled && g.metric === "WORKOUT" && g.period === "DAILY");
  const core: StreakRow[] = BASE_STREAKS.map((s) => {
    const scheduled = s.key === "fitness" ? workoutGoal?.daysOfWeek : undefined;
    const r = computeStreak(activeDatesFor(days, s.key), { today, scheduledDays: scheduled, since: hist.since });
    return {
      ...s,
      ...r,
      unit: "days" as const,
      scheduleNote: scheduled?.length ? `Training days: ${scheduled.map((d) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d]).join(", ")}` : undefined,
    };
  });

  const habitRows: StreakRow[] = [];
  const habits = await db.habit.findMany({ where: { userId: user.id, archived: false }, orderBy: { sortOrder: "asc" } });
  const completionMap = new Map(hist.completions.map((c) => [`${c.habitId}|${c.date}`, c.value]));
  for (const def of hist.habitDefs.filter((x) => !x.archived)) {
    const habit = habits.find((x) => x.id === def.id);
    if (!habit) continue;
    const doneDates: DateStr[] = [];
    for (const m of days) {
      if (m.date < def.createdDate) continue;
      let value = 0;
      if (def.tracking === "MANUAL") value = completionMap.get(`${def.id}|${m.date}`) ?? 0;
      else value = def.autoMetric ? (metricFromDay(m, def.autoMetric, def.autoCategoryId) ?? 0) : 0;
      if (value >= def.target) doneDates.push(m.date);
    }
    if (def.frequency === "WEEKLY") {
      const w = computeWeeklyStreak(doneDates, def.weeklyTarget ?? 1, { today, weekStartsOn: user.settings.weekStartsOn, since: def.createdDate });
      const base = computeStreak(doneDates, { today, since: def.createdDate });
      habitRows.push({ key: `habit:${def.id}`, label: def.name, color: habit.color, icon: habit.icon, ...base, current: w.current, longest: w.longest, unit: "weeks", scheduleNote: `${def.weeklyTarget ?? 1}× per week` });
    } else {
      const r = computeStreak(doneDates, { today, scheduledDays: def.daysOfWeek, since: def.createdDate });
      habitRows.push({ key: `habit:${def.id}`, label: def.name, color: habit.color, icon: habit.icon, ...r, unit: "days" });
    }
  }

  const cats = await db.category.findMany({ where: { userId: user.id, archived: false } });
  const custom: StreakRow[] = cats.map((c) => {
    const dates = days.filter((d) => (d.categoryCount[c.id] ?? 0) > 0).map((d) => d.date);
    return { key: `category:${c.id}`, label: c.name, color: c.color, icon: c.icon, ...computeStreak(dates, { today, since: hist.since }), unit: "days" as const };
  });

  return { core, habits: habitRows, custom };
}

/** Persists the latest streak snapshot (used for quick reads and exports). */
export async function persistStreaks(userId: string, rows: StreakRow[]) {
  await db.$transaction(
    rows.map((r) =>
      db.streakRecord.upsert({
        where: { userId_key: { userId, key: r.key } },
        create: { userId, key: r.key, current: r.current, longest: r.longest, totalActiveDays: r.totalActiveDays, lastActiveDate: r.lastActiveDate },
        update: { current: r.current, longest: r.longest, totalActiveDays: r.totalActiveDays, lastActiveDate: r.lastActiveDate },
      }),
    ),
  );
}

/** Evaluates achievements from actual records; unlocks new ones and revokes any whose records were deleted. */
export async function syncAchievements(user: CurrentUser, h?: History) {
  const hist = h ?? (await loadHistory(user));
  const rows = hist.rows.filter((r) => r.localDate <= hist.today);
  const days = [...hist.days.values()];
  const contests = await db.contest.findMany({
    where: { userId: user.id, newRating: { not: null } },
    select: { platform: true, newRating: true, activity: { select: { localDate: true } } },
  });
  const ctx = {
    today: hist.today,
    solvedDates: rows.filter((r) => r.type === "PROBLEM" && r.problem?.status === "SOLVED").map((r) => r.localDate),
    hardSolvedDates: rows.filter((r) => r.type === "PROBLEM" && r.problem?.status === "SOLVED" && r.problem.difficulty === "HARD").map((r) => r.localDate),
    workoutDates: rows.filter((r) => r.type === "WORKOUT").map((r) => r.localDate),
    journalDates: rows.filter((r) => r.type === "JOURNAL").map((r) => r.localDate),
    contestDates: rows.filter((r) => r.type === "CONTEST").map((r) => r.localDate),
    activeDays: activeDatesFor(days, "any"),
    learningDays: activeDatesFor(days, "learning"),
    cfRatings: contests.filter((c) => c.platform === "CODEFORCES").map((c) => [c.activity.localDate, c.newRating!] as [DateStr, number]),
    lcRatings: contests.filter((c) => c.platform === "LEETCODE").map((c) => [c.activity.localDate, c.newRating!] as [DateStr, number]),
  };
  const earned = evaluateAchievements(ctx);
  const existing = await db.achievement.findMany({ where: { userId: user.id } });
  const earnedKeys = new Set(earned.map((e) => e.key));
  const toCreate = earned.filter((e) => !existing.some((x) => x.key === e.key));
  const toUpdate = earned.filter((e) => existing.some((x) => x.key === e.key && x.unlockedOn !== e.unlockedOn));
  const toRevoke = existing.filter((x) => !earnedKeys.has(x.key));
  if (toCreate.length || toRevoke.length || toUpdate.length) {
    await db.$transaction([
      ...(toCreate.length
        ? [db.achievement.createMany({ data: toCreate.map((e) => ({ userId: user.id, key: e.key, unlockedOn: e.unlockedOn, unlockedAt: zonedToUtc(e.unlockedOn, "12:00", user.timezone) })), skipDuplicates: true })]
        : []),
      ...toUpdate.map((e) => db.achievement.update({ where: { userId_key: { userId: user.id, key: e.key } }, data: { unlockedOn: e.unlockedOn, unlockedAt: zonedToUtc(e.unlockedOn, "12:00", user.timezone) } })),
      ...(toRevoke.length ? [db.achievement.deleteMany({ where: { userId: user.id, key: { in: toRevoke.map((x) => x.key) } } })] : []),
    ]);
  }
  const progress = Object.fromEntries(ACHIEVEMENTS.filter((a) => a.progress).map((a) => [a.key, a.progress!(ctx)]));
  return { earned, newlyUnlocked: toCreate, progress };
}

export function scorecardFor(h: History, date: DateStr): DayScore {
  const m = h.days.get(date);
  if (!m || date < h.since) return { date, score: null, results: [], scheduledWeight: 0 };
  return scoreDay(date, h.goals, m, h.today);
}

export function scoreHistory(h: History, from: DateStr, to: DateStr) {
  return rangeDays(h, from, to).map((m) => (m.date < h.since ? { date: m.date, score: null, results: [], scheduledWeight: 0 } : scoreDay(m.date, h.goals, m, h.today)));
}

export function weeklyGoalsFor(h: History, date: DateStr, weekStartsOn: number) {
  const ws = startOfWeek(date, weekStartsOn);
  const we = addDays(ws, 6);
  return scoreWeeklyGoals(h.goals, rangeDays(h, ws, we < h.today ? we : h.today), ws, we < h.today);
}
