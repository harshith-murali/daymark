import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

/** Global search across activities, journal entries, problems, foods, projects and subjects. */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 100);
  if (q.length < 2) return NextResponse.json({ results: [] });
  const contains = { contains: q, mode: "insensitive" as const };
  const [journal, activities, problems, foods, projects, subjects] = await Promise.all([
    db.journalEntry.findMany({ where: { userId: user.id, OR: [{ content: contains }, { title: contains }] }, include: { journal: { select: { date: true } } }, take: 6, orderBy: { createdAt: "desc" } }),
    db.activity.findMany({ where: { userId: user.id, type: { notIn: ["JOURNAL", "PROBLEM"] }, OR: [{ title: contains }, { description: contains }] }, take: 8, orderBy: { occurredAt: "desc" } }),
    db.problem.findMany({ where: { userId: user.id, OR: [{ name: contains }, { notes: contains }, { approach: contains }] }, include: { activity: { select: { localDate: true } } }, take: 6 }),
    db.foodItem.findMany({ where: { userId: user.id, name: contains }, take: 4 }),
    db.project.findMany({ where: { userId: user.id, name: contains }, take: 4 }),
    db.subject.findMany({ where: { userId: user.id, OR: [{ name: contains }, { code: contains }] }, take: 4 }),
  ]);
  const results = [
    ...journal.map((e) => ({ id: e.id, group: "Journal", title: e.title || e.content.slice(0, 70), subtitle: e.journal.date, href: `/journal?date=${e.journal.date}#entry-${e.id}` })),
    ...problems.map((p) => ({ id: p.id, group: "Problems", title: p.name, subtitle: `${p.platform.toLowerCase()} · ${p.activity.localDate}`, href: `/dsa?problem=${p.id}` })),
    ...activities.map((a) => ({ id: a.id, group: "Activities", title: a.title, subtitle: a.localDate, href: `/timeline?date=${a.localDate}&open=${a.id}` })),
    ...foods.map((f) => ({ id: f.id, group: "Foods", title: f.name, subtitle: `${f.calories} kcal / ${f.servingSize} ${f.servingUnit}`, href: `/nutrition?tab=foods` })),
    ...projects.map((p) => ({ id: p.id, group: "Projects", title: p.name, subtitle: p.status.toLowerCase(), href: `/projects?project=${p.id}` })),
    ...subjects.map((s) => ({ id: s.id, group: "Subjects", title: s.name, subtitle: s.code ?? "", href: `/college?subject=${s.id}` })),
  ];
  return NextResponse.json({ results });
}
