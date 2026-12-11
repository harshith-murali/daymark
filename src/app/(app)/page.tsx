import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, CalendarClock, Clock, Flame, ListChecks, RotateCcw, Target } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { loadHistory, rangeDays, rangeTotals } from "@/lib/queries/history";
import { getStreaks, scorecardFor, scoreHistory, syncAchievements, weeklyGoalsFor } from "@/lib/queries/insights";
import { getTimeline } from "@/lib/queries/timeline";
import { addDays, dayOfWeek, diffDays, formatDay, formatDuration, greetingFor, shortDay, startOfWeek } from "@/lib/time";
import { MODULES } from "@/lib/constants";
import { Card, CardHeader, EmptyState, Progress, Stat } from "@/components/ui/misc";
import { ScoreRing, Scorecard } from "@/components/app/scorecard";
import { AiInsight } from "@/components/app/ai-insight";
import { Chart } from "@/components/app/charts";
import { Heatmap } from "@/components/app/heatmap";
import { TimelineList } from "@/components/app/timeline";
import { QuickAddButton } from "@/components/app/bits";
import { Icon } from "@/components/icon";
import { fmtNum, plural } from "@/lib/utils";

export const metadata: Metadata = { title: "Overview" };

export default async function OverviewPage() {
  const user = await requireUser();
  const h = await loadHistory(user);
  const today = h.today;
  const m = h.days.get(today)!;
  const ws = startOfWeek(today, user.settings.weekStartsOn);
  const [streaks, timeline, revisionsDue, deadlines, achievements] = await Promise.all([
    getStreaks(user, h),
    getTimeline(user, { from: today, to: today, take: 12 }),
    db.problem.findMany({ where: { userId: user.id, revisionStatus: "SCHEDULED", nextRevisionDate: { lte: addDays(today, 2) } }, orderBy: { nextRevisionDate: "asc" }, take: 5, select: { id: true, name: true, nextRevisionDate: true, platform: true } }),
    db.assignment.findMany({ where: { userId: user.id, status: { in: ["PENDING", "IN_PROGRESS"] }, dueDate: { not: null, gte: today } }, orderBy: { dueDate: "asc" }, take: 5, include: { subject: { select: { name: true, color: true } } } }),
    syncAchievements(user, h),
  ]);
  const sc = scorecardFor(h, today);
  const weekly = weeklyGoalsFor(h, today, user.settings.weekStartsOn);
  const anyStreak = streaks.core.find((s) => s.key === "any")!;
  const week = rangeTotals(h, ws, today);
  const span = Math.min(30, diffDays(today, h.since) + 1);
  const last30 = rangeDays(h, addDays(today, -(span - 1)), today);
  const activeDays30 = last30.filter((d) => d.activities > 0).length;
  const scores14 = scoreHistory(h, addDays(today, -13), today);
  const chartDays = rangeDays(h, addDays(today, -13), today).map((d, i) => ({ day: shortDay(d.date), date: formatDay(d.date, { weekday: true }), hours: Math.round((d.productiveMin / 60) * 10) / 10, score: scores14[i]?.score ?? null }));
  const scored = scores14.filter((s) => s.score !== null && s.date !== today);
  const avgScore = scored.length ? Math.round(scored.reduce((a, s) => a + (s.score ?? 0), 0) / scored.length) : null;
  const heatFrom = addDays(today, -7 * 22);
  const heatCells = rangeDays(h, heatFrom, today).map((d) => ({ date: d.date, value: d.activities, label: `${plural(d.activities, "activity", "activities")}${d.productiveMin ? ` · ${formatDuration(d.productiveMin)} focused` : ""}` }));
  const goal = (metric: string) => h.goals.find((g) => g.enabled && g.metric === metric && g.period === "DAILY");
  const calGoal = goal("CALORIES");
  const proteinGoal = goal("PROTEIN");
  const totalLogged = h.rows.length;
  const greeting = greetingFor(new Date(), user.timezone);
  const fitness = streaks.core.find((s) => s.key === "fitness")!;
  const workoutGoal = goal("WORKOUT");
  const restDay = !!workoutGoal?.daysOfWeek.length && !workoutGoal.daysOfWeek.includes(dayOfWeek(today));
  const dsaStreak = streaks.core.find((s) => s.key === "dsa")!;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[12.5px] text-faint">{formatDay(today, { weekday: true, long: true, year: true })}</p>
          <h1 className="mt-0.5 text-[22px] font-semibold tracking-tight">
            {greeting}, {user.name.split(" ")[0]}
          </h1>
        </div>
        <div className="flex gap-2">
          <QuickAddButton form="journal" variant="secondary">
            <Icon name="notebook-pen" /> Journal
          </QuickAddButton>
          <QuickAddButton form="meal" variant="secondary" className="hidden sm:inline-flex">
            <Icon name="apple" /> Meal
          </QuickAddButton>
          <QuickAddButton form="dsa" variant="secondary" className="hidden sm:inline-flex">
            <Icon name="binary" /> Problem
          </QuickAddButton>
        </div>
      </div>

      {totalLogged === 0 && (
        <Card className="border-dashed p-5">
          <EmptyState
            icon={<ListChecks />}
            title="Your dashboard fills itself from what you log"
            description="Nothing has been recorded yet, so every number below is zero — Daymark never invents data. Press ⌘K (Ctrl K) to log your first activity, or set your targets in Goals."
            action={
              <div className="flex gap-2">
                <QuickAddButton form="journal">Write first entry</QuickAddButton>
                <Link href="/settings/goals" className="inline-flex h-7 items-center rounded-md border border-border px-2.5 text-[12.5px] hover:bg-hover">
                  Review goals
                </Link>
              </div>
            }
          />
        </Card>
      )}

      {/* Headline row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.25fr_1fr]">
        <Card className="p-4">
          <div className="flex items-start gap-4">
            <ScoreRing score={sc.score} size={84} />
            <div className="grid flex-1 grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
              <Stat label="Activities today" value={m.activities} sub={`${week.activities} this week`} />
              <Stat label="Focused time" value={formatDuration(m.productiveMin) || "0m"} sub={`${formatDuration(week.productiveMin) || "0m"} this week`} />
              <Stat label="Current streak" value={<span className="flex items-center gap-1">{anyStreak.current}<Flame className="size-4 text-orange-400" /></span>} sub={`Best ${anyStreak.longest} days`} />
              <Stat label="Consistency" value={`${Math.round((activeDays30 / Math.max(1, span)) * 100)}%`} sub={`${activeDays30}/${span} days active`} />
            </div>
          </div>
          <div className="mt-4 border-t border-border pt-3">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-[12px] font-medium">Today&apos;s scorecard</span>
              <span className="text-[11px] text-faint">{avgScore !== null ? `14-day avg ${avgScore}` : "Weighted · schedule-aware"}</span>
            </div>
            <Scorecard day={sc} compact />
            <Link href="/analytics#score" className="mt-2 inline-flex items-center gap-1 text-[11.5px] text-faint hover:text-fg">
              Methodology & history <ArrowRight className="size-3" />
            </Link>
          </div>
        </Card>
        <div className="grid grid-rows-[auto_1fr] gap-4">
          <Card className="p-4">
            <AiInsight date={today} />
          </Card>
          <Card className="p-4">
            <CardHeader title="Last 14 days" description="Focused hours per day" className="mb-1 p-0" />
            <Chart data={chartDays} xKey="day" tooltipLabelKey="date" height={150} series={[{ key: "hours", label: "Focused", color: "var(--series-1)", unit: "h" }]} />
          </Card>
        </div>
      </div>

      {/* Module summaries */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <ModuleCard module="nutrition" title="Nutrition" href="/nutrition">
          <div className="flex items-baseline gap-1">
            <span className="text-xl font-semibold tabular-nums">{fmtNum(m.calories)}</span>
            <span className="text-[12px] text-faint">{calGoal ? `/ ${fmtNum(calGoal.target)} kcal` : "kcal"}</span>
          </div>
          {calGoal && <Progress value={m.calories / calGoal.target} color={MODULES.nutrition.color} className="mt-1.5" />}
          <div className="mt-2 grid grid-cols-3 gap-2 text-[11.5px] text-muted">
            <span>
              <b className="font-medium text-fg">{fmtNum(m.protein)}</b>
              {proteinGoal ? `/${proteinGoal.target}` : ""}g P
            </span>
            <span>
              <b className="font-medium text-fg">{fmtNum(m.carbs)}</b>g C
            </span>
            <span>
              <b className="font-medium text-fg">{fmtNum(m.fat)}</b>g F
            </span>
          </div>
          <p className="mt-1 text-[11px] text-faint">{m.meals ? plural(m.meals, "item") + " logged" : "No meals logged today"}</p>
        </ModuleCard>
        <ModuleCard module="fitness" title="Fitness" href="/fitness">
          <div className="flex items-baseline gap-1">
            <span className="text-xl font-semibold tabular-nums">{week.workouts}</span>
            <span className="text-[12px] text-faint">{plural(week.workouts, "workout")} this week</span>
          </div>
          <p className="mt-2 text-[12px] text-muted">{m.workouts ? `Trained today · ${formatDuration(m.activeMin) || "no duration"}` : restDay ? "Rest day — no training scheduled" : "No workout yet today"}</p>
          <p className="mt-1 text-[11px] text-faint">Streak {fitness.current} · best {fitness.longest}</p>
        </ModuleCard>
        <ModuleCard module="dsa" title="DSA & CP" href="/dsa">
          <div className="flex items-baseline gap-1">
            <span className="text-xl font-semibold tabular-nums">{m.dsa}</span>
            <span className="text-[12px] text-faint">solved today · {week.dsa} this week</span>
          </div>
          <div className="mt-2 flex gap-3 text-[11.5px] text-muted">
            <span>LC {m.leetcode}</span>
            <span>CF {m.codeforces}</span>
            <span>{m.revisions} revised</span>
          </div>
          <p className="mt-1 text-[11px] text-faint">Streak {dsaStreak.current} · best {dsaStreak.longest}</p>
        </ModuleCard>
        <ModuleCard module="habits" title="Habits" href="/habits">
          <div className="flex items-baseline gap-1">
            <span className="text-xl font-semibold tabular-nums">
              {m.habitsDone}/{m.habitsScheduled}
            </span>
            <span className="text-[12px] text-faint">scheduled today</span>
          </div>
          {m.habitsScheduled > 0 && <Progress value={m.habitsDone / m.habitsScheduled} color={MODULES.habits.color} className="mt-1.5" />}
          <div className="mt-2 flex gap-3 text-[11.5px] text-muted">
            <span>{m.journalEntries ? `${plural(m.journalEntries, "journal entry", "journal entries")}` : "No journal yet"}</span>
            <span>{m.reflection ? "Reflected ✓" : ""}</span>
          </div>
          <p className="mt-1 text-[11px] text-faint">
            Study {formatDuration(m.studyMin) || "0m"} · Projects {formatDuration(m.projectMin) || "0m"}
          </p>
        </ModuleCard>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card className="p-4">
          <CardHeader title="Today" description="Everything you logged today, in order" className="mb-2 p-0" action={<Link href="/timeline" className="text-[12px] text-muted hover:text-fg">Full timeline →</Link>} />
          <TimelineList items={timeline} groupByDay={false} empty={<EmptyState icon={<Clock />} title="Nothing logged today yet" description="Use Quick Add (⌘K) — entries show up here instantly." />} />
        </Card>
        <div className="flex flex-col gap-4">
          <Card className="p-4">
            <CardHeader title="This week's goals" icon={<Target className="size-4" />} className="mb-2 p-0" />
            {weekly.length ? (
              <ul className="flex flex-col gap-2.5">
                {weekly.map((g) => (
                  <li key={g.goalId}>
                    <div className="mb-1 flex justify-between text-[12.5px]">
                      <span>{g.label}</span>
                      <span className="tabular-nums text-muted">
                        {fmtNum(g.actual ?? 0, 0)} / {g.target} {g.unit}
                      </span>
                    </div>
                    <Progress value={g.progress} color={g.status === "met" ? "var(--success)" : "var(--accent)"} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[12.5px] text-muted">No weekly goals configured.</p>
            )}
          </Card>
          <Card className="p-4">
            <CardHeader title="Coming up" icon={<CalendarClock className="size-4" />} className="mb-2 p-0" />
            {!revisionsDue.length && !deadlines.length ? (
              <p className="text-[12.5px] text-muted">No revisions due and no upcoming deadlines.</p>
            ) : (
              <ul className="flex flex-col gap-1.5 text-[12.5px]">
                {revisionsDue.map((p) => (
                  <li key={p.id} className="flex items-center gap-2">
                    <RotateCcw className="size-3.5 shrink-0" style={{ color: MODULES.dsa.color }} />
                    <Link href={`/dsa?problem=${p.id}`} className="min-w-0 flex-1 truncate hover:underline">
                      Revise {p.name}
                    </Link>
                    <span className={`shrink-0 text-[11px] ${p.nextRevisionDate! < today ? "text-danger" : "text-faint"}`}>{p.nextRevisionDate! < today ? "overdue" : p.nextRevisionDate === today ? "today" : formatDay(p.nextRevisionDate!)}</span>
                  </li>
                ))}
                {deadlines.map((a) => (
                  <li key={a.id} className="flex items-center gap-2">
                    <span className="size-2 shrink-0 rounded-sm" style={{ background: a.subject.color }} />
                    <Link href="/college" className="min-w-0 flex-1 truncate hover:underline">
                      {a.title} <span className="text-faint">· {a.subject.name}</span>
                    </Link>
                    <span className="shrink-0 text-[11px] text-faint">{a.dueDate === today ? "today" : `in ${plural(diffDays(a.dueDate!, today), "day")}`}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card className="p-4">
            <CardHeader title="Achievements" className="mb-1 p-0" action={<Link href="/achievements" className="text-[12px] text-muted hover:text-fg">All →</Link>} />
            <p className="text-[12.5px] text-muted">
              {achievements.earned.length ? `${achievements.earned.length} unlocked from your records.` : "None unlocked yet — they unlock automatically from real records."}
            </p>
          </Card>
        </div>
      </div>

      <Card className="p-4">
        <CardHeader title="Consistency" description="Activities per day · last 22 weeks" className="mb-3 p-0" action={<Link href="/heatmap" className="text-[12px] text-muted hover:text-fg">Heatmap →</Link>} />
        <Heatmap cells={heatCells} from={heatFrom} to={today} today={today} weekStartsOn={user.settings.weekStartsOn} />
      </Card>
    </div>
  );
}

function ModuleCard({ module, title, href, children }: { module: keyof typeof MODULES; title: string; href: string; children: React.ReactNode }) {
  const mod = MODULES[module];
  return (
    <Link href={href} className="group block">
      <Card className="h-full p-4 transition-colors group-hover:border-border-strong">
        <div className="mb-2 flex items-center gap-2">
          <span className="flex size-6 items-center justify-center rounded-md" style={{ background: `${mod.color}1f`, color: mod.color }}>
            <Icon name={mod.icon} className="size-3.5" />
          </span>
          <span className="text-[12.5px] font-medium">{title}</span>
          <ArrowRight className="ml-auto size-3.5 text-faint opacity-0 transition-opacity group-hover:opacity-100" />
        </div>
        {children}
      </Card>
    </Link>
  );
}
