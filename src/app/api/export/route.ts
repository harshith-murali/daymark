import { EXPORT_TABLES, type ExportTable } from "@/lib/export-tables";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { todayIn } from "@/lib/time";

const TABLES = EXPORT_TABLES;
type Table = ExportTable;

async function load(userId: string, t: Table): Promise<Record<string, unknown>[]> {
  const where = { userId };
  switch (t) {
    case "activities":
      return db.activity.findMany({ where, orderBy: { occurredAt: "asc" }, include: { category: { select: { name: true } }, project: { select: { name: true } }, subject: { select: { name: true } } } });
    case "journal":
      return db.journalEntry.findMany({ where, include: { journal: { select: { date: true } } }, orderBy: { createdAt: "asc" } });
    case "reflections":
      return db.dailyJournal.findMany({ where, orderBy: { date: "asc" } });
    case "nutrition":
      return db.nutritionLog.findMany({ where, include: { activity: { select: { localDate: true, occurredAt: true } } } });
    case "foods":
      return db.foodItem.findMany({ where });
    case "workouts":
      return db.workout.findMany({ where, include: { activity: { select: { title: true, localDate: true, occurredAt: true, durationMin: true } }, sets: { include: { exercise: { select: { name: true } } } } } });
    case "problems":
      return db.problem.findMany({ where, include: { activity: { select: { localDate: true, occurredAt: true } } } });
    case "contests":
      return db.contest.findMany({ where, include: { activity: { select: { localDate: true } } } });
    case "habits":
      return db.habit.findMany({ where });
    case "habitCompletions":
      return db.habitCompletion.findMany({ where, include: { habit: { select: { name: true } } } });
    case "attendance":
      return db.attendanceRecord.findMany({ where, include: { subject: { select: { name: true, code: true } } } });
    case "assignments":
      return db.assignment.findMany({ where, include: { subject: { select: { name: true } } } });
    case "projects":
      return db.project.findMany({ where });
    case "goals":
      return db.goal.findMany({ where });
    case "categories":
      return db.category.findMany({ where });
    case "weeklyReviews":
      return db.weeklyReview.findMany({ where, orderBy: { weekStart: "asc" } });
    case "achievements":
      return db.achievement.findMany({ where });
  }
}

function flatten(obj: Record<string, unknown>, prefix = ""): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (k === "userId" || k === "passwordHash") continue;
    if (v instanceof Date) out[key] = v.toISOString();
    else if (Array.isArray(v)) out[key] = JSON.stringify(v);
    else if (v && typeof v === "object") Object.assign(out, flatten(v as Record<string, unknown>, key));
    else out[key] = v;
  }
  return out;
}

function toCsv(rows: Record<string, unknown>[]) {
  const flat = rows.map((r) => flatten(r));
  const cols = [...new Set(flat.flatMap((r) => Object.keys(r)))];
  const esc = (v: unknown) => {
    if (v === null || v === undefined) return "";
    const s = String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(","), ...flat.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
}

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const url = new URL(req.url);
  const format = url.searchParams.get("format") === "csv" ? "csv" : "json";
  const table = url.searchParams.get("table") as Table | null;
  const stamp = todayIn(user.timezone);

  if (format === "csv") {
    if (!table || !TABLES.includes(table)) return NextResponse.json({ error: `table must be one of ${TABLES.join(", ")}` }, { status: 400 });
    const csv = toCsv(await load(user.id, table));
    return new Response(csv, {
      headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="daymark-${table}-${stamp}.csv"`, "cache-control": "no-store" },
    });
  }
  const tables = table && TABLES.includes(table) ? [table] : [...TABLES];
  const data: Record<string, unknown> = { exportedAt: new Date().toISOString(), user: { name: user.name, email: user.email, timezone: user.timezone } };
  for (const t of tables) data[t] = (await load(user.id, t)).map((r) => {
    const { userId: _u, ...rest } = r as Record<string, unknown>;
    void _u;
    return rest;
  });
  return new Response(JSON.stringify(data, null, 2), {
    headers: { "content-type": "application/json; charset=utf-8", "content-disposition": `attachment; filename="daymark-export-${stamp}.json"`, "cache-control": "no-store" },
  });
}
