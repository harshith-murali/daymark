import type { Metadata } from "next";
import { Dumbbell, Medal } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getLookups } from "@/lib/actions/lookups";
import { loadHistory, rangeTotals } from "@/lib/queries/history";
import { getStreaks } from "@/lib/queries/insights";
import { getTimeline } from "@/lib/queries/timeline";
import { addDays, formatDay, formatDuration, startOfMonth, startOfWeek } from "@/lib/time";
import { MODULES, WORKOUT_LABEL } from "@/lib/constants";
import { Card, CardHeader, EmptyState, ModuleIcon, PageHeader, Stat } from "@/components/ui/misc";
import { LogCard } from "@/components/app/inline-log";
import { TimelineList } from "@/components/app/timeline";
import { Chart, BarList } from "@/components/app/charts";
import { ExercisePicker } from "./exercise-picker";
import { fmtNum, plural } from "@/lib/utils";

export const metadata: Metadata = { title: "Fitness" };

/** Epley estimate; only used for display alongside the actual heaviest set. */
const e1rm = (w: number, r: number) => (r <= 1 ? w : w * (1 + r / 30));

export default async function FitnessPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const h = await loadHistory(user);
  const today = h.today;
  const color = MODULES.fitness.color;
  const ws = startOfWeek(today, user.settings.weekStartsOn);
  const [lookups, streaks, recent, sets, cardio] = await Promise.all([
    getLookups(),
    getStreaks(user, h),
    getTimeline(user, { from: addDays(today, -59), to: today, types: ["WORKOUT"], take: 40 }),
    db.workoutSet.findMany({
      where: { workout: { userId: user.id } },
      select: { reps: true, weightKg: true, durationSec: true, exercise: { select: { id: true, name: true } }, workout: { select: { activity: { select: { localDate: true } } } } },
    }),
    db.workout.findMany({ where: { userId: user.id, kind: { not: "STRENGTH" }, activity: { localDate: { gte: addDays(today, -89) } } }, select: { kind: true, distanceKm: true, steps: true, activity: { select: { durationMin: true } } } }),
  ]);
  const week = rangeTotals(h, ws, today);
  const month = rangeTotals(h, startOfMonth(today), today);
  const streak = streaks.core.find((s) => s.key === "fitness")!;

  // Personal records & per-exercise progression, from actual sets.
  type Ex = { id: string; name: string; best: number; bestReps: number; bestDate: string; e1rm: number; sets: number; sessions: Map<string, { top: number; volume: number }> };
  const ex = new Map<string, Ex>();
  const weeklyVolume = new Map<string, number>();
  for (const s of sets) {
    const date = s.workout.activity.localDate;
    if (date > today) continue;
    const e = ex.get(s.exercise.id) ?? { id: s.exercise.id, name: s.exercise.name, best: 0, bestReps: 0, bestDate: date, e1rm: 0, sets: 0, sessions: new Map() };
    e.sets++;
    const w = s.weightKg ?? 0;
    const r = s.reps ?? 0;
    if (w > e.best || (w === e.best && r > e.bestReps)) Object.assign(e, { best: w, bestReps: r, bestDate: date });
    if (w && r) e.e1rm = Math.max(e.e1rm, e1rm(w, r));
    const sess = e.sessions.get(date) ?? { top: 0, volume: 0 };
    sess.top = Math.max(sess.top, w);
    sess.volume += w * r;
    e.sessions.set(date, sess);
    ex.set(e.id, e);
    const wk = startOfWeek(date, user.settings.weekStartsOn);
    weeklyVolume.set(wk, (weeklyVolume.get(wk) ?? 0) + w * r);
  }
  const exercises = [...ex.values()].sort((a, b) => b.sets - a.sets);
  const prs = exercises.filter((e) => e.best > 0).sort((a, b) => b.bestDate.localeCompare(a.bestDate));
  const selected = exercises.find((e) => e.id === sp.exercise) ?? exercises.find((e) => e.best > 0);
  const progression = selected ? [...selected.sessions.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([d, v]) => ({ day: d.slice(5), date: formatDay(d, { year: true }), top: v.top, volume: Math.round(v.volume) })) : [];
  const weeks = Array.from({ length: 12 }, (_, i) => addDays(startOfWeek(today, user.settings.weekStartsOn), -7 * (11 - i)));
  const volumeData = weeks.map((w) => ({ week: formatDay(w), volume: Math.round(weeklyVolume.get(w) ?? 0) }));
  const cardioByKind = new Map<string, { n: number; km: number; min: number }>();
  for (const c of cardio) {
    const v = cardioByKind.get(c.kind) ?? { n: 0, km: 0, min: 0 };
    v.n++;
    v.km += c.distanceKm ?? 0;
    v.min += c.activity.durationMin ?? 0;
    cardioByKind.set(c.kind, v);
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Fitness" description="Workouts, sets, personal records and progression." icon={<ModuleIcon color={color} size="lg"><Dumbbell /></ModuleIcon>} />
      <Card className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-5">
        <Stat label="This week" value={plural(week.workouts, "workout")} sub={`${formatDuration(week.activeMin) || "0m"} active`} color={color} />
        <Stat label="This month" value={plural(month.workouts, "workout")} sub={`${formatDuration(month.activeMin) || "0m"} active`} />
        <Stat label="Workout streak" value={plural(streak.current, "day")} sub={streak.scheduleNote ?? `Best ${streak.longest}`} />
        <Stat label="Volume · this week" value={`${fmtNum(weeklyVolume.get(ws) ?? 0)} kg`} sub="reps × weight" />
        <Stat label="Exercises tracked" value={exercises.length} sub={`${prs.length} with PRs`} />
      </Card>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_340px]">
        <div className="flex min-w-0 flex-col gap-4">
          <LogCard title="Log workout" k="workout" lookups={lookups} icon={<Dumbbell className="size-4" style={{ color }} />} />
          <Card className="p-4">
            <CardHeader title="Progression" description={selected ? `${selected.name} · heaviest set per session` : "Log strength sets to see progression"} className="mb-2 p-0" action={exercises.length > 0 && <ExercisePicker exercises={exercises.map((e) => ({ id: e.id, name: e.name }))} value={selected?.id ?? ""} />} />
            {progression.length ? <Chart data={progression} xKey="day" tooltipLabelKey="date" series={[{ key: "top", label: "Top set", color, kind: "line", unit: "kg" }]} height={200} /> : <EmptyState title="No weighted sets yet" />}
          </Card>
          <Card className="p-4">
            <CardHeader title="Weekly volume" description="Last 12 weeks · Σ reps × weight" className="mb-2 p-0" />
            <Chart data={volumeData} xKey="week" series={[{ key: "volume", label: "Volume", color: "var(--series-1)", unit: "kg" }]} height={180} />
          </Card>
          <Card className="p-3 md:p-4">
            <CardHeader title="Recent workouts" description="Last 60 days" className="mb-1 p-0 px-1" />
            <TimelineList items={recent} empty={<EmptyState icon={<Dumbbell />} title="No workouts logged yet" />} />
          </Card>
        </div>
        <div className="flex flex-col gap-4">
          <Card className="p-4">
            <CardHeader title="Personal records" icon={<Medal className="size-4 text-warning" />} className="mb-2 p-0" />
            {prs.length ? (
              <ul className="flex flex-col divide-y divide-border/60">
                {prs.slice(0, 12).map((e) => (
                  <li key={e.id} className="flex items-center gap-2 py-1.5 text-[12.5px]">
                    <span className="min-w-0 flex-1 truncate">{e.name}</span>
                    <span className="tabular-nums">
                      {fmtNum(e.best, 1)} kg × {e.bestReps}
                    </span>
                    <span className="w-14 text-right text-[11px] text-faint">{formatDay(e.bestDate)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[12.5px] text-muted">PRs appear once you log weighted sets.</p>
            )}
            {prs.length > 0 && <p className="mt-2 text-[11px] text-faint">Heaviest logged set per exercise. Estimated 1RM (Epley) is shown in the exercise list.</p>}
          </Card>
          <Card className="p-4">
            <CardHeader title="Exercises" className="mb-3 p-0" />
            <BarList items={exercises.slice(0, 10).map((e) => ({ label: e.name, value: e.sets, sub: e.e1rm ? `e1RM ${fmtNum(e.e1rm)} kg` : undefined }))} unit="sets" color={color} empty="No exercises yet" />
          </Card>
          <Card className="p-4">
            <CardHeader title="Cardio & other" description="Last 90 days" className="mb-2 p-0" />
            {cardioByKind.size ? (
              <ul className="flex flex-col gap-1.5 text-[12.5px]">
                {[...cardioByKind.entries()].map(([k, v]) => (
                  <li key={k} className="flex justify-between">
                    <span>{WORKOUT_LABEL[k as keyof typeof WORKOUT_LABEL]}</span>
                    <span className="tabular-nums text-muted">
                      {v.n}× {v.km ? `· ${fmtNum(v.km, 1)} km` : ""} {v.min ? `· ${formatDuration(v.min)}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[12.5px] text-muted">No cardio, walks or sports logged.</p>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
