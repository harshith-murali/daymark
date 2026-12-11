// Zod schemas shared by client forms and server actions (server always re-validates).
import { z } from "zod";
import { isDateStr } from "@/lib/time";
import { GOAL_METRICS, MEAL_TYPES, PLATFORMS, WORKOUT_KINDS } from "@/lib/constants";

const emptyToUndef = (v: unknown) =>
  v === "" || v === null || v === undefined || (typeof v === "number" && Number.isNaN(v)) ? undefined : v;

export const num = (min = 0, max = 1_000_000) => z.coerce.number({ error: "Enter a number" }).min(min).max(max);
export const int = (min = 0, max = 1_000_000) => z.coerce.number({ error: "Enter a number" }).int().min(min).max(max);
export const optNum = (min = 0, max = 1_000_000) => z.preprocess(emptyToUndef, z.coerce.number().min(min).max(max).optional());
export const optInt = (min = 0, max = 1_000_000) => z.preprocess(emptyToUndef, z.coerce.number().int().min(min).max(max).optional());
export const optStr = (max = 500) => z.preprocess(emptyToUndef, z.string().trim().max(max).optional());
export const reqStr = (max = 200, label = "This field") => z.string().trim().min(1, `${label} is required`).max(max);
export const dateStr = z.string().refine(isDateStr, "Invalid date");
export const optDate = z.preprocess(emptyToUndef, dateStr.optional());
export const timeStr = z.string().regex(/^\d{2}:\d{2}$/, "Invalid time");
export const optUrl = z.preprocess(emptyToUndef, z.string().trim().url("Enter a valid URL").max(500).optional());
export const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a hex color");
export const tagList = z.array(z.string().trim().min(1).max(40)).max(30).default([]);
export const daysOfWeek = z.array(z.number().int().min(0).max(6)).max(7).default([]);

const when = { date: dateStr, time: timeStr };

// ── auth ──
export const signupSchema = z.object({
  name: reqStr(100, "Name"),
  email: z.string().trim().toLowerCase().email("Enter a valid email").max(191),
  password: z.string().min(8, "Use at least 8 characters").max(200),
  timezone: z.string().max(64).default("UTC"),
});
export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(1, "Password is required").max(200),
});

// ── universal activity ──
export const activitySchema = z.object({
  ...when,
  type: z.enum(["CUSTOM", "STUDY", "PROJECT"]).default("CUSTOM"),
  title: reqStr(200, "Title"),
  categoryId: optStr(40),
  projectId: optStr(40),
  subjectId: optStr(40),
  durationMin: optInt(0, 24 * 60),
  value: optNum(-1_000_000),
  unit: optStr(20),
  description: optStr(5000),
  fields: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
});

// ── journal ──
export const journalEntrySchema = z.object({
  date: dateStr,
  time: timeStr,
  title: optStr(200),
  content: reqStr(50_000, "Entry"),
  kind: z.string().max(30).default("general"),
  tags: tagList,
  linkActivityIds: z.array(z.string().max(40)).max(20).default([]),
});
export const reflectionSchema = z.object({
  date: dateStr,
  highlight: optStr(2000),
  wentWell: optStr(5000),
  couldImprove: optStr(5000),
  biggestWin: optStr(2000),
  learned: optStr(5000),
  tomorrowFocus: optStr(5000),
  mood: optInt(1, 5),
  energy: optInt(1, 5),
});

// ── nutrition ──
export const foodItemSchema = z.object({
  name: reqStr(120, "Name"),
  brand: optStr(80),
  servingSize: num(0.01),
  servingUnit: reqStr(20, "Unit"),
  calories: num(0, 20000),
  protein: num(0, 2000),
  carbs: num(0, 2000),
  fat: num(0, 2000),
  favorite: z.boolean().default(false),
});
export const nutritionLogSchema = z.object({
  ...when,
  mealType: z.enum(MEAL_TYPES),
  mealLabel: optStr(40),
  foodItemId: optStr(40),
  name: reqStr(120, "Food"),
  quantity: num(0.01, 100000),
  unit: reqStr(20, "Unit"),
  calories: num(0, 20000),
  protein: num(0, 2000),
  carbs: num(0, 2000),
  fat: num(0, 2000),
  notes: optStr(500),
  saveAsFood: z.boolean().default(false),
});

// ── fitness ──
export const workoutSetSchema = z.object({
  exercise: reqStr(80, "Exercise"),
  reps: optInt(0, 1000),
  weightKg: optNum(0, 1000),
  durationSec: optInt(0, 86400),
  restSec: optInt(0, 3600),
});
export const workoutSchema = z.object({
  ...when,
  kind: z.enum(WORKOUT_KINDS),
  title: reqStr(200, "Title"),
  durationMin: optInt(0, 24 * 60),
  distanceKm: optNum(0, 1000),
  steps: optInt(0, 500000),
  caloriesBurned: optNum(0, 20000),
  notes: optStr(2000),
  sets: z.array(workoutSetSchema).max(200).default([]),
});

// ── DSA / CP ──
export const problemSchema = z.object({
  ...when,
  platform: z.enum(PLATFORMS),
  name: reqStr(200, "Problem name"),
  url: optUrl,
  externalId: optStr(80),
  problemIndex: optStr(10),
  topics: tagList,
  difficulty: z.preprocess(emptyToUndef, z.enum(["EASY", "MEDIUM", "HARD"]).optional()),
  rating: optInt(0, 5000),
  status: z.enum(["SOLVED", "ATTEMPTED", "REVISIT"]).default("SOLVED"),
  timeTakenMin: optInt(0, 24 * 60),
  approach: optStr(10000),
  notes: optStr(10000),
  timeComplexity: optStr(60),
  spaceComplexity: optStr(60),
  scheduleRevision: z.boolean().default(false),
});
export const revisionSchema = z.object({
  problemId: reqStr(40),
  ...when,
  durationMin: optInt(0, 600),
  confidence: optInt(1, 5),
  notes: optStr(500),
});
export const contestSchema = z.object({
  ...when,
  platform: z.enum(PLATFORMS),
  name: reqStr(200, "Contest name"),
  externalId: optStr(80),
  rank: optInt(1, 10_000_000),
  totalParticipants: optInt(1, 10_000_000),
  solved: optInt(0, 100),
  totalProblems: optInt(0, 100),
  oldRating: optInt(0, 5000),
  newRating: optInt(0, 5000),
  performance: optInt(0, 5000),
  durationMin: optInt(0, 24 * 60),
  notes: optStr(2000),
});
export const platformProfileSchema = z.object({
  platform: z.enum(PLATFORMS),
  handle: optStr(80),
  sourceRepo: optStr(200),
  baselineEasy: int(0, 10000).default(0),
  baselineMedium: int(0, 10000).default(0),
  baselineHard: int(0, 10000).default(0),
  baselineSolved: int(0, 100000).default(0),
  globalRanking: optInt(1, 100_000_000),
});

// ── college ──
export const semesterSchema = z.object({
  name: reqStr(60, "Name"),
  startDate: optDate,
  endDate: optDate,
  isCurrent: z.boolean().default(false),
  attendanceTarget: int(0, 100).default(75),
});
export const subjectSchema = z.object({
  semesterId: reqStr(40),
  name: reqStr(100, "Name"),
  code: optStr(30),
  credits: num(0, 50).default(0),
  instructor: optStr(80),
  color: color.default("#2dd4bf"),
  notes: optStr(5000),
});
export const attendanceSchema = z.object({
  subjectId: reqStr(40, "Subject"),
  ...when,
  kind: z.enum(["LECTURE", "LAB", "TUTORIAL"]),
  status: z.enum(["PRESENT", "ABSENT", "CANCELLED"]),
  durationMin: optInt(0, 600),
  notes: optStr(300),
});
export const assignmentSchema = z.object({
  subjectId: reqStr(40, "Subject"),
  title: reqStr(200, "Title"),
  kind: z.enum(["ASSIGNMENT", "LAB", "QUIZ", "INTERNAL", "MIDTERM", "FINAL", "PROJECT"]),
  dueDate: optDate,
  status: z.enum(["PENDING", "IN_PROGRESS", "SUBMITTED", "GRADED"]),
  marks: optNum(0, 10000),
  maxMarks: optNum(0, 10000),
  weightage: optNum(0, 100),
  notes: optStr(5000),
});

// ── habits ──
export const habitSchema = z.object({
  name: reqStr(80, "Name"),
  description: optStr(300),
  icon: z.string().max(40).default("check"),
  color: color.default("#34d399"),
  frequency: z.enum(["DAILY", "WEEKLY"]),
  daysOfWeek: daysOfWeek,
  weeklyTarget: optInt(1, 7),
  target: num(0.01, 100000).default(1),
  unit: optStr(20),
  tracking: z.enum(["MANUAL", "AUTO"]),
  autoMetric: z.preprocess(emptyToUndef, z.enum(GOAL_METRICS).optional()),
  autoCategoryId: optStr(40),
});
export const habitCheckSchema = z.object({
  habitId: reqStr(40),
  date: dateStr,
  value: optNum(0, 100000),
  note: optStr(300),
});

// ── projects ──
export const projectSchema = z.object({
  name: reqStr(100, "Name"),
  description: optStr(5000),
  status: z.enum(["ACTIVE", "PAUSED", "COMPLETED", "ARCHIVED"]),
  color: color.default("#f472b6"),
  repoUrl: optUrl,
  techStack: tagList,
});

// ── settings ──
export const goalSchema = z.object({
  metric: z.enum(GOAL_METRICS),
  categoryId: optStr(40),
  label: reqStr(80, "Label"),
  target: num(0, 1_000_000),
  period: z.enum(["DAILY", "WEEKLY"]),
  mode: z.enum(["AT_LEAST", "AT_MOST", "NEAR"]),
  daysOfWeek: daysOfWeek,
  weight: int(1, 10),
  enabled: z.boolean().default(true),
});
export const categoryFieldSchema = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]{0,30}$/, "lowercase letters, digits, _"),
  label: reqStr(40, "Label"),
  type: z.enum(["text", "number", "boolean", "select"]),
  unit: optStr(20),
  options: z.array(z.string().max(40)).max(20).optional(),
});
export const categorySchema = z.object({
  name: reqStr(60, "Name"),
  icon: z.string().max(40).default("circle"),
  color: color.default("#94a3b8"),
  productive: z.boolean().default(true),
  fields: z.array(categoryFieldSchema).max(12).default([]),
});
export const profileSchema = z.object({ name: reqStr(100, "Name"), timezone: reqStr(64, "Timezone") });
export const passwordSchema = z.object({
  current: z.string().min(1, "Required"),
  next: z.string().min(8, "Use at least 8 characters").max(200),
});
export const preferencesSchema = z.object({
  theme: z.enum(["dark", "light", "system"]),
  weekStartsOn: z.coerce.number().int().min(0).max(6),
  customMeals: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
});
export const aiSettingsSchema = z.object({
  aiProvider: z.enum(["ollama", "none"]),
  aiModel: optStr(100),
  aiIncludeJournal: z.boolean(),
});

export type ActivityInput = z.input<typeof activitySchema>;
