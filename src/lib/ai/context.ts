import "server-only";
// Validated, read-only query functions that build the structured context passed to the
// local model. The model never gets database access — only these computed summaries.
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth";
import { loadHistory, rangeDays, type History } from "@/lib/queries/history";
import { getStreaks, scoreHistory } from "@/lib/queries/insights";
import { sumMetrics, activeDatesFor } from "@/lib/engine/metrics";
import { DSA_TOPICS, GOAL_METRIC_META, PLATFORM_LABEL, WORKOUT_LABEL } from "@/lib/constants";
import { addDays, formatDay } from "@/lib/time";
import { detectTopics, parseRange, type Range } from "./parse";

export { detectTopics, parseRange, type Range };


const r1 = (n: number) => Math.round(n * 10) / 10;
const hours = (min: number) => r1(min / 60);

function summary(h: History, r: Range) {
  const days = rangeDays(h, r.from, r.to);
  const tot = sumMetrics(days);
  const scores = scoreHistory(h, r.from, r.to).filter((s) => s.score !== null);
  const active = days.filter((d) => d.activities > 0).length;
  const best = [...days].sort((a, b) => b.productiveMin - a.productiveMin)[0];
  return {
    period: `${r.label} (${r.from} to ${r.to}, ${days.length} days)`,
    activeDays: active,
    totalActivitiesLogged: tot.activities,
    productiveHours: hours(tot.productiveMin),
    avgDailyScorePercent: scores.length ? Math.round(scores.reduce((s, x) => s + (x.score ?? 0), 0) / scores.length) : null,
    mostProductiveDay: best && best.productiveMin > 0 ? { date: best.date, hours: hours(best.productiveMin) } : null,
    activitiesByType: Object.fromEntries(Object.entries(tot.countByType).filter(([, v]) => v)),
    hoursByType: Object.fromEntries(Object.entries(tot.minutesByType).filter(([, v]) => v).map(([k, v]) => [k, hours(v ?? 0)])),
  };
}

function nutrition(h: History, r: Range) {
  const days = rangeDays(h, r.from, r.to);
  const logged = days.filter((d) => d.meals > 0);
  const cal = h.goals.find((g) => g.metric === "CALORIES" && g.enabled);
  const pro = h.goals.find((g) => g.metric === "PROTEIN" && g.enabled);
  return {
    daysWithMealsLogged: logged.length,
    avgCaloriesOnLoggedDays: logged.length ? Math.round(logged.reduce((s, d) => s + d.calories, 0) / logged.length) : null,
    avgProteinGramsOnLoggedDays: logged.length ? Math.round(logged.reduce((s, d) => s + d.protein, 0) / logged.length) : null,
    calorieTarget: cal?.target ?? null,
    proteinTargetGrams: pro?.target ?? null,
    daysProteinTargetMet: pro ? logged.filter((d) => d.protein >= pro.target).length : null,
  };
}

async function fitness(user: CurrentUser, h: History, r: Range) {
  const days = rangeDays(h, r.from, r.to);
  const workouts = await db.workout.findMany({
    where: { userId: user.id, activity: { localDate: { gte: r.from, lte: r.to } } },
    include: { activity: { select: { title: true, localDate: true, durationMin: true } }, sets: { include: { exercise: true } } },
    orderBy: { activity: { occurredAt: "asc" } },
  });
  const byKind: Record<string, number> = {};
  for (const w of workouts) byKind[WORKOUT_LABEL[w.kind]] = (byKind[WORKOUT_LABEL[w.kind]] ?? 0) + 1;
  const goal = h.goals.find((g) => g.metric === "WORKOUT" && g.enabled && g.period === "DAILY");
  const scheduledDays = goal ? days.filter((d) => goal.daysOfWeek.length === 0 || goal.daysOfWeek.includes(new Date(d.date + "T00:00:00Z").getUTCDay())) : [];
  const volume = workouts.reduce((s, w) => s + w.sets.reduce((a, x) => a + (x.reps ?? 0) * (x.weightKg ?? 0), 0), 0);
  return {
    workouts: workouts.length,
    totalWorkoutMinutes: workouts.reduce((s, w) => s + (w.activity.durationMin ?? 0), 0),
    workoutsByKind: byKind,
    workoutDays: days.filter((d) => d.workouts > 0).length,
    scheduledTrainingDays: goal ? scheduledDays.filter((d) => d.date < h.today || d.workouts > 0).length : null,
    scheduledTrainingDaysCompleted: goal ? scheduledDays.filter((d) => d.workouts > 0).length : null,
    strengthVolumeKg: Math.round(volume),
    distanceKm: r1(workouts.reduce((s, w) => s + (w.distanceKm ?? 0), 0)),
    sessions: workouts.slice(-8).map((w) => `${w.activity.localDate}: ${w.activity.title}${w.activity.durationMin ? ` (${w.activity.durationMin} min)` : ""}`),
  };
}

async function dsa(user: CurrentUser, h: History, r: Range) {
  const [inRange, all, contests, profiles] = await Promise.all([
    db.problem.findMany({ where: { userId: user.id, activity: { localDate: { gte: r.from, lte: r.to } } }, include: { activity: { select: { localDate: true } } } }),
    db.problem.findMany({ where: { userId: user.id }, select: { topics: true, status: true, revisionStatus: true, nextRevisionDate: true, activity: { select: { localDate: true } } } }),
    db.contest.findMany({ where: { userId: user.id }, include: { activity: { select: { localDate: true } } }, orderBy: { activity: { occurredAt: "asc" } } }),
    db.platformProfile.findMany({ where: { userId: user.id } }),
  ]);
  const solved = inRange.filter((p) => p.status === "SOLVED");
  const count = (arr: string[]) => arr.reduce<Record<string, number>>((m, k) => ((m[k] = (m[k] ?? 0) + 1), m), {});
  const topicsInRange = count(solved.flatMap((p) => (Array.isArray(p.topics) ? (p.topics as string[]) : [])));
  const lastByTopic = new Map<string, string>();
  const totalByTopic: Record<string, number> = {};
  for (const p of all) {
    if (p.status !== "SOLVED") continue;
    for (const t of Array.isArray(p.topics) ? (p.topics as string[]) : []) {
      totalByTopic[t] = (totalByTopic[t] ?? 0) + 1;
      if ((lastByTopic.get(t) ?? "") < p.activity.localDate) lastByTopic.set(t, p.activity.localDate);
    }
  }
  const neglected = DSA_TOPICS.slice(0, 18)
    .map((t) => ({ topic: t, totalSolved: totalByTopic[t] ?? 0, lastPracticed: lastByTopic.get(t) ?? "never" }))
    .sort((a, b) => a.totalSolved - b.totalSolved || a.lastPracticed.localeCompare(b.lastPracticed))
    .slice(0, 6);
  const rated = (platform: string) => contests.filter((c) => c.platform === platform && c.newRating != null);
  const ratingInfo = (platform: string) => {
    const rs = rated(platform);
    if (!rs.length) return null;
    const inR = rs.filter((c) => c.activity.localDate >= r.from && c.activity.localDate <= r.to);
    return {
      currentRating: rs[rs.length - 1].newRating,
      maxRating: Math.max(...rs.map((c) => c.newRating!)),
      contestsInPeriod: inR.map((c) => ({ date: c.activity.localDate, name: c.name, rank: c.rank, change: c.newRating != null && c.oldRating != null ? c.newRating - c.oldRating : null })),
      ratingChangeInPeriod: inR.length ? inR.reduce((s, c) => s + ((c.newRating ?? 0) - (c.oldRating ?? c.newRating ?? 0)), 0) : 0,
    };
  };
  return {
    problemsSolved: solved.length,
    attemptedNotSolved: inRange.filter((p) => p.status !== "SOLVED").length,
    solvedByPlatform: count(solved.map((p) => PLATFORM_LABEL[p.platform])),
    solvedByDifficulty: count(solved.filter((p) => p.difficulty).map((p) => p.difficulty!)),
    topicsPracticedInPeriod: topicsInRange,
    allTimeSolved: all.filter((p) => p.status === "SOLVED").length,
    leastPracticedTopicsAllTime: neglected,
    revisionsDueByToday: all.filter((p) => p.revisionStatus === "SCHEDULED" && p.nextRevisionDate && p.nextRevisionDate <= h.today).length,
    revisionsDoneInPeriod: rangeDays(h, r.from, r.to).reduce((s, d) => s + d.revisions, 0),
    codeforces: ratingInfo("CODEFORCES"),
    leetcode: ratingInfo("LEETCODE"),
    baselinesBeforeDaymark: profiles.filter((p) => p.baselineSolved || p.baselineEasy || p.baselineMedium || p.baselineHard).map((p) => ({ platform: PLATFORM_LABEL[p.platform], solvedBeforeTracking: p.baselineSolved || p.baselineEasy + p.baselineMedium + p.baselineHard })),
  };
}

async function college(user: CurrentUser, h: History, r: Range) {
  const days = rangeDays(h, r.from, r.to);
  const sem = await db.semester.findFirst({ where: { userId: user.id, isCurrent: true }, include: { subjects: { include: { attendance: true, assignments: true } } } });
  const deadlineEnd = addDays(h.today, 14);
  return {
    studyHours: hours(days.reduce((s, d) => s + d.studyMin, 0)),
    classesAttended: days.reduce((s, d) => s + d.lectures, 0),
    assignmentsCompleted: days.reduce((s, d) => s + d.assignmentsDone, 0),
    currentSemester: sem
      ? {
          name: sem.name,
          attendanceTarget: sem.attendanceTarget,
          subjects: sem.subjects.map((s) => {
            const held = s.attendance.filter((a) => a.status !== "CANCELLED");
            const present = held.filter((a) => a.status === "PRESENT").length;
            return { subject: s.name, attendancePercent: held.length ? Math.round((present / held.length) * 100) : null, classesRecorded: held.length };
          }),
          upcomingDeadlines: sem.subjects
            .flatMap((s) => s.assignments.filter((a) => a.dueDate && a.dueDate >= h.today && a.dueDate <= deadlineEnd && !["SUBMITTED", "GRADED"].includes(a.status)).map((a) => ({ due: a.dueDate, task: a.title, subject: s.name, kind: a.kind })))
            .sort((a, b) => (a.due ?? "").localeCompare(b.due ?? "")),
          overdue: sem.subjects.flatMap((s) => s.assignments.filter((a) => a.dueDate && a.dueDate < h.today && !["SUBMITTED", "GRADED"].includes(a.status)).map((a) => ({ due: a.dueDate, task: a.title, subject: s.name }))),
        }
      : null,
  };
}

async function projects(user: CurrentUser, r: Range) {
  const acts = await db.activity.findMany({
    where: { userId: user.id, type: "PROJECT", localDate: { gte: r.from, lte: r.to } },
    select: { durationMin: true, title: true, localDate: true, project: { select: { name: true } } },
  });
  const by: Record<string, number> = {};
  for (const a of acts) by[a.project?.name ?? "Unassigned"] = (by[a.project?.name ?? "Unassigned"] ?? 0) + (a.durationMin ?? 0);
  return {
    totalProjectHours: hours(acts.reduce((s, a) => s + (a.durationMin ?? 0), 0)),
    hoursByProject: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, hours(v)])),
    sessions: acts.slice(-8).map((a) => `${a.localDate}: ${a.title}${a.durationMin ? ` (${a.durationMin} min)` : ""}`),
  };
}

function habits(h: History, r: Range) {
  const days = rangeDays(h, r.from, r.to);
  const map = new Map(h.completions.map((c) => [`${c.habitId}|${c.date}`, c.value]));
  return h.habitDefs
    .filter((x) => !x.archived)
    .map((def) => {
      let scheduled = 0;
      let done = 0;
      for (const d of days) {
        if (d.date < def.createdDate) continue;
        const isSched = def.frequency === "WEEKLY" || def.daysOfWeek.length === 0 || def.daysOfWeek.includes(new Date(d.date + "T00:00:00Z").getUTCDay());
        const val = def.tracking === "MANUAL" ? (map.get(`${def.id}|${d.date}`) ?? 0) : 0;
        const ok = def.tracking === "MANUAL" ? val >= def.target : false;
        if (def.frequency === "DAILY" && isSched && (d.date < h.today || ok)) scheduled++;
        if (ok) done++;
      }
      if (def.tracking === "AUTO") return { habit: def.name, tracking: "automatic from logged records" };
      return def.frequency === "WEEKLY"
        ? { habit: def.name, timesCompleted: done, targetPerWeek: def.weeklyTarget }
        : { habit: def.name, completedDays: done, scheduledDays: scheduled, completionRate: scheduled ? Math.round((done / scheduled) * 100) + "%" : null };
    });
}

async function journal(user: CurrentUser, r: Range, includeText: boolean) {
  const [entries, reflections] = await Promise.all([
    db.journalEntry.findMany({ where: { userId: user.id, journal: { date: { gte: r.from, lte: r.to } } }, include: { journal: { select: { date: true } } }, orderBy: { createdAt: "desc" }, take: 10 }),
    db.dailyJournal.findMany({ where: { userId: user.id, date: { gte: r.from, lte: r.to } }, orderBy: { date: "desc" }, take: 10 }),
  ]);
  const base = { entriesWritten: entries.length, reflectionsWritten: reflections.filter((x) => x.activityId).length };
  if (!includeText) return { ...base, note: "Journal text excluded by privacy setting." };
  return {
    ...base,
    recentEntries: entries.map((e) => ({ date: e.journal.date, kind: e.kind, title: e.title, excerpt: e.content.slice(0, 280) })),
    reflections: reflections
      .filter((x) => x.wentWell || x.couldImprove || x.biggestWin || x.learned || x.tomorrowFocus || x.highlight)
      .map((x) => ({ date: x.date, highlight: x.highlight, wentWell: x.wentWell, couldImprove: x.couldImprove, biggestWin: x.biggestWin, learned: x.learned, tomorrowFocus: x.tomorrowFocus, mood: x.mood })),
  };
}

function goals(h: History) {
  return h.goals
    .filter((g) => g.enabled)
    .map((g) => ({
      goal: g.label,
      target: `${g.mode === "AT_MOST" ? "at most " : g.mode === "NEAR" ? "about " : ""}${g.target} ${GOAL_METRIC_META[g.metric].unit}`,
      period: g.period === "WEEKLY" ? "per week" : g.daysOfWeek.length ? `on ${g.daysOfWeek.map((d) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d]).join("/")}` : "daily",
    }));
}

export async function buildContext(user: CurrentUser, question: string) {
  const h = await loadHistory(user);
  const { range, compare } = parseRange(question, h.today, user.settings.weekStartsOn);
  const topics = detectTopics(question);
  const sources: string[] = ["summary"];
  const data: Record<string, unknown> = {
    today: `${formatDay(h.today, { long: true, year: true })} (${h.today})`,
    timezone: user.timezone,
    summary: summary(h, range),
  };
  if (compare) {
    data.comparisonPeriod = summary(h, compare);
    sources.push("comparison");
  }
  const tasks: Promise<void>[] = [];
  if (topics.has("nutrition")) {
    data.nutrition = nutrition(h, range);
    if (compare) data.nutritionPrevious = nutrition(h, compare);
    sources.push("nutrition");
  }
  if (topics.has("fitness")) tasks.push(fitness(user, h, range).then((x) => void (data.fitness = x)), ...(compare ? [fitness(user, h, compare).then((x) => void (data.fitnessPrevious = { workouts: x.workouts, totalWorkoutMinutes: x.totalWorkoutMinutes }))] : []));
  if (topics.has("dsa")) tasks.push(dsa(user, h, range).then((x) => void (data.dsaAndCompetitiveProgramming = x)), ...(compare ? [dsa(user, h, compare).then((x) => void (data.dsaPrevious = { problemsSolved: x.problemsSolved, solvedByPlatform: x.solvedByPlatform }))] : []));
  if (topics.has("college")) tasks.push(college(user, h, range).then((x) => void (data.college = x)));
  if (topics.has("projects")) tasks.push(projects(user, range).then((x) => void (data.projects = x)));
  if (topics.has("habits")) {
    data.habits = habits(h, range);
    sources.push("habits");
  }
  if (topics.has("journal")) tasks.push(journal(user, range, user.settings.aiIncludeJournal).then((x) => void (data.journal = x)));
  await Promise.all(tasks);
  for (const k of ["fitness", "dsa", "college", "projects", "journal"] as const) if (topics.has(k)) sources.push(k);

  const streaks = await getStreaks(user, h);
  data.currentStreaksDays = Object.fromEntries(streaks.core.filter((s) => s.current > 0 || s.longest > 0).map((s) => [s.label, { current: s.current, longest: s.longest }]));
  data.configuredGoals = goals(h);
  if (topics.has("plan")) {
    const today = h.days.get(h.today);
    data.todaySoFar = today ? { activities: today.activities, dsaSolved: today.dsa, workouts: today.workouts, studyMin: today.studyMin, projectMin: today.projectMin, proteinGrams: Math.round(today.protein) } : null;
    sources.push("plan");
  }
  const anyDays = activeDatesFor(rangeDays(h, range.from, range.to), "any");
  return { range, compare, sources, empty: anyDays.length === 0, data };
}
