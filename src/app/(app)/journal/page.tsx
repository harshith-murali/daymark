import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { addDays, endOfMonth, isDateStr, startOfMonth, todayIn, toLocalTime } from "@/lib/time";
import { JournalView, type EntryView } from "./journal-view";

export const metadata: Metadata = { title: "Daily Journal" };

export default async function JournalPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const today = todayIn(user.timezone);
  const date = isDateStr(sp.date) && sp.date <= addDays(today, 0) ? sp.date : today;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const tag = (sp.tag ?? "").trim().slice(0, 40);
  const month = isDateStr(sp.month ? `${sp.month}-01` : "") ? `${sp.month}-01` : startOfMonth(date);

  const entryInclude = { journal: { select: { date: true } }, activity: { select: { occurredAt: true } }, links: { include: { activity: { select: { id: true, title: true, type: true, localDate: true } } } } } as const;
  const searching = !!q || !!tag;
  const [entries, reflection, monthDays, highlights, recent, allTags] = await Promise.all([
    searching
      ? db.journalEntry.findMany({
          where: { userId: user.id, ...(q ? { OR: [{ content: { contains: q, mode: "insensitive" } }, { title: { contains: q, mode: "insensitive" } }] } : {}) },
          include: entryInclude,
          orderBy: { activity: { occurredAt: "desc" } },
          take: 200,
        })
      : db.journalEntry.findMany({ where: { userId: user.id, journal: { date } }, include: entryInclude, orderBy: { activity: { occurredAt: "asc" } } }),
    db.dailyJournal.findUnique({ where: { userId_date: { userId: user.id, date } } }),
    db.dailyJournal.findMany({ where: { userId: user.id, date: { gte: month, lte: endOfMonth(month) } }, select: { date: true, wentWell: true, highlight: true, _count: { select: { entries: true } } } }),
    db.dailyJournal.findMany({ where: { userId: user.id, highlight: { not: null } }, orderBy: { date: "desc" }, take: 12, select: { date: true, highlight: true, mood: true } }),
    db.activity.findMany({ where: { userId: user.id, type: { not: "JOURNAL" }, localDate: { gte: addDays(date, -3), lte: date } }, orderBy: { occurredAt: "desc" }, take: 40, select: { id: true, title: true, localDate: true } }),
    db.journalEntry.findMany({ where: { userId: user.id }, select: { tags: true }, take: 500, orderBy: { createdAt: "desc" } }),
  ]);

  const tagCounts = new Map<string, number>();
  for (const e of allTags) for (const t of (e.tags as string[]) ?? []) tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1);

  const view: EntryView[] = entries
    .filter((e) => !tag || ((e.tags as string[]) ?? []).includes(tag))
    .map((e) => ({
      id: e.id,
      date: e.journal.date,
      time: toLocalTime(e.activity.occurredAt, user.timezone),
      title: e.title,
      content: e.content,
      kind: e.kind,
      tags: (e.tags as string[]) ?? [],
      links: e.links.map((l) => ({ id: l.activity.id, title: l.activity.title, type: l.activity.type, localDate: l.activity.localDate })),
    }));

  return (
    <JournalView
      date={date}
      today={today}
      month={month}
      q={q}
      tag={tag}
      entries={view}
      reflection={reflection ? { highlight: reflection.highlight, wentWell: reflection.wentWell, couldImprove: reflection.couldImprove, biggestWin: reflection.biggestWin, learned: reflection.learned, tomorrowFocus: reflection.tomorrowFocus, mood: reflection.mood, energy: reflection.energy } : null}
      monthDays={monthDays.map((d) => ({ date: d.date, entries: d._count.entries, reflected: !!(d.wentWell || d.highlight) }))}
      highlights={highlights.map((h) => ({ date: h.date, text: h.highlight!, mood: h.mood }))}
      recent={recent}
      tags={[...tagCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 24).map(([t, n]) => ({ tag: t, count: n }))}
    />
  );
}
