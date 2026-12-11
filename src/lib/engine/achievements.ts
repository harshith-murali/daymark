// Achievement milestones. Each definition derives its unlock date from actual records:
// for count milestones it is the date of the Nth record; for streaks, the day the run reached N.
import { firstDateRunReached } from "./streaks";
import type { DateStr } from "@/lib/time";

export type AchievementContext = {
  today: DateStr;
  /** One entry per solved problem (local date), any order. */
  solvedDates: DateStr[];
  workoutDates: DateStr[];
  journalDates: DateStr[];
  activeDays: DateStr[];
  learningDays: DateStr[];
  contestDates: DateStr[];
  /** [date, newRating] per rated Codeforces contest. */
  cfRatings: [DateStr, number][];
  /** [date, newRating] per rated LeetCode contest. */
  lcRatings: [DateStr, number][];
  hardSolvedDates: DateStr[];
};

export type AchievementDef = {
  key: string;
  title: string;
  description: string;
  icon: string;
  tier: "bronze" | "silver" | "gold" | "platinum";
  group: "Journal" | "Consistency" | "DSA" | "Fitness" | "Competitive";
  evaluate: (ctx: AchievementContext) => DateStr | null;
  progress?: (ctx: AchievementContext) => { value: number; target: number };
};

const nth = (dates: DateStr[], n: number) => {
  if (dates.length < n) return null;
  return [...dates].sort()[n - 1];
};
const countAt = (key: keyof AchievementContext, n: number) => (ctx: AchievementContext) => nth(ctx[key] as DateStr[], n);
const countProgress = (key: keyof AchievementContext, n: number) => (ctx: AchievementContext) => ({
  value: Math.min((ctx[key] as DateStr[]).length, n),
  target: n,
});
const streakAt = (key: "activeDays" | "learningDays" | "journalDates", n: number) => (ctx: AchievementContext) =>
  firstDateRunReached(new Set(ctx[key]), n, { today: ctx.today });
const ratingAt = (key: "cfRatings" | "lcRatings", r: number) => (ctx: AchievementContext) => {
  const hit = [...ctx[key]].sort((a, b) => a[0].localeCompare(b[0])).find(([, v]) => v >= r);
  return hit ? hit[0] : null;
};

export const ACHIEVEMENTS: AchievementDef[] = [
  { key: "first_journal", title: "Dear diary", description: "Write your first journal entry", icon: "notebook-pen", tier: "bronze", group: "Journal", evaluate: countAt("journalDates", 1), progress: countProgress("journalDates", 1) },
  { key: "journal_streak_7", title: "Reflective week", description: "Journal 7 days in a row", icon: "feather", tier: "silver", group: "Journal", evaluate: streakAt("journalDates", 7) },
  { key: "journal_streak_30", title: "Chronicler", description: "Journal 30 days in a row", icon: "book-marked", tier: "gold", group: "Journal", evaluate: streakAt("journalDates", 30) },
  { key: "streak_7", title: "On a roll", description: "Log activity 7 days in a row", icon: "flame", tier: "bronze", group: "Consistency", evaluate: streakAt("activeDays", 7) },
  { key: "streak_30", title: "Unbroken month", description: "Log activity 30 days in a row", icon: "flame", tier: "gold", group: "Consistency", evaluate: streakAt("activeDays", 30) },
  { key: "streak_100", title: "Centurion", description: "Log activity 100 days in a row", icon: "crown", tier: "platinum", group: "Consistency", evaluate: streakAt("activeDays", 100) },
  { key: "learning_30", title: "Lifelong learner", description: "30 consecutive days of learning (DSA, contests, classes or study)", icon: "graduation-cap", tier: "gold", group: "Consistency", evaluate: streakAt("learningDays", 30) },
  { key: "dsa_1", title: "Hello, world", description: "Solve your first problem", icon: "binary", tier: "bronze", group: "DSA", evaluate: countAt("solvedDates", 1), progress: countProgress("solvedDates", 1) },
  { key: "dsa_50", title: "Warming up", description: "Solve 50 problems", icon: "binary", tier: "bronze", group: "DSA", evaluate: countAt("solvedDates", 50), progress: countProgress("solvedDates", 50) },
  { key: "dsa_100", title: "Century", description: "Solve 100 DSA problems", icon: "binary", tier: "silver", group: "DSA", evaluate: countAt("solvedDates", 100), progress: countProgress("solvedDates", 100) },
  { key: "dsa_250", title: "Problem solver", description: "Solve 250 DSA problems", icon: "brain", tier: "gold", group: "DSA", evaluate: countAt("solvedDates", 250), progress: countProgress("solvedDates", 250) },
  { key: "dsa_500", title: "Algorithmist", description: "Solve 500 DSA problems", icon: "brain", tier: "platinum", group: "DSA", evaluate: countAt("solvedDates", 500), progress: countProgress("solvedDates", 500) },
  { key: "hard_25", title: "Hard mode", description: "Solve 25 Hard problems", icon: "mountain", tier: "gold", group: "DSA", evaluate: countAt("hardSolvedDates", 25), progress: countProgress("hardSolvedDates", 25) },
  { key: "workout_1", title: "First rep", description: "Log your first workout", icon: "dumbbell", tier: "bronze", group: "Fitness", evaluate: countAt("workoutDates", 1), progress: countProgress("workoutDates", 1) },
  { key: "workout_25", title: "Regular", description: "Complete 25 workouts", icon: "dumbbell", tier: "silver", group: "Fitness", evaluate: countAt("workoutDates", 25), progress: countProgress("workoutDates", 25) },
  { key: "workout_100", title: "Iron will", description: "Complete 100 workouts", icon: "medal", tier: "gold", group: "Fitness", evaluate: countAt("workoutDates", 100), progress: countProgress("workoutDates", 100) },
  { key: "contest_1", title: "Contender", description: "Take part in your first contest", icon: "trophy", tier: "bronze", group: "Competitive", evaluate: countAt("contestDates", 1), progress: countProgress("contestDates", 1) },
  { key: "contest_25", title: "Contest regular", description: "Take part in 25 contests", icon: "trophy", tier: "silver", group: "Competitive", evaluate: countAt("contestDates", 25), progress: countProgress("contestDates", 25) },
  { key: "cf_pupil", title: "Pupil", description: "Reach 1200 rating on Codeforces", icon: "trending-up", tier: "bronze", group: "Competitive", evaluate: ratingAt("cfRatings", 1200) },
  { key: "cf_specialist", title: "Specialist", description: "Reach 1400 rating on Codeforces", icon: "trending-up", tier: "silver", group: "Competitive", evaluate: ratingAt("cfRatings", 1400) },
  { key: "cf_expert", title: "Expert", description: "Reach 1600 rating on Codeforces", icon: "trending-up", tier: "gold", group: "Competitive", evaluate: ratingAt("cfRatings", 1600) },
  { key: "lc_knight", title: "Knight", description: "Reach 1850 contest rating on LeetCode", icon: "shield", tier: "gold", group: "Competitive", evaluate: ratingAt("lcRatings", 1850) },
];

export function evaluateAchievements(ctx: AchievementContext) {
  const out: { key: string; unlockedOn: DateStr }[] = [];
  for (const a of ACHIEVEMENTS) {
    const d = a.evaluate(ctx);
    if (d && d <= ctx.today) out.push({ key: a.key, unlockedOn: d });
  }
  return out;
}
