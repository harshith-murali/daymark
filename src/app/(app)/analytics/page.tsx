import type { Metadata } from "next";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { loadHistory, rangeDays } from "@/lib/queries/history";
import { scoreHistory, scorecardFor } from "@/lib/queries/insights";
import { sumMetrics, type DayMetrics } from "@/lib/engine/metrics";
import { addDays, diffDays, formatDay, isDateStr, shortDay, startOfWeek } from "@/lib/time";
import { ACTIVITY_META, MODULES, type ActivityTypeKey } from "@/lib/constants";
import { Card, CardHeader, PageHeader } from "@/components/ui/misc";
import { Chart, BarList } from "@/components/app/charts";
import { Scorecard } from "@/components/app/scorecard";
import { RangeControls } from "./range-controls";
import { cn, fmtNum } from "@/lib/utils";

export const metadata: Metadata = { title: "Analytics" };

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const h = await loadHistory(user);
  const today = h.today;
  const preset = ["7", "30", "90", "365"].includes(sp.range ?? "") ? Number(sp.range) : 30;
  const custom = isDateStr(sp.from) && isDateStr(sp.to) && sp.from <= sp.to;
  const to = custom ? (sp.to! > today ? today : sp.to!) : today;
  const from = custom ? sp.from! : addDays(today, -(preset - 1));
  const days = diffDays(to, from) + 1;
  const prevTo = addDays(from, -1);
  const prevFrom = addDays(prevTo, -(days - 1));
  const effFrom = from < h.firstDate ? h.firstDate : from;
  const cur = rangeDays(h, effFrom, to);
  const prev = prevTo >= h.firstDate ? rangeDays(h, prevFrom < h.firstDate ? h.firstDate : prevFrom, prevTo) : [];
  const t = sumMetrics(cur);
  const p = sumMetrics(prev);
  const scores = scoreHistory(h, effFrom, to);
  const prevScores = prev.length ? scoreHistory(h, prev[0].date, prevTo) : [];
  const avgScore = (list: { score: number | null; date: string }[]) => {
    const s = list.filter((x) => x.score !== null && x.date !== today);
    return s.length ? Math.round(s.reduce((a, x) => a + x.score!, 0) / s.length) : null;
  };
  const logged = (list: DayMetrics[]) => list.filter((d) => d.meals > 0);
  const avgOf = (list: DayMetrics[], k: "calories" | "protein") => (list.length ? list.reduce((s, d) => s + d[k], 0) / list.length : null);
  const weekly = days > 90;

  // Bucket by day, or by week for long ranges.
  type Bucket = { label: string; tip: string; focused: number; dsa: number; score: number | null; calories: number | null; habits: number | null; workouts: number };
  const buckets: Bucket[] = [];
  if (!weekly) {
    cur.forEach((d, i) =>
      buckets.push({ label: days <= 14 ? shortDay(d.date) : d.date.slice(5), tip: formatDay(d.date, { weekday: true, year: true }), focused: Math.round((d.productiveMin / 60) * 10) / 10, dsa: d.dsa, score: scores[i]?.score ?? null, calories: d.meals ? Math.round(d.calories) : null, habits: d.habitsScheduled ? Math.round((d.habitsDone / d.habitsScheduled) * 100) : null, workouts: d.workouts }),
    );
  } else {
    const map = new Map<string, DayMetrics[]>();
    for (const d of cur) {
      const w = startOfWeek(d.date, user.settings.weekStartsOn);
      map.set(w, [...(map.get(w) ?? []), d]);
    }
    for (const [w, list] of map) {
      const s = sumMetrics(list);
      const sc = scores.filter((x) => x.date >= w && x.date <= addDays(w, 6));
      const ml = logged(list);
      buckets.push({ label: formatDay(w), tip: `Week of ${formatDay(w, { year: true })}`, focused: Math.round((s.productiveMin / 60) * 10) / 10, dsa: s.dsa, score: avgScore(sc), calories: ml.length ? Math.round(avgOf(ml, "calories")!) : null, habits: s.habitsScheduled ? Math.round((s.habitsDone / s.habitsScheduled) * 100) : null, workouts: s.workouts });
    }
  }
  const byType = Object.entries(t.minutesByType)
    .filter(([, v]) => (v ?? 0) > 0)
    .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
    .map(([k, v]) => ({ label: ACTIVITY_META[k as ActivityTypeKey].label, value: Math.round(((v ?? 0) / 60) * 10) / 10, color: MODULES[ACTIVITY_META[k as ActivityTypeKey].module].color }));
  const countsByType = Object.entries(t.countByType)
    .filter(([, v]) => (v ?? 0) > 0)
    .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
    .map(([k, v]) => ({ label: ACTIVITY_META[k as ActivityTypeKey].label, value: v ?? 0, color: MODULES[ACTIVITY_META[k as ActivityTypeKey].module].color }));
  const sel = isDateStr(sp.day) && sp.day <= today ? sp.day : today;
  const unit = weekly ? "per week" : "per day";

  const kpis = [
    { label: "Activities", a: t.activities, b: p.activities },
    { label: "Focused hours", a: t.productiveMin / 60, b: p.productiveMin / 60, d: 1 },
    { label: "Avg score", a: avgScore(scores), b: avgScore(prevScores) },
    { label: "DSA solved", a: t.dsa, b: p.dsa },
    { label: "Workouts", a: t.workouts, b: p.workouts },
    { label: "Study hours", a: t.studyMin / 60, b: p.studyMin / 60, d: 1 },
    { label: "Project hours", a: t.projectMin / 60, b: p.projectMin / 60, d: 1 },
    { label: "Journal entries", a: t.journalEntries, b: p.journalEntries },
    { label: "Avg calories", a: avgOf(logged(cur), "calories"), b: avgOf(logged(prev), "calories"), note: `${logged(cur).length} logged days`, neutral: true },
    { label: "Avg protein (g)", a: avgOf(logged(cur), "protein"), b: avgOf(logged(prev), "protein") },
    { label: "Active days", a: cur.filter((d) => d.activities > 0).length, b: prev.filter((d) => d.activities > 0).length, note: `of ${cur.length}` },
    { label: "Habit completion", a: t.habitsScheduled ? (t.habitsDone / t.habitsScheduled) * 100 : null, b: p.habitsScheduled ? (p.habitsDone / p.habitsScheduled) * 100 : null, suffix: "%" },
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Analytics" description={`${formatDay(from, { year: true })} – ${formatDay(to, { year: true })} · compared with the previous ${days} days`} />
      <RangeControls range={custom ? "custom" : String(preset)} from={from} to={to} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {kpis.map((k) => (
          <Card key={k.label} className="p-3">
            <div className="text-[11.5px] text-faint">{k.label}</div>
            <div className="mt-0.5 text-lg font-semibold tabular-nums">
              {k.a === null ? "—" : fmtNum(k.a, k.d ?? 0)}
              {k.a !== null && k.suffix}
            </div>
            <Delta a={k.a} b={prev.length ? k.b : null} neutral={k.neutral} note={k.note} />
          </Card>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <CardHeader title="Focused time" description={`Hours ${unit} on DSA, college, projects and productive categories`} className="mb-2 p-0" />
          <Chart data={buckets} xKey="label" tooltipLabelKey="tip" series={[{ key: "focused", label: "Focused", color: "var(--series-1)", unit: "h" }]} height={200} />
        </Card>
        <Card className="p-4" id="score">
          <CardHeader title="Daily score" description={weekly ? "Weekly average of daily scores" : "Rest days without scheduled goals are blank"} className="mb-2 p-0" />
          <Chart data={buckets} xKey="label" tooltipLabelKey="tip" series={[{ key: "score", label: "Score", color: "var(--series-1)", kind: "area" }]} height={200} yMax={100} />
        </Card>
        <Card className="p-4">
          <CardHeader title="DSA problems solved" description={unit} className="mb-2 p-0" />
          <Chart data={buckets} xKey="label" tooltipLabelKey="tip" series={[{ key: "dsa", label: "Solved", color: MODULES.dsa.color }]} height={180} />
        </Card>
        <Card className="p-4">
          <CardHeader title="Calories" description={weekly ? "Average of logged days per week" : "Days without meals are left blank"} className="mb-2 p-0" />
          <Chart data={buckets} xKey="label" tooltipLabelKey="tip" series={[{ key: "calories", label: "Calories", color: MODULES.nutrition.color, kind: "line", unit: "kcal" }]} target={h.goals.find((g) => g.enabled && g.metric === "CALORIES")?.target} height={180} />
        </Card>
        <Card className="p-4">
          <CardHeader title="Where time went" description="Hours by activity type" className="mb-3 p-0" />
          <BarList items={byType} unit="h" empty="No timed activities in this range" />
        </Card>
        <Card className="p-4">
          <CardHeader title="Records by type" className="mb-3 p-0" />
          <BarList items={countsByType} empty="Nothing logged in this range" />
        </Card>
        <Card className="p-4 lg:col-span-2">
          <CardHeader title={`Scorecard · ${formatDay(sel, { weekday: true, year: true })}`} description="Pick any day with ?day=YYYY-MM-DD or from the calendar" className="mb-3 p-0" />
          <Scorecard day={scorecardFor(h, sel)} />
        </Card>
      </div>
    </div>
  );
}

function Delta({ a, b, neutral, note }: { a: number | null; b: number | null; neutral?: boolean; note?: string }) {
  if (a === null || b === null || b === 0) return <div className="text-[11px] text-faint">{note ?? (b === 0 && a ? "new" : "no prior data")}</div>;
  const ch = (a - b) / Math.abs(b);
  const flat = Math.abs(ch) < 0.02;
  const Icon = flat ? Minus : ch > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <div className={cn("flex items-center gap-0.5 text-[11px]", neutral || flat ? "text-faint" : ch > 0 ? "text-success" : "text-danger")}>
      <Icon className="size-3" />
      {Math.abs(Math.round(ch * 100))}% {note ? <span className="ml-1 text-faint">· {note}</span> : <span className="text-faint">vs prev</span>}
    </div>
  );
}
