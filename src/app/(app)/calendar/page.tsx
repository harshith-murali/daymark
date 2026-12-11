import Link from "next/link";
import type { Metadata } from "next";
import { CalendarDays, NotebookPen } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getTimeline, type TimelineItem } from "@/lib/queries/timeline";
import { loadHistory } from "@/lib/queries/history";
import { scorecardFor, scoreHistory } from "@/lib/queries/insights";
import { FILTER_GROUPS, typesForGroups } from "@/lib/queries/groups";
import { addDays, eachDay, endOfMonth, formatDay, formatMonth, isDateStr, startOfMonth, startOfWeek, dayOfWeek, WEEKDAY_SHORT } from "@/lib/time";
import { Card, CardHeader, EmptyState, PageHeader } from "@/components/ui/misc";
import { TimelineList } from "@/components/app/timeline";
import { Scorecard, ScoreRing, scoreColor } from "@/components/app/scorecard";
import { Markdown } from "@/components/app/markdown";
import { QuickAddButton } from "@/components/app/bits";
import { CalendarControls } from "./controls";
import { Icon } from "@/components/icon";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Calendar" };

type View = "month" | "week" | "day";

export default async function CalendarPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const h = await loadHistory(user);
  const today = h.today;
  const view: View = sp.view === "week" || sp.view === "day" ? sp.view : sp.date && !sp.view ? "day" : "month";
  const date = isDateStr(sp.date) ? sp.date : today;
  const groups = (sp.types ?? "").split(",").filter(Boolean);
  const types = typesForGroups(groups);
  const wso = user.settings.weekStartsOn;

  let from: string, to: string;
  if (view === "month") {
    const ms = startOfMonth(date);
    from = startOfWeek(ms, wso);
    to = addDays(startOfWeek(endOfMonth(ms), wso), 6);
  } else if (view === "week") {
    from = startOfWeek(date, wso);
    to = addDays(from, 6);
  } else {
    from = to = date;
  }
  const items = await getTimeline(user, { from, to, types, take: 2000 });
  const byDay = new Map<string, TimelineItem[]>();
  for (const i of items) byDay.set(i.localDate, [...(byDay.get(i.localDate) ?? []), i]);
  const scores = new Map(scoreHistory(h, from < h.firstDate ? h.firstDate : from, to < today ? to : today).map((s) => [s.date, s.score]));

  const title = view === "month" ? formatMonth(date) : view === "week" ? `${formatDay(from)} – ${formatDay(to, { year: true })}` : formatDay(date, { weekday: true, long: true, year: true });

  return (
    <div>
      <PageHeader title="Calendar" description="Your logged life, by day. Click any day to see its journal and timeline." actions={<QuickAddButton form="custom" />} />
      <CalendarControls view={view} date={date} title={title} groups={FILTER_GROUPS.map(({ key, label }) => ({ key, label }))} selected={groups} />
      <div className="mt-4">
        {view === "month" && <MonthGrid from={from} to={to} month={startOfMonth(date)} today={today} byDay={byDay} scores={scores} wso={wso} />}
        {view === "week" && <WeekGrid from={from} today={today} byDay={byDay} scores={scores} />}
        {view === "day" && <DayView user={user} date={date} today={today} items={items} sc={scorecardFor(h, date)} />}
      </div>
    </div>
  );
}

function dots(list: TimelineItem[]) {
  const seen = new Map<string, string>();
  for (const i of list) if (!seen.has(i.module)) seen.set(i.module, i.color);
  return [...seen.entries()].slice(0, 6);
}

function MonthGrid({ from, to, month, today, byDay, scores, wso }: { from: string; to: string; month: string; today: string; byDay: Map<string, TimelineItem[]>; scores: Map<string, number | null>; wso: number }) {
  const days = eachDay(from, to);
  return (
    <Card className="overflow-hidden">
      <div className="grid grid-cols-7 border-b border-border bg-subtle/40 text-[11px] font-medium text-faint">
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i} className="px-2 py-1.5">
            {WEEKDAY_SHORT[(i + wso) % 7]}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((d) => {
          const list = byDay.get(d) ?? [];
          const inMonth = d.slice(0, 7) === month.slice(0, 7);
          const future = d > today;
          const score = scores.get(d);
          return (
            <Link
              key={d}
              href={`/calendar?view=day&date=${d}`}
              className={cn("group relative min-h-[92px] border-b border-r border-border p-1.5 transition-colors hover:bg-hover/50 [&:nth-child(7n)]:border-r-0", !inMonth && "bg-subtle/30", future && "pointer-events-none")}
            >
              <div className="flex items-center justify-between">
                <span className={cn("flex size-6 items-center justify-center rounded-full text-[12px]", d === today ? "bg-fg font-semibold text-bg" : inMonth ? "text-fg" : "text-faint")}>{Number(d.slice(8))}</span>
                {score !== undefined && score !== null && (
                  <span className="text-[10.5px] font-medium tabular-nums" style={{ color: scoreColor(score) }} title={`Score ${score}`}>
                    {score}
                  </span>
                )}
              </div>
              {list.length > 0 && (
                <div className="mt-1 flex flex-col gap-0.5">
                  {list.slice(0, 3).map((i) => (
                    <span key={i.id} className="flex items-center gap-1 truncate text-[11px] text-muted">
                      <span className="size-1.5 shrink-0 rounded-full" style={{ background: i.color }} />
                      <span className="truncate">{i.title}</span>
                    </span>
                  ))}
                  {list.length > 3 && (
                    <span className="flex items-center gap-1 text-[10.5px] text-faint">
                      +{list.length - 3} more
                      <span className="ml-auto flex gap-0.5">
                        {dots(list).map(([m, c]) => (
                          <span key={m} className="size-1.5 rounded-full" style={{ background: c }} />
                        ))}
                      </span>
                    </span>
                  )}
                </div>
              )}
            </Link>
          );
        })}
      </div>
    </Card>
  );
}

function WeekGrid({ from, today, byDay, scores }: { from: string; today: string; byDay: Map<string, TimelineItem[]>; scores: Map<string, number | null> }) {
  const days = eachDay(from, addDays(from, 6));
  return (
    <div className="grid grid-cols-1 gap-2 md:grid-cols-7">
      {days.map((d) => {
        const list = [...(byDay.get(d) ?? [])].reverse();
        const score = scores.get(d);
        return (
          <Card key={d} className={cn("flex min-h-[200px] flex-col p-2", d === today && "border-border-strong")}>
            <Link href={`/calendar?view=day&date=${d}`} className="mb-2 flex items-center justify-between rounded-md px-1 py-0.5 hover:bg-hover">
              <span className="text-[12px]">
                <span className="text-faint">{WEEKDAY_SHORT[dayOfWeek(d)]}</span> <span className={cn("font-semibold", d === today && "text-accent")}>{Number(d.slice(8))}</span>
              </span>
              {score !== undefined && score !== null && <span className="text-[11px] font-medium tabular-nums" style={{ color: scoreColor(score) }}>{score}</span>}
            </Link>
            <div className="flex flex-col gap-1">
              {list.map((i) => (
                <Link key={i.id} href={`/calendar?view=day&date=${d}#a-${i.id}`} className="rounded-md border-l-2 bg-subtle/50 px-1.5 py-1 text-[11.5px] hover:bg-hover" style={{ borderColor: i.color }}>
                  <span className="block font-mono text-[10px] text-faint">{i.time}</span>
                  <span className="line-clamp-2">{i.title}</span>
                </Link>
              ))}
              {!list.length && <span className="px-1 text-[11px] text-faint">{d > today ? "" : "Nothing logged"}</span>}
            </div>
          </Card>
        );
      })}
    </div>
  );
}

async function DayView({ user, date, today, items, sc }: { user: { id: string }; date: string; today: string; items: TimelineItem[]; sc: ReturnType<typeof scorecardFor> }) {
  const journal = await db.dailyJournal.findUnique({ where: { userId_date: { userId: user.id, date } }, include: { entries: { include: { activity: { select: { occurredAt: true } } }, orderBy: { createdAt: "asc" } } } });
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.3fr_1fr]">
      <Card className="p-4">
        <CardHeader title="Timeline" description={`${items.length} records`} className="mb-2 p-0" icon={<CalendarDays className="size-4" />} />
        <TimelineList items={items} groupByDay={false} empty={<EmptyState title={date > today ? "This day is in the future" : "Nothing logged on this day"} />} />
      </Card>
      <div className="flex flex-col gap-4">
        <Card className="p-4">
          <div className="mb-3 flex items-center gap-3">
            <ScoreRing score={sc.score} size={52} />
            <div>
              <div className="text-[13px] font-medium">Daily scorecard</div>
              <div className="text-[11.5px] text-faint">{sc.score === null ? "No goals scheduled / before tracking began" : "Weighted by goal importance"}</div>
            </div>
          </div>
          <Scorecard day={sc} />
        </Card>
        <Card className="p-4">
          <CardHeader title="Journal" icon={<Icon name="notebook-pen" className="size-4" />} className="mb-2 p-0" action={<Link href={`/journal?date=${date}`} className="text-[12px] text-muted hover:text-fg">Open →</Link>} />
          {journal && (journal.entries.length || journal.highlight || journal.wentWell) ? (
            <div className="flex flex-col gap-3">
              {journal.highlight && <p className="rounded-md bg-subtle/60 px-3 py-2 text-[12.5px]">✦ {journal.highlight}</p>}
              {journal.entries.map((e) => (
                <div key={e.id}>
                  {e.title && <div className="text-[13px] font-medium">{e.title}</div>}
                  <Markdown className="text-[13px]">{e.content}</Markdown>
                </div>
              ))}
              {[
                ["Went well", journal.wentWell],
                ["Could improve", journal.couldImprove],
                ["Biggest win", journal.biggestWin],
                ["Learned", journal.learned],
                ["Tomorrow", journal.tomorrowFocus],
              ]
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k as string}>
                    <div className="text-[11px] uppercase tracking-wide text-faint">{k}</div>
                    <p className="text-[12.5px]">{v}</p>
                  </div>
                ))}
            </div>
          ) : (
            <EmptyState icon={<NotebookPen />} title="No journal for this day" action={date <= today ? <QuickAddButton form="journal" preset={{ date }}>Write entry</QuickAddButton> : undefined} />
          )}
        </Card>
      </div>
    </div>
  );
}
