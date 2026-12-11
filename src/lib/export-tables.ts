export const EXPORT_TABLES = ["activities", "journal", "reflections", "nutrition", "foods", "workouts", "problems", "contests", "habits", "habitCompletions", "attendance", "assignments", "projects", "goals", "categories", "weeklyReviews", "achievements"] as const;
export type ExportTable = (typeof EXPORT_TABLES)[number];
