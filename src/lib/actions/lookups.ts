"use server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { todayIn } from "@/lib/time";

export type Lookups = Awaited<ReturnType<typeof getLookups>>;

/** Reference data for forms (Quick Add, module dialogs). Read-only. */
export async function getLookups() {
  const user = await requireUser();
  const today = todayIn(user.timezone);
  const [foods, subjects, projects, categories, habits, recent, completionsToday, exercises, tags] = await Promise.all([
    db.foodItem.findMany({ where: { userId: user.id }, orderBy: [{ favorite: "desc" }, { name: "asc" }], take: 300 }),
    db.subject.findMany({ where: { userId: user.id }, include: { semester: { select: { name: true, isCurrent: true } } }, orderBy: [{ semester: { isCurrent: "desc" } }, { name: "asc" }] }),
    db.project.findMany({ where: { userId: user.id, status: { in: ["ACTIVE", "PAUSED"] } }, orderBy: { name: "asc" } }),
    db.category.findMany({ where: { userId: user.id, archived: false }, orderBy: { name: "asc" } }),
    db.habit.findMany({ where: { userId: user.id, archived: false }, orderBy: { sortOrder: "asc" } }),
    db.activity.findMany({ where: { userId: user.id, type: { not: "JOURNAL" }, localDate: { lte: today } }, orderBy: { occurredAt: "desc" }, take: 25, select: { id: true, title: true, localDate: true, type: true } }),
    db.habitCompletion.findMany({ where: { userId: user.id, date: today }, select: { habitId: true, value: true } }),
    db.exercise.findMany({ where: { userId: user.id }, orderBy: { name: "asc" }, select: { name: true } }),
    db.journalEntry.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 60, select: { tags: true } }),
  ]);
  return {
    today,
    foods: foods.map((f) => ({ id: f.id, name: f.name, servingSize: f.servingSize, servingUnit: f.servingUnit, calories: f.calories, protein: f.protein, carbs: f.carbs, fat: f.fat })),
    subjects: subjects.map((s) => ({ id: s.id, name: s.name, code: s.code, semester: s.semester.name, current: s.semester.isCurrent })),
    projects: projects.map((p) => ({ id: p.id, name: p.name, color: p.color })),
    categories: categories.map((c) => ({ id: c.id, name: c.name, icon: c.icon, color: c.color, fields: (Array.isArray(c.fields) ? c.fields : []) as CategoryField[] })),
    habits: habits.map((h) => ({ id: h.id, name: h.name, icon: h.icon, color: h.color, target: h.target, unit: h.unit, tracking: h.tracking, frequency: h.frequency, daysOfWeek: (h.daysOfWeek as number[]) ?? [] })),
    recent,
    completionsToday,
    exercises: exercises.map((e) => e.name),
    tags: [...new Set(tags.flatMap((t) => (Array.isArray(t.tags) ? (t.tags as string[]) : [])))].slice(0, 30),
  };
}

export type CategoryField = { key: string; label: string; type: "text" | "number" | "boolean" | "select"; unit?: string; options?: string[] };
