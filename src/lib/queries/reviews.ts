import "server-only";
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth";
import { loadHistory, rangeDays, type History } from "./history";
import { scoreHistory } from "./insights";
import { sumMetrics } from "@/lib/engine/metrics";
import { MODULES, PLATFORM_LABEL } from "@/lib/constants";
import { addDays, startOfWeek, type DateStr } from "@/lib/time";

const r1 = (n: number) => Math.round(n * 10) / 10;

export type WeekStats = Awaited<ReturnType<typeof computeWeekStats>>;

function core(h: History, from: DateStr, to: DateStr) {
  const days = rangeDays(h, from, to);
  const t = sumMetrics(days);
  const scores = scoreHistory(h, from, to).filter((s) => s.score !== null);
  const loggedMeals = days.filter((d) => d.meals > 0);
  const proteinGoal = h.goals.find((g) => g.metric === "PROTEIN" && g.enabled);
  const calGoal = h.goals.find((g) => g.metric === "CALORIES" && g.enabled);
  const moduleDays: Record<string, number> = {};
  for (const d of days) for (const [k, v] of Object.entries(d.modules)) if (v > 0) moduleDays[k] = (moduleDays[k] ?? 0) + 1;
  return {
    days: days.length,
    activities: t.activities,
    productiveHours: r1(t.productiveMin / 60),
    activeDays: days.filter((d) => d.activities > 0).length,
    avgScore: scores.length ? Math.round(scores.reduce((s, x) => s + (x.score ?? 0), 0) / scores.length) : null,
    dsa: t.dsa,
    leetcode: t.leetcode,
    codeforces: t.codeforces,
    revisions: t.revisions,
    contests: t.contests,
    studyHours: r1(t.studyMin / 60),
    lectures: t.lectures,
    assignmentsDone: t.assignmentsDone,
    workouts: t.workouts,
    activeMinutes: t.activeMin,
    projectHours: r1(t.projectMin / 60),
    journalEntries: t.journalEntries,
    habitsDone: t.habitsDone,
    habitsScheduled: t.habitsScheduled,
    mealDays: loggedMeals.length,
    avgCalories: loggedMeals.length ? Math.round(loggedMeals.reduce((s, d) => s + d.calories, 0) / loggedMeals.length) : null,
    avgProtein: loggedMeals.length ? Math.round(loggedMeals.reduce((s, d) => s + d.protein, 0) / loggedMeals.length) : null,
    proteinGoalDays: proteinGoal ? loggedMeals.filter((d) => d.protein >= proteinGoal.target).length : null,
    calorieGoalDays: calGoal ? loggedMeals.filter((d) => Math.abs(d.calories - calGoal.target) <= calGoal.target * 0.1).length : null,
    moduleDays,
  };
}

export async function computeWeekStats(user: CurrentUser, h: History, weekStart: DateStr) {
  const weekEnd = addDays(weekStart, 6);
  const to = weekEnd < h.today ? weekEnd : h.today;
  const cur = core(h, weekStart, to);
  const prev = core(h, addDays(weekStart, -7), addDays(weekStart, -1));

  const [problems, workouts, projectActs, reflections, achievements, contests, readingCats] = await Promise.all([
    db.problem.findMany({ where: { userId: user.id, status: "SOLVED", activity: { localDate: { gte: weekStart, lte: to } } }, select: { name: true, platform: true, topics: true, difficulty: true, rating: true } }),
    db.workout.findMany({ where: { userId: user.id, activity: { localDate: { gte: weekStart, lte: to } } }, select: { kind: true, distanceKm: true, activity: { select: { durationMin: true } } } }),
    db.activity.findMany({ where: { userId: user.id, type: "PROJECT", localDate: { gte: weekStart, lte: to } }, select: { durationMin: true, project: { select: { name: true } } } }),
    db.dailyJournal.findMany({ where: { userId: user.id, date: { gte: weekStart, lte: to } }, select: { date: true, biggestWin: true, couldImprove: true, highlight: true } }),
    db.achievement.findMany({ where: { userId: user.id, unlockedOn: { gte: weekStart, lte: to } } }),
    db.contest.findMany({ where: { userId: user.id, activity: { localDate: { gte: weekStart, lte: to } } }, select: { name: true, platform: true, rank: true, oldRating: true, newRating: true } }),
    db.category.findMany({ where: { userId: user.id, slug: "reading" }, select: { id: true } }),
  ]);

  const topicCounts: Record<string, number> = {};
  for (const p of problems) for (const t of Array.isArray(p.topics) ? (p.topics as string[]) : []) topicCounts[t] = (topicCounts[t] ?? 0) + 1;
  const projectsHours: Record<string, number> = {};
  for (const a of projectActs) projectsHours[a.project?.name ?? "Unassigned"] = r1((projectsHours[a.project?.name ?? "Unassigned"] ?? 0) + (a.durationMin ?? 0) / 60);
  const cardio = workouts.filter((w) => w.kind !== "STRENGTH");
  const readingId = readingCats[0]?.id;
  const readingSessions = readingId ? rangeDays(h, weekStart, to).reduce((s, d) => s + (d.categoryCount[readingId] ?? 0), 0) : 0;

  // Comparison of key metrics (current vs previous week)
  const keys: [keyof typeof cur, string][] = [
    ["activities", "Activities logged"],
    ["productiveHours", "Productive hours"],
    ["activeDays", "Active days"],
    ["dsa", "DSA problems"],
    ["workouts", "Workouts"],
    ["studyHours", "Study hours"],
    ["projectHours", "Project hours"],
    ["journalEntries", "Journal entries"],
    ["habitsDone", "Habit check-ins"],
  ];
  const changes = keys.map(([k, label]) => ({ key: k, label, current: cur[k] as number, previous: prev[k] as number, delta: r1((cur[k] as number) - (prev[k] as number)) }));
  const improvements = changes.filter((c) => c.delta > 0).sort((a, b) => b.delta / Math.max(1, b.previous) - a.delta / Math.max(1, a.previous));
  const declines = changes.filter((c) => c.delta < 0).sort((a, b) => a.delta / Math.max(1, a.previous) - b.delta / Math.max(1, b.previous));

  // Most consistent / neglected modules, judged by active days this week.
  const tracked = ["dsa", "fitness", "college", "projects", "journal", "nutrition", "habits"].filter((k) => (prev.moduleDays[k] ?? 0) + (cur.moduleDays[k] ?? 0) > 0 || goalModules(h).has(k));
  const byDays = tracked.map((k) => ({ key: k, label: MODULES[k as keyof typeof MODULES].label, days: cur.moduleDays[k] ?? 0 })).sort((a, b) => b.days - a.days);
  const mostConsistent = byDays[0] && byDays[0].days > 0 ? byDays[0] : null;
  const mostNeglected = byDays.length ? byDays[byDays.length - 1] : null;

  const hardest = [...problems].sort((a, b) => (b.rating ?? (b.difficulty === "HARD" ? 2000 : b.difficulty === "MEDIUM" ? 1500 : 1000)) - (a.rating ?? (a.difficulty === "HARD" ? 2000 : a.difficulty === "MEDIUM" ? 1500 : 1000)))[0];
  const bestContest = [...contests].filter((c) => c.newRating != null && c.oldRating != null).sort((a, b) => b.newRating! - b.oldRating! - (a.newRating! - a.oldRating!))[0];
  const highlights: string[] = [];
  for (const a of achievements) highlights.push(`Unlocked achievement "${a.key}" on ${a.unlockedOn}`);
  if (bestContest && bestContest.newRating! > bestContest.oldRating!) highlights.push(`${PLATFORM_LABEL[bestContest.platform]} rating +${bestContest.newRating! - bestContest.oldRating!} in ${bestContest.name}`);
  if (hardest) highlights.push(`Hardest problem solved: ${hardest.name}${hardest.rating ? ` (${hardest.rating})` : hardest.difficulty ? ` (${hardest.difficulty.toLowerCase()})` : ""}`);
  if (improvements[0]) highlights.push(`${improvements[0].label} up from ${improvements[0].previous} to ${improvements[0].current}`);

  const priorities: string[] = [];
  if (mostNeglected && mostNeglected.days <= 1) priorities.push(`Get ${mostNeglected.label.toLowerCase()} back on track (${mostNeglected.days} active day${mostNeglected.days === 1 ? "" : "s"} this week).`);
  for (const d of declines.slice(0, 2)) priorities.push(`Recover ${d.label.toLowerCase()} (${d.current} vs ${d.previous} last week).`);
  const neglectedTopics = Object.keys(topicCounts).length < 3 && cur.dsa > 0 ? "Broaden DSA practice beyond " + Object.keys(topicCounts).join(", ") : null;
  if (neglectedTopics) priorities.push(neglectedTopics + ".");
  if (cur.avgProtein != null && cur.mealDays && cur.proteinGoalDays != null && cur.proteinGoalDays < cur.mealDays / 2) priorities.push(`Hit your protein target more often (${cur.proteinGoalDays}/${cur.mealDays} logged days).`);
  if (!priorities.length) priorities.push("Keep the current rhythm — every tracked area held steady or improved.");

  return {
    weekStart,
    weekEnd,
    complete: weekEnd < h.today,
    current: cur,
    previous: prev,
    topics: topicCounts,
    cardioSessions: cardio.length,
    cardioMinutes: cardio.reduce((s, w) => s + (w.activity.durationMin ?? 0), 0),
    distanceKm: r1(workouts.reduce((s, w) => s + (w.distanceKm ?? 0), 0)),
    projectsHours,
    readingSessions,
    changes,
    improvements: improvements.slice(0, 4),
    declines: declines.slice(0, 4),
    mostConsistent,
    mostNeglected: mostNeglected && mostNeglected !== mostConsistent ? mostNeglected : null,
    highlights,
    userWins: reflections.filter((r) => r.biggestWin).map((r) => ({ date: r.date, text: r.biggestWin! })),
    userChallenges: reflections.filter((r) => r.couldImprove).map((r) => ({ date: r.date, text: r.couldImprove! })),
    priorities: priorities.slice(0, 4),
  };
}

function goalModules(h: History) {
  const s = new Set<string>();
  for (const g of h.goals.filter((x) => x.enabled)) {
    if (["CALORIES", "PROTEIN"].includes(g.metric)) s.add("nutrition");
    if (["WORKOUT", "ACTIVE_MINUTES"].includes(g.metric)) s.add("fitness");
    if (["DSA_PROBLEMS", "LEETCODE_PROBLEMS", "CODEFORCES_PROBLEMS"].includes(g.metric)) s.add("dsa");
    if (["STUDY_MINUTES", "LECTURES"].includes(g.metric)) s.add("college");
    if (g.metric === "PROJECT_MINUTES") s.add("projects");
    if (g.metric === "JOURNAL") s.add("journal");
    if (g.metric === "HABITS" && h.habitDefs.some((x) => !x.archived)) s.add("habits");
  }
  return s;
}

/** Creates/refreshes stored reviews for every completed week since the first record. */
export async function ensureWeeklyReviews(user: CurrentUser) {
  const h = await loadHistory(user);
  const firstRow = h.rows.find((r) => r.localDate <= h.today);
  if (!firstRow) return;
  const wso = user.settings.weekStartsOn;
  const lastComplete = addDays(startOfWeek(h.today, wso), -7);
  const existing = new Set((await db.weeklyReview.findMany({ where: { userId: user.id }, select: { weekStart: true } })).map((r) => r.weekStart));
  let created = 0;
  for (let w = startOfWeek(firstRow.localDate, wso); w <= lastComplete && created < 60; w = addDays(w, 7)) {
    if (existing.has(w)) continue;
    const stats = await computeWeekStats(user, h, w);
    await db.weeklyReview.upsert({
      where: { userId_weekStart: { userId: user.id, weekStart: w } },
      create: { userId: user.id, weekStart: w, weekEnd: addDays(w, 6), stats },
      update: {},
    });
    created++;
  }
}

/** Loads a week's review, recomputing statistics from current records so the numbers are always accurate. */
export async function getWeeklyReview(user: CurrentUser, weekStart: DateStr) {
  const h = await loadHistory(user);
  const stats = await computeWeekStats(user, h, weekStart);
  let stored = await db.weeklyReview.findUnique({ where: { userId_weekStart: { userId: user.id, weekStart } } });
  if (stats.complete) {
    stored = await db.weeklyReview.upsert({
      where: { userId_weekStart: { userId: user.id, weekStart } },
      create: { userId: user.id, weekStart, weekEnd: stats.weekEnd, stats },
      update: { stats },
    });
  }
  return { stats, stored };
}
