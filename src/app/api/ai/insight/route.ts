import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { resolveModel, SYSTEM_PROMPT } from "@/lib/ai";
import { loadHistory, rangeDays } from "@/lib/queries/history";
import { scorecardFor } from "@/lib/queries/insights";
import { addDays, isDateStr } from "@/lib/time";

/** Daily observation for the dashboard. Cached per day; regenerated on request. */
// CPU-only model servers can take a while to answer; allow up to 5 minutes.
export const maxDuration = 300;

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { date, force } = (await req.json().catch(() => ({}))) as { date?: string; force?: boolean };
  const h = await loadHistory(user);
  const day = date && isDateStr(date) && date <= h.today ? date : h.today;

  if (!force) {
    const cached = await db.aiInsight.findUnique({ where: { userId_kind_key: { userId: user.id, kind: "daily", key: day } } });
    if (cached) return NextResponse.json({ content: cached.content, model: cached.model, cached: true, createdAt: cached.createdAt });
  }
  const { provider, status, model } = await resolveModel(user);
  if (!status.available || !model) return NextResponse.json({ error: status.error ?? "No local model available" }, { status: 503 });

  const week = rangeDays(h, addDays(day, -6), day).map((d) => ({
    date: d.date,
    activities: d.activities,
    productiveMin: d.productiveMin,
    dsaSolved: d.dsa,
    workouts: d.workouts,
    studyMin: d.studyMin,
    projectMin: d.projectMin,
    proteinG: Math.round(d.protein),
    calories: Math.round(d.calories),
    journalEntries: d.journalEntries,
    habitsDone: `${d.habitsDone}/${d.habitsScheduled}`,
    score: scorecardFor(h, d.date).score,
  }));
  const sc = scorecardFor(h, day);
  const data = {
    date: day,
    isToday: day === h.today,
    scorecard: sc.results.filter((r) => r.status !== "rest").map((r) => ({ goal: r.label, actual: r.actual, target: r.target, status: r.status })),
    last7Days: week,
  };
  try {
    const content = await provider.chat(model, [
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content: `DATA:\n${JSON.stringify(data)}\n\nWrite ONE short observation (max 2 sentences, under 45 words) about ${day === h.today ? "today so far" : "this day"} compared with the last week, plus one concrete suggestion. No greeting, no headings. If almost nothing is logged, say so plainly and suggest what to log.`,
      },
    ], { temperature: 0.4 });
    const saved = await db.aiInsight.upsert({
      where: { userId_kind_key: { userId: user.id, kind: "daily", key: day } },
      create: { userId: user.id, kind: "daily", key: day, content, model },
      update: { content, model, createdAt: new Date() },
    });
    return NextResponse.json({ content: saved.content, model, cached: false, createdAt: saved.createdAt });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
