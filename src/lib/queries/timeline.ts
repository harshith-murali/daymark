import "server-only";
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth";
import { ACTIVITY_META, MODULES, MEAL_LABEL, PLATFORM_LABEL, WORKOUT_LABEL, type ActivityTypeKey } from "@/lib/constants";
import { toLocalTime, type DateStr } from "@/lib/time";
import type { Prisma } from "@/generated/prisma/client";

/** What the client needs to open the right edit form for a record. */
export type EditPayload =
  | { form: "journal"; initial: Record<string, unknown> }
  | { form: "meal"; initial: Record<string, unknown> }
  | { form: "workout"; initial: Record<string, unknown> }
  | { form: "problem"; initial: Record<string, unknown> }
  | { form: "contest"; initial: Record<string, unknown> }
  | { form: "attendance"; initial: Record<string, unknown> }
  | { form: "assignment"; initial: Record<string, unknown> }
  | { form: "activity"; initial: Record<string, unknown> }
  | { form: "reflection"; initial: { date: string } }
  | { form: "habit"; initial: { date: string } };

export type TimelineItem = {
  id: string;
  type: ActivityTypeKey;
  typeLabel: string;
  module: keyof typeof MODULES;
  color: string;
  icon: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  localDate: DateStr;
  time: string;
  durationMin: number | null;
  source: string;
  badges: string[];
  details: { label: string; value: string }[];
  href: string;
  edit: EditPayload | null;
};

export const timelineInclude = {
  category: { select: { name: true, color: true, icon: true, fields: true } },
  project: { select: { name: true, color: true } },
  subject: { select: { name: true, color: true } },
  journalEntry: true,
  dailyJournal: { select: { date: true } },
  nutrition: true,
  workout: { include: { sets: { include: { exercise: { select: { name: true } } }, orderBy: { setIndex: "asc" } } } },
  problem: true,
  revision: { include: { problem: { select: { name: true, platform: true, id: true } } } },
  contest: true,
  attendance: { include: { subject: { select: { name: true, color: true } } } },
  assignment: { include: { subject: { select: { name: true, color: true } } } },
  habitCompletion: { include: { habit: { select: { name: true, color: true, icon: true, unit: true } } } },
} satisfies Prisma.ActivityInclude;

type Row = Prisma.ActivityGetPayload<{ include: typeof timelineInclude }>;

const r1 = (n: number) => Math.round(n * 10) / 10;

export function toTimelineItem(a: Row, tz: string): TimelineItem {
  const meta = ACTIVITY_META[a.type as ActivityTypeKey];
  let mod = meta.module;
  let color = MODULES[mod].color;
  let icon = meta.icon;
  let subtitle: string | null = null;
  const badges: string[] = [];
  const details: { label: string; value: string }[] = [];
  let href = MODULES[mod].href;
  let edit: EditPayload | null = null;
  const time = toLocalTime(a.occurredAt, tz);
  const base = { id: undefined as string | undefined, date: a.localDate, time };

  if (a.journalEntry) {
    const e = a.journalEntry;
    subtitle = e.content.replace(/[#*_>`]/g, "").slice(0, 160);
    badges.push(e.kind, ...((e.tags as string[]) ?? []).map((t) => `#${t}`));
    href = `/journal?date=${a.localDate}#entry-${e.id}`;
    edit = { form: "journal", initial: { ...base, id: e.id, title: e.title, content: e.content, kind: e.kind, tags: e.tags } };
  } else if (a.dailyJournal) {
    href = `/journal?date=${a.dailyJournal.date}`;
    edit = { form: "reflection", initial: { date: a.dailyJournal.date } };
  } else if (a.nutrition) {
    const n = a.nutrition;
    subtitle = `${MEAL_LABEL[n.mealType] ?? n.mealType}${n.mealLabel ? ` · ${n.mealLabel}` : ""} · ${r1(n.quantity)} ${n.unit}`;
    details.push({ label: "Calories", value: `${Math.round(n.calories)} kcal` }, { label: "Protein", value: `${r1(n.protein)} g` }, { label: "Carbs", value: `${r1(n.carbs)} g` }, { label: "Fat", value: `${r1(n.fat)} g` });
    edit = { form: "meal", initial: { ...base, id: n.id, mealType: n.mealType, mealLabel: n.mealLabel, foodItemId: n.foodItemId, name: n.name, quantity: n.quantity, unit: n.unit, calories: n.calories, protein: n.protein, carbs: n.carbs, fat: n.fat, notes: n.notes } };
  } else if (a.workout) {
    const w = a.workout;
    const volume = w.sets.reduce((s, x) => s + (x.reps ?? 0) * (x.weightKg ?? 0), 0);
    const exercises = [...new Set(w.sets.map((s) => s.exercise.name))];
    subtitle = [WORKOUT_LABEL[w.kind], exercises.slice(0, 4).join(", ")].filter(Boolean).join(" · ");
    if (w.sets.length) details.push({ label: "Sets", value: String(w.sets.length) });
    if (volume) details.push({ label: "Volume", value: `${Math.round(volume).toLocaleString()} kg` });
    if (w.distanceKm) details.push({ label: "Distance", value: `${r1(w.distanceKm)} km` });
    if (w.steps) details.push({ label: "Steps", value: w.steps.toLocaleString() });
    if (w.caloriesBurned) details.push({ label: "Burned", value: `${Math.round(w.caloriesBurned)} kcal` });
    edit = {
      form: "workout",
      initial: { ...base, id: w.id, kind: w.kind, title: a.title, durationMin: a.durationMin, distanceKm: w.distanceKm, steps: w.steps, caloriesBurned: w.caloriesBurned, notes: a.description, sets: w.sets.map((s) => ({ exercise: s.exercise.name, reps: s.reps, weightKg: s.weightKg, durationSec: s.durationSec, restSec: s.restSec })) },
    };
  } else if (a.problem) {
    const p = a.problem;
    mod = p.platform === "LEETCODE" ? "leetcode" : p.platform === "CODEFORCES" ? "codeforces" : "dsa";
    color = MODULES[mod].color;
    subtitle = [PLATFORM_LABEL[p.platform], p.difficulty?.toLowerCase(), p.rating ? `rated ${p.rating}` : null].filter(Boolean).join(" · ");
    badges.push(p.status.toLowerCase(), ...((p.topics as string[]) ?? []));
    if (p.timeTakenMin) details.push({ label: "Time", value: `${p.timeTakenMin} min` });
    if (p.timeComplexity) details.push({ label: "Time complexity", value: p.timeComplexity });
    if (p.nextRevisionDate && p.revisionStatus === "SCHEDULED") details.push({ label: "Next revision", value: p.nextRevisionDate });
    href = `/dsa?problem=${p.id}`;
    edit = {
      form: "problem",
      initial: { ...base, id: p.id, platform: p.platform, name: p.name, url: p.url, externalId: p.externalId, problemIndex: p.problemIndex, topics: p.topics, difficulty: p.difficulty, rating: p.rating, status: p.status, timeTakenMin: p.timeTakenMin, approach: p.approach, notes: p.notes, timeComplexity: p.timeComplexity, spaceComplexity: p.spaceComplexity, revisionStatus: p.revisionStatus },
    };
  } else if (a.revision) {
    subtitle = `${PLATFORM_LABEL[a.revision.problem.platform]}${a.revision.confidence ? ` · confidence ${a.revision.confidence}/5` : ""}`;
    href = `/dsa?problem=${a.revision.problem.id}`;
  } else if (a.contest) {
    const c = a.contest;
    mod = c.platform === "LEETCODE" ? "leetcode" : "codeforces";
    color = MODULES[mod].color;
    subtitle = PLATFORM_LABEL[c.platform];
    if (c.rank) details.push({ label: "Rank", value: `${c.rank.toLocaleString()}${c.totalParticipants ? ` / ${c.totalParticipants.toLocaleString()}` : ""}` });
    if (c.solved != null) details.push({ label: "Solved", value: `${c.solved}${c.totalProblems ? ` / ${c.totalProblems}` : ""}` });
    if (c.newRating != null) details.push({ label: "Rating", value: `${c.oldRating ?? "?"} → ${c.newRating}` });
    href = `/${mod}`;
    edit = { form: "contest", initial: { ...base, id: c.id, platform: c.platform, name: c.name, externalId: c.externalId, rank: c.rank, totalParticipants: c.totalParticipants, solved: c.solved, totalProblems: c.totalProblems, oldRating: c.oldRating, newRating: c.newRating, performance: c.performance, durationMin: a.durationMin, notes: a.description } };
  } else if (a.attendance) {
    const r = a.attendance;
    subtitle = `${r.subject.name} · ${r.kind.toLowerCase()}`;
    color = r.subject.color || color;
    href = "/college";
    edit = { form: "attendance", initial: { ...base, id: r.id, subjectId: r.subjectId, kind: r.kind, status: r.status, durationMin: a.durationMin, notes: r.notes } };
  } else if (a.assignment) {
    const s = a.assignment;
    subtitle = `${s.subject.name} · ${s.kind.toLowerCase()}`;
    if (s.marks != null) details.push({ label: "Marks", value: `${s.marks}${s.maxMarks ? ` / ${s.maxMarks}` : ""}` });
    href = "/college";
    edit = { form: "assignment", initial: { id: s.id, subjectId: s.subjectId, title: s.title, kind: s.kind, dueDate: s.dueDate, status: s.status, marks: s.marks, maxMarks: s.maxMarks, weightage: s.weightage, notes: s.notes } };
  } else if (a.habitCompletion) {
    const h = a.habitCompletion.habit;
    color = h.color;
    icon = h.icon;
    subtitle = h.unit ? `${a.habitCompletion.value} ${h.unit}` : null;
    href = "/habits";
  } else {
    // CUSTOM / STUDY / PROJECT
    if (a.category) {
      color = a.category.color;
      icon = a.category.icon;
      subtitle = a.category.name;
      href = `/activities?category=${a.categoryId}`;
    }
    if (a.project) {
      color = a.project.color;
      subtitle = a.project.name;
      href = `/projects?project=${a.projectId}`;
    }
    if (a.subject) subtitle = a.subject.name;
    if (a.value != null) details.push({ label: "Value", value: `${a.value}${a.unit ? ` ${a.unit}` : ""}` });
    const defs = (Array.isArray(a.category?.fields) ? a.category!.fields : []) as { key: string; label: string; unit?: string }[];
    const vals = (a.fields ?? {}) as Record<string, unknown>;
    for (const f of defs) if (vals[f.key] !== undefined && vals[f.key] !== null && vals[f.key] !== "") details.push({ label: f.label, value: `${vals[f.key] === true ? "Yes" : vals[f.key] === false ? "No" : String(vals[f.key])}${f.unit ? ` ${f.unit}` : ""}` });
    edit = {
      form: "activity",
      initial: { ...base, id: a.id, type: a.type, title: a.title, categoryId: a.categoryId, projectId: a.projectId, subjectId: a.subjectId, durationMin: a.durationMin, value: a.value, unit: a.unit, description: a.description, fields: a.fields },
    };
  }

  return {
    id: a.id,
    type: a.type as ActivityTypeKey,
    typeLabel: meta.label,
    module: mod,
    color,
    icon,
    title: a.title,
    subtitle,
    description: a.journalEntry ? null : a.description,
    localDate: a.localDate as DateStr,
    time,
    durationMin: a.durationMin,
    source: a.source,
    badges: badges.filter(Boolean).slice(0, 8),
    details,
    href,
    edit,
  };
}

export async function getTimeline(user: CurrentUser, opts: { from: DateStr; to: DateStr; types?: ActivityTypeKey[]; q?: string; take?: number; categoryId?: string; projectId?: string }) {
  const where: Prisma.ActivityWhereInput = {
    userId: user.id,
    localDate: { gte: opts.from, lte: opts.to },
    ...(opts.types?.length ? { type: { in: opts.types } } : {}),
    ...(opts.categoryId ? { categoryId: opts.categoryId } : {}),
    ...(opts.projectId ? { projectId: opts.projectId } : {}),
    ...(opts.q ? { OR: [{ title: { contains: opts.q, mode: "insensitive" } }, { description: { contains: opts.q, mode: "insensitive" } }] } : {}),
  };
  const rows = await db.activity.findMany({ where, include: timelineInclude, orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }], take: opts.take ?? 500 });
  return rows.map((r) => toTimelineItem(r, user.timezone));
}
