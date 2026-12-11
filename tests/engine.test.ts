import { describe, expect, it } from "vitest";
import { computeStreak, computeWeeklyStreak, firstDateRunReached } from "@/lib/engine/streaks";
import { aggregateDays, type ActivityRow, type HabitDef } from "@/lib/engine/metrics";
import { goalProgress, scoreDay, type GoalDef } from "@/lib/engine/score";
import { evaluateAchievements } from "@/lib/engine/achievements";
import { addDays, dayOfWeek, eachDay, startOfWeek, toLocalDate, zonedToUtc, isDateStr } from "@/lib/time";

describe("time helpers", () => {
  it("converts instants to local dates across timezones", () => {
    const instant = new Date("2026-12-10T20:00:00Z"); // 01:30 next day in IST
    expect(toLocalDate(instant, "Asia/Kolkata")).toBe("2026-12-11");
    expect(toLocalDate(instant, "America/New_York")).toBe("2026-12-10");
  });
  it("round-trips wall clock time to UTC, including DST", () => {
    expect(zonedToUtc("2026-12-11", "08:30", "Asia/Kolkata").toISOString()).toBe("2026-12-11T03:00:00.000Z");
    expect(zonedToUtc("2026-07-01", "09:00", "America/New_York").toISOString()).toBe("2026-07-01T13:00:00.000Z");
    expect(zonedToUtc("2026-01-15", "09:00", "America/New_York").toISOString()).toBe("2026-01-15T14:00:00.000Z");
  });
  it("handles month/year boundaries and leap years", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
    expect(eachDay("2026-12-30", "2027-01-02")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
    expect(isDateStr("2026-02-30")).toBe(false);
  });
  it("computes week starts", () => {
    expect(dayOfWeek("2026-12-11")).toBe(5); // Friday
    expect(startOfWeek("2026-12-11", 1)).toBe("2026-12-07");
    expect(startOfWeek("2026-12-11", 0)).toBe("2026-12-06");
    expect(startOfWeek("2027-01-01", 1)).toBe("2026-12-28");
  });
});

describe("streak engine", () => {
  const today = "2026-12-11";
  it("counts consecutive days and keeps today pending", () => {
    const r = computeStreak(["2026-12-08", "2026-12-09", "2026-12-10"], { today });
    expect(r.current).toBe(3);
    expect(r.longest).toBe(3);
  });
  it("breaks on a missed past day", () => {
    const r = computeStreak(["2026-12-05", "2026-12-06", "2026-12-07", "2026-12-09", "2026-12-10", "2026-12-11"], { today });
    expect(r.current).toBe(3);
    expect(r.longest).toBe(3);
  });
  it("ignores future dates", () => {
    const r = computeStreak(["2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"], { today });
    expect(r.current).toBe(2);
    expect(r.totalActiveDays).toBe(2);
  });
  it("treats unscheduled rest days as neutral", () => {
    // Workouts scheduled Mon/Wed/Fri (1,3,5). Dec 7 2026 = Mon.
    const r = computeStreak(["2026-12-07", "2026-12-09", "2026-12-11"], { today, scheduledDays: [1, 3, 5] });
    expect(r.current).toBe(3);
    expect(r.weeklyConsistency).toBe(1);
  });
  it("a missed scheduled day breaks a scheduled streak", () => {
    const r = computeStreak(["2026-12-07", "2026-12-11"], { today, scheduledDays: [1, 3, 5] });
    expect(r.current).toBe(1);
  });
  it("crosses year boundaries", () => {
    const r = computeStreak(eachDay("2026-12-28", "2027-01-03"), { today: "2027-01-03" });
    expect(r.current).toBe(7);
    expect(firstDateRunReached(eachDay("2026-12-28", "2027-01-03"), 7, { today: "2027-01-03" })).toBe("2027-01-03");
  });
  it("computes weekly-target streaks", () => {
    const dates = ["2026-11-23", "2026-11-25", "2026-11-30", "2026-12-02", "2026-12-08"];
    const r = computeWeeklyStreak(dates, 2, { today, weekStartsOn: 1 });
    // Weeks of Nov 23 and Nov 30 met; current week (Dec 7) has 1 so far → neutral.
    expect(r.current).toBe(2);
    expect(r.longest).toBe(2);
  });
});

const row = (p: Partial<ActivityRow> & Pick<ActivityRow, "type" | "localDate">): ActivityRow => ({
  id: Math.random().toString(36),
  durationMin: null,
  categoryId: null,
  projectId: null,
  subjectId: null,
  ...p,
});

describe("metrics + scorecard", () => {
  const today = "2026-12-11";
  const rows: ActivityRow[] = [
    row({ type: "MEAL", localDate: today, nutrition: { calories: 700, protein: 40, carbs: 80, fat: 20 } }),
    row({ type: "MEAL", localDate: today, nutrition: { calories: 900, protein: 50, carbs: 90, fat: 30 } }),
    row({ type: "PROBLEM", localDate: today, durationMin: 30, problem: { platform: "LEETCODE", status: "SOLVED", difficulty: "MEDIUM", topics: [] } }),
    row({ type: "PROBLEM", localDate: today, durationMin: 40, problem: { platform: "CODEFORCES", status: "SOLVED", difficulty: null, topics: [] } }),
    row({ type: "PROBLEM", localDate: today, durationMin: 20, problem: { platform: "LEETCODE", status: "ATTEMPTED", difficulty: "HARD", topics: [] } }),
    row({ type: "PROJECT", localDate: today, durationMin: 120 }),
    row({ type: "JOURNAL", localDate: today }),
  ];
  const habits: HabitDef[] = [
    { id: "h1", name: "Read", frequency: "DAILY", daysOfWeek: [], weeklyTarget: null, target: 1, tracking: "MANUAL", autoMetric: null, autoCategoryId: null, createdDate: "2026-12-01", archived: false },
    { id: "h2", name: "DSA x2", frequency: "DAILY", daysOfWeek: [], weeklyTarget: null, target: 2, tracking: "AUTO", autoMetric: "DSA_PROBLEMS", autoCategoryId: null, createdDate: "2026-12-01", archived: false },
    { id: "h3", name: "Sunday review", frequency: "DAILY", daysOfWeek: [0], weeklyTarget: null, target: 1, tracking: "MANUAL", autoMetric: null, autoCategoryId: null, createdDate: "2026-12-01", archived: false },
  ];
  const m = aggregateDays([today], rows, habits, [])!.get(today)!;

  it("aggregates real records only", () => {
    expect(m.calories).toBe(1600);
    expect(m.protein).toBe(90);
    expect(m.dsa).toBe(2);
    expect(m.leetcode).toBe(1);
    expect(m.codeforces).toBe(1);
    expect(m.attempted).toBe(1);
    expect(m.productiveMin).toBe(210);
    expect(m.habitsScheduled).toBe(2); // Sunday-only habit not scheduled on Friday
    expect(m.habitsDone).toBe(1); // auto habit met from problems, manual not logged
  });

  const g = (p: Partial<GoalDef> & Pick<GoalDef, "metric" | "target">): GoalDef => ({
    id: p.metric,
    categoryId: null,
    label: p.metric,
    period: "DAILY",
    mode: "AT_LEAST",
    daysOfWeek: [],
    weight: 1,
    enabled: true,
    ...p,
  });

  it("scores weighted goals and excludes rest days", () => {
    const goals = [
      g({ metric: "DSA_PROBLEMS", target: 4, weight: 2 }), // 0.5
      g({ metric: "PROTEIN", target: 90 }), // 1
      g({ metric: "WORKOUT", target: 1, daysOfWeek: [1, 3] }), // rest day (Friday)
      g({ metric: "JOURNAL", target: 1 }), // 1
    ];
    const s = scoreDay(today, goals, m, "2026-12-12");
    expect(s.results.find((r) => r.metric === "WORKOUT")?.status).toBe("rest");
    expect(s.score).toBe(Math.round(((2 * 0.5 + 1 + 1) / 4) * 100));
  });

  it("returns null score when nothing is scheduled", () => {
    const s = scoreDay(today, [g({ metric: "WORKOUT", target: 1, daysOfWeek: [1] })], m, today);
    expect(s.score).toBeNull();
  });

  it("never credits nutrition goals without logged meals", () => {
    const empty = aggregateDays(["2026-12-10"], [])!.get("2026-12-10")!;
    const s = scoreDay("2026-12-10", [g({ metric: "CALORIES", target: 2000, mode: "AT_MOST" })], empty, today);
    expect(s.score).toBe(0);
  });

  it("goal progress modes", () => {
    expect(goalProgress(50, 100, "AT_LEAST")).toBe(0.5);
    expect(goalProgress(1900, 2000, "NEAR")).toBe(1);
    expect(goalProgress(1500, 2000, "AT_MOST")).toBe(1);
    expect(goalProgress(3000, 2000, "AT_MOST")).toBe(0.5);
  });
});

describe("achievements", () => {
  it("unlocks from real records with the date the milestone was reached", () => {
    const solved = Array.from({ length: 100 }, (_, i) => addDays("2026-09-01", Math.floor(i / 2)));
    const res = evaluateAchievements({
      today: "2026-12-11",
      solvedDates: solved,
      workoutDates: [],
      journalDates: ["2026-12-01"],
      activeDays: eachDay("2026-12-01", "2026-12-08"),
      learningDays: [],
      contestDates: [],
      cfRatings: [["2026-11-01", 1250]],
      lcRatings: [],
      hardSolvedDates: [],
    });
    const keys = Object.fromEntries(res.map((r) => [r.key, r.unlockedOn]));
    expect(keys.dsa_100).toBe(addDays("2026-09-01", 49));
    expect(keys.first_journal).toBe("2026-12-01");
    expect(keys.streak_7).toBe("2026-12-07");
    expect(keys.cf_pupil).toBe("2026-11-01");
    expect(keys.workout_1).toBeUndefined();
    expect(keys.streak_30).toBeUndefined();
  });
});
