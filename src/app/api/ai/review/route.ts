import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { resolveModel, SYSTEM_PROMPT } from "@/lib/ai";
import { getWeeklyReview } from "@/lib/queries/reviews";
import { isDateStr } from "@/lib/time";

/** Streams the AI narrative for a weekly review. All numbers come from computed stats. */
// CPU-only model servers can take a while to answer; allow up to 5 minutes.
export const maxDuration = 300;

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { weekStart } = (await req.json().catch(() => ({}))) as { weekStart?: string };
  if (!weekStart || !isDateStr(weekStart)) return NextResponse.json({ error: "Invalid week" }, { status: 400 });
  const { provider, status, model } = await resolveModel(user);
  if (!status.available || !model) return NextResponse.json({ error: status.error ?? "No local model available" }, { status: 503 });

  const { stats } = await getWeeklyReview(user, weekStart);
  const { moduleDays: _a, ...cur } = stats.current;
  const { moduleDays: _b, ...prev } = stats.previous;
  void _a;
  void _b;
  const data = {
    week: `${stats.weekStart} to ${stats.weekEnd}${stats.complete ? "" : " (in progress)"}`,
    thisWeek: cur,
    previousWeek: prev,
    dsaTopics: stats.topics,
    projectsHours: stats.projectsHours,
    improvements: stats.improvements.map((c) => `${c.label}: ${c.previous} → ${c.current}`),
    declines: stats.declines.map((c) => `${c.label}: ${c.previous} → ${c.current}`),
    mostConsistent: stats.mostConsistent?.label ?? null,
    mostNeglected: stats.mostNeglected?.label ?? null,
    highlights: stats.highlights,
    ...(user.settings.aiIncludeJournal ? { userWrittenWins: stats.userWins, userWrittenChallenges: stats.userChallenges } : {}),
    suggestedPriorities: stats.priorities,
  };
  const messages = [
    { role: "system" as const, content: SYSTEM_PROMPT },
    {
      role: "user" as const,
      content: `DATA:\n${JSON.stringify(data)}\n\nWrite my weekly personal review in markdown with these sections:\n### The week in brief (2-3 sentences)\n### Best accomplishment\n### Biggest challenge\n### Most consistent / most neglected\n### Priorities for next week (3 bullets)\nKeep it under 250 words. Use only the numbers in DATA.`,
    },
  ];
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let full = "";
      try {
        for await (const chunk of provider.chatStream(model, messages, { signal: req.signal, temperature: 0.4 })) {
          full += chunk;
          controller.enqueue(encoder.encode(chunk));
        }
        if (full.trim()) {
          await db.weeklyReview.upsert({
            where: { userId_weekStart: { userId: user.id, weekStart } },
            create: { userId: user.id, weekStart, weekEnd: stats.weekEnd, stats, narrative: full.trim(), aiModel: model, narrativeAt: new Date() },
            update: { narrative: full.trim(), aiModel: model, narrativeAt: new Date() },
          });
        }
      } catch (e) {
        try {
          controller.enqueue(encoder.encode(`\n\n_⚠️ ${(e as Error).message}_`));
        } catch {}
      } finally {
        try {
          controller.close();
        } catch {}
      }
    },
  });
  return new Response(stream, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-model": model } });
}
