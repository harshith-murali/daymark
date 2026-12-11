// Shared metadata for modules / categories. Colors are used consistently across
// the sidebar, timeline, charts and heatmaps.

export type ModuleKey =
  | "journal"
  | "nutrition"
  | "fitness"
  | "dsa"
  | "leetcode"
  | "codeforces"
  | "college"
  | "projects"
  | "habits"
  | "custom";

export const MODULES: Record<ModuleKey, { label: string; color: string; icon: string; href: string }> = {
  journal: { label: "Journal", color: "#a78bfa", icon: "notebook-pen", href: "/journal" },
  nutrition: { label: "Nutrition", color: "#84cc16", icon: "apple", href: "/nutrition" },
  fitness: { label: "Fitness", color: "#fb923c", icon: "dumbbell", href: "/fitness" },
  dsa: { label: "DSA", color: "#818cf8", icon: "binary", href: "/dsa" },
  leetcode: { label: "LeetCode", color: "#fbbf24", icon: "code", href: "/leetcode" },
  codeforces: { label: "Codeforces", color: "#38bdf8", icon: "trophy", href: "/codeforces" },
  college: { label: "College", color: "#2dd4bf", icon: "graduation-cap", href: "/college" },
  projects: { label: "Projects", color: "#f472b6", icon: "folder-git-2", href: "/projects" },
  habits: { label: "Habits", color: "#34d399", icon: "repeat", href: "/habits" },
  custom: { label: "Custom", color: "#94a3b8", icon: "shapes", href: "/activities" },
};

export const ACTIVITY_TYPES = [
  "JOURNAL",
  "MEAL",
  "WORKOUT",
  "PROBLEM",
  "REVISION",
  "CONTEST",
  "LECTURE",
  "ASSIGNMENT",
  "STUDY",
  "PROJECT",
  "HABIT",
  "CUSTOM",
] as const;
export type ActivityTypeKey = (typeof ACTIVITY_TYPES)[number];

export const ACTIVITY_META: Record<ActivityTypeKey, { label: string; module: ModuleKey; icon: string }> = {
  JOURNAL: { label: "Journal", module: "journal", icon: "notebook-pen" },
  MEAL: { label: "Meal", module: "nutrition", icon: "apple" },
  WORKOUT: { label: "Workout", module: "fitness", icon: "dumbbell" },
  PROBLEM: { label: "Problem", module: "dsa", icon: "binary" },
  REVISION: { label: "Revision", module: "dsa", icon: "rotate-ccw" },
  CONTEST: { label: "Contest", module: "codeforces", icon: "trophy" },
  LECTURE: { label: "Class", module: "college", icon: "presentation" },
  ASSIGNMENT: { label: "Assignment", module: "college", icon: "clipboard-check" },
  STUDY: { label: "Study", module: "college", icon: "book-open" },
  PROJECT: { label: "Project", module: "projects", icon: "folder-git-2" },
  HABIT: { label: "Habit", module: "habits", icon: "repeat" },
  CUSTOM: { label: "Custom", module: "custom", icon: "shapes" },
};

/** Activity types that count as focused / productive time. */
export const PRODUCTIVE_TYPES: ActivityTypeKey[] = ["PROBLEM", "REVISION", "CONTEST", "LECTURE", "ASSIGNMENT", "STUDY", "PROJECT"];
/** Activity types that count as "learning" for the learning streak. */
export const LEARNING_TYPES: ActivityTypeKey[] = ["PROBLEM", "REVISION", "CONTEST", "LECTURE", "STUDY", "ASSIGNMENT"];

export const DSA_TOPICS = [
  "Arrays",
  "Strings",
  "Binary Search",
  "Linked Lists",
  "Stacks",
  "Queues",
  "Trees",
  "BST",
  "Heaps",
  "Hashing",
  "Graphs",
  "Dynamic Programming",
  "Greedy",
  "Backtracking",
  "Bit Manipulation",
  "Tries",
  "Segment Trees",
  "Disjoint Set Union",
  "Two Pointers",
  "Sliding Window",
  "Math",
  "Sorting",
  "Recursion",
  "Prefix Sums",
  "Number Theory",
  "Combinatorics",
  "Implementation",
  "Constructive",
];

export const PLATFORMS = ["LEETCODE", "CODEFORCES", "GFG", "CODECHEF", "ATCODER", "HACKERRANK", "CSES", "OTHER"] as const;
export const PLATFORM_LABEL: Record<(typeof PLATFORMS)[number], string> = {
  LEETCODE: "LeetCode",
  CODEFORCES: "Codeforces",
  GFG: "GeeksforGeeks",
  CODECHEF: "CodeChef",
  ATCODER: "AtCoder",
  HACKERRANK: "HackerRank",
  CSES: "CSES",
  OTHER: "Other",
};

export const MEAL_TYPES = ["BREAKFAST", "LUNCH", "DINNER", "SNACK", "OTHER"] as const;
export const MEAL_LABEL: Record<(typeof MEAL_TYPES)[number], string> = {
  BREAKFAST: "Breakfast",
  LUNCH: "Lunch",
  DINNER: "Dinner",
  SNACK: "Snack",
  OTHER: "Other",
};

export const WORKOUT_KINDS = ["STRENGTH", "WALK", "RUN", "CYCLE", "CARDIO", "SPORT", "YOGA", "OTHER"] as const;
export const WORKOUT_LABEL: Record<(typeof WORKOUT_KINDS)[number], string> = {
  STRENGTH: "Strength",
  WALK: "Walk",
  RUN: "Run",
  CYCLE: "Cycling",
  CARDIO: "Cardio",
  SPORT: "Sport",
  YOGA: "Yoga / mobility",
  OTHER: "Other",
};

export const JOURNAL_KINDS = [
  { value: "general", label: "General" },
  { value: "did", label: "What I did" },
  { value: "learned", label: "Learned" },
  { value: "accomplished", label: "Accomplished" },
  { value: "struggle", label: "Struggled with" },
  { value: "event", label: "Event" },
  { value: "thought", label: "Thought" },
  { value: "priority", label: "Priorities" },
] as const;

export const GOAL_METRICS = [
  "CALORIES",
  "PROTEIN",
  "WORKOUT",
  "ACTIVE_MINUTES",
  "DSA_PROBLEMS",
  "LEETCODE_PROBLEMS",
  "CODEFORCES_PROBLEMS",
  "STUDY_MINUTES",
  "LECTURES",
  "PROJECT_MINUTES",
  "JOURNAL",
  "HABITS",
  "CATEGORY_MINUTES",
  "CATEGORY_COUNT",
] as const;
export type GoalMetricKey = (typeof GOAL_METRICS)[number];

export const GOAL_METRIC_META: Record<GoalMetricKey, { label: string; unit: string; module: ModuleKey; defaultTarget: number }> = {
  CALORIES: { label: "Calories", unit: "kcal", module: "nutrition", defaultTarget: 2200 },
  PROTEIN: { label: "Protein", unit: "g", module: "nutrition", defaultTarget: 100 },
  WORKOUT: { label: "Workout", unit: "sessions", module: "fitness", defaultTarget: 1 },
  ACTIVE_MINUTES: { label: "Active minutes", unit: "min", module: "fitness", defaultTarget: 30 },
  DSA_PROBLEMS: { label: "DSA problems", unit: "problems", module: "dsa", defaultTarget: 3 },
  LEETCODE_PROBLEMS: { label: "LeetCode problems", unit: "problems", module: "leetcode", defaultTarget: 2 },
  CODEFORCES_PROBLEMS: { label: "Codeforces problems", unit: "problems", module: "codeforces", defaultTarget: 5 },
  STUDY_MINUTES: { label: "Study time", unit: "min", module: "college", defaultTarget: 120 },
  LECTURES: { label: "Classes attended", unit: "classes", module: "college", defaultTarget: 3 },
  PROJECT_MINUTES: { label: "Project time", unit: "min", module: "projects", defaultTarget: 60 },
  JOURNAL: { label: "Journal", unit: "entry", module: "journal", defaultTarget: 1 },
  HABITS: { label: "Scheduled habits", unit: "%", module: "habits", defaultTarget: 100 },
  CATEGORY_MINUTES: { label: "Custom category time", unit: "min", module: "custom", defaultTarget: 30 },
  CATEGORY_COUNT: { label: "Custom category count", unit: "times", module: "custom", defaultTarget: 1 },
};

export const HEATMAP_FILTERS = ["all", "dsa", "leetcode", "codeforces", "fitness", "college", "habits", "journal", "nutrition", "projects"] as const;
export type HeatmapFilter = (typeof HEATMAP_FILTERS)[number];

export const STREAK_KEYS = ["any", "journal", "dsa", "leetcode", "codeforces", "fitness", "college", "projects", "learning"] as const;
export type StreakKey = (typeof STREAK_KEYS)[number];
