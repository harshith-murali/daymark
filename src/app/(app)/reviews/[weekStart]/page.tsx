import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ArrowDownRight, ArrowLeft, ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getWeeklyReview } from "@/lib/queries/reviews";
import { addDays, dayOfWeek, formatDay, isDateStr, startOfWeek, todayIn } from "@/lib/time";
import { Card, CardHeader, PageHeader } from "@/components/ui/misc";
import { BarList } from "@/components/app/charts";
import { ReviewNarrative } from "./narrative";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Weekly Review" };

export default async function ReviewPage({ params }: { params: Promise<{ weekStart: string }> }) {
  const { weekStart } = await params;
  const user = await requireUser();
  const today = todayIn(user.timezone);
  if (!isDateStr(weekStart) || weekStart > today || dayOfWeek(weekStart) !== user.settings.weekStartsOn % 7) {
    if (isDateStr(weekStart) && weekStart <= today) redirect(`/reviews/${startOfWeek(weekStart, user.settings.weekStartsOn)}`);
    notFound();
  }
  const { stats, stored } = await getWeeklyReview(user, weekStart);
  const c = stats.current;
  const p = stats.previous;
  const next = addDays(weekStart, 7);

  const tiles: [string, number | string | null, number | string | null][] = [
    ["Activities", c.activities, p.activities],
    ["Focused hours", c.productiveHours, p.productiveHours],
    ["Active days", `${c.activeDays}/${c.days}`, `${p.activeDays}/${p.days}`],
    ["Avg score", c.avgScore, p.avgScore],
    ["DSA solved", c.dsa, p.dsa],
    ["Revisions", c.revisions, p.revisions],
    ["Contests", c.contests, p.contests],
    ["Workouts", c.workouts, p.workouts],
    ["Study hours", c.studyHours, p.studyHours],
    ["Classes", c.lectures, p.lectures],
    ["Project hours", c.projectHours, p.projectHours],
    ["Journal entries", c.journalEntries, p.journalEntries],
    ["Habit check-ins", c.habitsScheduled ? `${c.habitsDone}/${c.habitsScheduled}` : c.habitsDone, p.habitsScheduled ? `${p.habitsDone}/${p.habitsScheduled}` : p.habitsDone],
    ["Avg calories", c.avgCalories, p.avgCalories],
    ["Avg protein (g)", c.avgProtein, p.avgProtein],
    ["Meal-logged days", c.mealDays, p.mealDays],
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={`Week of ${formatDay(weekStart, { year: true })}`}
        description={`${formatDay(weekStart, { weekday: true })} – ${formatDay(stats.weekEnd, { weekday: true, year: true })}${stats.complete ? "" : " · in progress"}`}
        actions={
          <div className="flex items-center gap-1">
            <Link href="/reviews" className="mr-2 inline-flex items-center gap-1 text-[12.5px] text-muted hover:text-fg">
              <ArrowLeft className="size-3.5" /> All reviews
            </Link>
            <Link href={`/reviews/${addDays(weekStart, -7)}`} className="rounded-md p-1.5 text-muted hover:bg-hover hover:text-fg" aria-label="Previous week">
              <ChevronLeft className="size-4" />
            </Link>
            {next <= today ? (
              <Link href={`/reviews/${next}`} className="rounded-md p-1.5 text-muted hover:bg-hover hover:text-fg" aria-label="Next week">
                <ChevronRight className="size-4" />
              </Link>
            ) : (
              <span className="p-1.5 text-faint/40">
                <ChevronRight className="size-4" />
              </span>
            )}
          </div>
        }
      />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.2fr_1fr]">
        <div className="flex flex-col gap-4">
          <Card className="p-4">
            <CardHeader title="By the numbers" description="This week vs the previous week · computed from your records" className="mb-3 p-0" />
            <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
              {tiles.map(([label, a, b]) => {
                const na = typeof a === "number" ? a : null;
                const nb = typeof b === "number" ? b : null;
                const up = na !== null && nb !== null && na > nb;
                const down = na !== null && nb !== null && na < nb;
                return (
                  <div key={label}>
                    <div className="text-[11px] text-faint">{label}</div>
                    <div className="text-[15px] font-semibold tabular-nums">{a ?? "—"}</div>
                    <div className={cn("flex items-center gap-0.5 text-[10.5px]", label.startsWith("Avg calories") ? "text-faint" : up ? "text-success" : down ? "text-danger" : "text-faint")}>
                      {up && <ArrowUpRight className="size-3" />}
                      {down && <ArrowDownRight className="size-3" />}
                      prev {b ?? "—"}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
          <Card className="p-4">
            <ReviewNarrative weekStart={weekStart} initial={stored?.narrative ?? null} model={stored?.aiModel ?? null} generatedAt={stored?.narrativeAt?.toISOString() ?? null} />
          </Card>
        </div>
        <div className="flex flex-col gap-4">
          <Card className="p-4">
            <CardHeader title="Highlights" className="mb-2 p-0" />
            {stats.highlights.length ? (
              <ul className="flex flex-col gap-1.5 text-[12.5px]">
                {stats.highlights.map((h) => (
                  <li key={h}>✦ {h}</li>
                ))}
              </ul>
            ) : (
              <p className="text-[12.5px] text-muted">No standout records this week.</p>
            )}
            <div className="mt-3 grid grid-cols-2 gap-3 border-t border-border pt-3 text-[12px]">
              <div>
                <div className="text-faint">Most consistent</div>
                <div className="font-medium">{stats.mostConsistent ? `${stats.mostConsistent.label} (${stats.mostConsistent.days}d)` : "—"}</div>
              </div>
              <div>
                <div className="text-faint">Most neglected</div>
                <div className="font-medium">{stats.mostNeglected ? `${stats.mostNeglected.label} (${stats.mostNeglected.days}d)` : "—"}</div>
              </div>
            </div>
          </Card>
          <Card className="p-4">
            <CardHeader title="Suggested priorities" description="Rule-based from this week's numbers" className="mb-2 p-0" />
            <ul className="list-disc space-y-1 pl-4 text-[12.5px]">
              {stats.priorities.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </Card>
          {Object.keys(stats.topics).length > 0 && (
            <Card className="p-4">
              <CardHeader title="DSA topics" className="mb-3 p-0" />
              <BarList items={Object.entries(stats.topics).sort((a, b) => b[1] - a[1]).map(([t, n]) => ({ label: t, value: n }))} />
            </Card>
          )}
          {Object.keys(stats.projectsHours).length > 0 && (
            <Card className="p-4">
              <CardHeader title="Project time" className="mb-3 p-0" />
              <BarList items={Object.entries(stats.projectsHours).map(([t, n]) => ({ label: t, value: n }))} unit="h" />
            </Card>
          )}
          {(stats.userWins.length > 0 || stats.userChallenges.length > 0) && (
            <Card className="p-4">
              <CardHeader title="From your reflections" className="mb-2 p-0" />
              {stats.userWins.map((w) => (
                <p key={w.date} className="text-[12.5px]">
                  <span className="text-faint">{formatDay(w.date)} win:</span> {w.text}
                </p>
              ))}
              {stats.userChallenges.map((w) => (
                <p key={`c${w.date}`} className="mt-1 text-[12.5px]">
                  <span className="text-faint">{formatDay(w.date)} challenge:</span> {w.text}
                </p>
              ))}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
