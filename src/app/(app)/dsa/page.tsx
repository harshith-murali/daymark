import type { Metadata } from "next";
import { Binary, RotateCcw } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getLookups } from "@/lib/actions/lookups";
import { getProblems } from "@/lib/queries/problems";
import { loadHistory, rangeTotals } from "@/lib/queries/history";
import { getStreaks } from "@/lib/queries/insights";
import { addDays, formatDay, startOfWeek } from "@/lib/time";
import { MODULES, PLATFORM_LABEL } from "@/lib/constants";
import { Card, CardHeader, ModuleIcon, PageHeader, Stat } from "@/components/ui/misc";
import { LogCard } from "@/components/app/inline-log";
import { ProblemTable } from "@/components/app/problems";
import { BarList, Chart } from "@/components/app/charts";
import { RevisionQueue } from "./revision-queue";
import { fmtNum, plural } from "@/lib/utils";

export const metadata: Metadata = { title: "DSA" };

export default async function DsaPage() {
  const user = await requireUser();
  const h = await loadHistory(user);
  const today = h.today;
  const color = MODULES.dsa.color;
  const [lookups, problems, streaks] = await Promise.all([getLookups(), getProblems(user), getStreaks(user, h)]);
  const solved = problems.filter((p) => p.status === "SOLVED" && p.date <= today);
  const byDiff = { EASY: 0, MEDIUM: 0, HARD: 0 } as Record<string, number>;
  const timeByDiff: Record<string, number[]> = { EASY: [], MEDIUM: [], HARD: [] };
  const topics = new Map<string, number>();
  const platforms = new Map<string, number>();
  for (const p of solved) {
    if (p.difficulty) {
      byDiff[p.difficulty]++;
      if (p.timeTakenMin) timeByDiff[p.difficulty].push(p.timeTakenMin);
    }
    for (const t of p.topics) topics.set(t, (topics.get(t) ?? 0) + 1);
    platforms.set(p.platform, (platforms.get(p.platform) ?? 0) + 1);
  }
  const ws = startOfWeek(today, user.settings.weekStartsOn);
  const week = rangeTotals(h, ws, today);
  const month = rangeTotals(h, addDays(today, -29), today);
  const streak = streaks.core.find((s) => s.key === "dsa")!;
  const due = problems.filter((p) => p.revisionStatus === "SCHEDULED" && p.nextRevisionDate && p.nextRevisionDate <= addDays(today, 3)).sort((a, b) => a.nextRevisionDate!.localeCompare(b.nextRevisionDate!));
  const weeks = Array.from({ length: 12 }, (_, i) => addDays(ws, -7 * (11 - i)));
  const weekly = weeks.map((w) => {
    const t = rangeTotals(h, w, addDays(w, 6) < today ? addDays(w, 6) : today);
    return { week: formatDay(w), solved: t.dsa, revisions: t.revisions };
  });
  const avg = (a: number[]) => (a.length ? Math.round(a.reduce((s, x) => s + x, 0) / a.length) : null);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="DSA" description="Every problem across platforms, with topics, revisions and spaced repetition." icon={<ModuleIcon color={color} size="lg"><Binary /></ModuleIcon>} />
      <Card className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Solved (tracked)" value={fmtNum(solved.length)} sub={`${problems.length - solved.length} attempted / revisit`} color={color} />
        <Stat label="This week" value={week.dsa} sub={`${week.revisions} revisions`} />
        <Stat label="Last 30 days" value={month.dsa} sub={`${(month.dsa / 30).toFixed(1)} / day`} />
        <Stat label="Streak" value={plural(streak.current, "day")} sub={`Best ${streak.longest}`} />
        <Stat label="Easy · Med · Hard" value={`${byDiff.EASY} · ${byDiff.MEDIUM} · ${byDiff.HARD}`} sub="by difficulty" />
        <Stat label="Revisions due" value={due.filter((p) => p.nextRevisionDate! <= today).length} sub={`${due.length} in next 3 days`} />
      </Card>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_320px]">
        <div className="flex min-w-0 flex-col gap-4">
          <LogCard title="Log a problem" k="dsa" lookups={lookups} icon={<Binary className="size-4" style={{ color }} />} />
          <Card className="p-4">
            <ProblemTable problems={problems} today={today} />
          </Card>
          <Card className="p-4">
            <CardHeader title="Weekly progress" description="Problems solved and revisions · last 12 weeks" className="mb-2 p-0" />
            <Chart data={weekly} xKey="week" series={[{ key: "solved", label: "Solved", color: "var(--series-1)" }, { key: "revisions", label: "Revisions", color: "var(--series-2)" }]} height={200} />
          </Card>
        </div>
        <div className="flex flex-col gap-4">
          <Card className="p-4">
            <CardHeader title="Revision queue" icon={<RotateCcw className="size-4" style={{ color }} />} description="Spaced repetition: 1 → 3 → 7 → 14 → 30 → 60 days" className="mb-2 p-0" />
            <RevisionQueue items={due.map((p) => ({ id: p.id, name: p.name, next: p.nextRevisionDate!, count: p.revisionCount }))} today={today} />
          </Card>
          <Card className="p-4">
            <CardHeader title="Topics" description="Solved problems per topic" className="mb-3 p-0" />
            <BarList items={[...topics.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([t, n]) => ({ label: t, value: n }))} color={color} empty="Tag problems with topics to see coverage" />
          </Card>
          <Card className="p-4">
            <CardHeader title="Platforms & speed" className="mb-3 p-0" />
            <BarList items={[...platforms.entries()].sort((a, b) => b[1] - a[1]).map(([p, n]) => ({ label: PLATFORM_LABEL[p as keyof typeof PLATFORM_LABEL], value: n }))} color={color} empty="No solved problems yet" />
            <div className="mt-3 grid grid-cols-3 gap-2 border-t border-border pt-3 text-[11.5px]">
              {(["EASY", "MEDIUM", "HARD"] as const).map((d) => (
                <div key={d}>
                  <div className="text-faint">{d[0] + d.slice(1).toLowerCase()} avg</div>
                  <div className="font-medium tabular-nums">{avg(timeByDiff[d]) !== null ? `${avg(timeByDiff[d])} min` : "—"}</div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
