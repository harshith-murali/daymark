import "server-only";
import { db } from "@/lib/db";
import type { GoalMetricKey } from "@/lib/constants";

/**
 * Starter configuration for a new account: goals and a few custom categories.
 * These are settings (targets and schedules) — no activity records are created.
 */
export async function createDefaultsForUser(userId: string) {
  const goals: { metric: GoalMetricKey; label: string; target: number; mode?: "AT_LEAST" | "AT_MOST" | "NEAR"; period?: "DAILY" | "WEEKLY"; daysOfWeek?: number[]; weight?: number; enabled?: boolean }[] = [
    { metric: "PROTEIN", label: "Protein", target: 100, weight: 2 },
    { metric: "CALORIES", label: "Calories", target: 2200, mode: "NEAR", weight: 1 },
    { metric: "WORKOUT", label: "Workout", target: 1, daysOfWeek: [1, 2, 4, 5, 6], weight: 2 },
    { metric: "DSA_PROBLEMS", label: "DSA problems", target: 3, weight: 2 },
    { metric: "LEETCODE_PROBLEMS", label: "LeetCode", target: 1, weight: 1 },
    { metric: "CODEFORCES_PROBLEMS", label: "Codeforces problems", target: 5, period: "WEEKLY", weight: 1 },
    { metric: "STUDY_MINUTES", label: "Study", target: 90, daysOfWeek: [1, 2, 3, 4, 5], weight: 2 },
    { metric: "PROJECT_MINUTES", label: "Projects", target: 60, weight: 1 },
    { metric: "JOURNAL", label: "Journal", target: 1, weight: 1 },
    { metric: "HABITS", label: "Habits", target: 100, weight: 1 },
  ];
  await db.goal.createMany({
    data: goals.map((g, i) => ({
      userId,
      metric: g.metric,
      label: g.label,
      target: g.target,
      mode: g.mode ?? "AT_LEAST",
      period: g.period ?? "DAILY",
      daysOfWeek: g.daysOfWeek ?? [],
      weight: g.weight ?? 1,
      enabled: g.enabled ?? true,
      sortOrder: i,
    })),
  });
  await db.category.createMany({
    data: [
      { userId, name: "Reading", slug: "reading", icon: "book-open", color: "#f59e0b", productive: true, fields: [{ key: "book", label: "Book", type: "text" }, { key: "pages", label: "Pages", type: "number", unit: "pages" }] },
      { userId, name: "Learning", slug: "learning", icon: "lightbulb", color: "#a78bfa", productive: true, fields: [{ key: "topic", label: "Topic", type: "text" }, { key: "source", label: "Source", type: "select", options: ["Course", "Video", "Article", "Docs", "Book"] }] },
      { userId, name: "Personal", slug: "personal", icon: "heart", color: "#fb7185", productive: false, fields: [] },
    ],
    skipDuplicates: true,
  });
}
