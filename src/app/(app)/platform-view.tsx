import { Code, Info, Trophy } from "lucide-react";
import type { CurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getLookups } from "@/lib/actions/lookups";
import { getProblems } from "@/lib/queries/problems";
import { getTimeline } from "@/lib/queries/timeline";
import { loadHistory, rangeDays, rangeTotals } from "@/lib/queries/history";
import { getStreaks } from "@/lib/queries/insights";
import { addDays, formatDay, startOfWeek } from "@/lib/time";
import { MODULES } from "@/lib/constants";
import { Card, CardHeader, EmptyState, ModuleIcon, PageHeader, Stat } from "@/components/ui/misc";
import { LogCard } from "@/components/app/inline-log";
import { ProblemTable } from "@/components/app/problems";
import { TimelineList } from "@/components/app/timeline";
import { Chart } from "@/components/app/charts";
import { Heatmap } from "@/components/app/heatmap";
import { PlatformActions } from "./platform-actions";
import { fmtNum, plural } from "@/lib/utils";

/** Shared page for LeetCode and Codeforces. All data is manual or from the official Codeforces API. */
export async function PlatformView({ user, platform }: { user: CurrentUser; platform: "LEETCODE" | "CODEFORCES" }) {
  const key = platform === "LEETCODE" ? "leetcode" : "codeforces";
  const color = MODULES[key].color;
  const label = MODULES[key].label;
  const h = await loadHistory(user);
  const today = h.today;
  const [lookups, problems, contests, contestRows, profile, streaks] = await Promise.all([
    getLookups(),
    getProblems(user, { platform }),
    getTimeline(user, { from: "2000-01-01", to: today, types: ["CONTEST"], take: 500 }).then((r) => r.filter((i) => i.module === key)),
    db.contest.findMany({ where: { userId: user.id, platform }, include: { activity: { select: { localDate: true } } }, orderBy: { activity: { occurredAt: "asc" } } }),
    db.platformProfile.findUnique({ where: { userId_platform: { userId: user.id, platform } } }),
    getStreaks(user, h),
  ]);
  const solved = problems.filter((p) => p.status === "SOLVED" && p.date <= today);
  const diff = { EASY: 0, MEDIUM: 0, HARD: 0 } as Record<string, number>;
  solved.forEach((p) => p.difficulty && diff[p.difficulty]++);
  const baselineTotal = (profile?.baselineSolved ?? 0) || (profile ? profile.baselineEasy + profile.baselineMedium + profile.baselineHard : 0);
  const rated = contestRows.filter((c) => c.newRating != null);
  const current = rated.at(-1)?.newRating ?? null;
  const max = rated.length ? Math.max(...rated.map((c) => c.newRating!)) : null;
  const ratingData = rated.map((c) => ({ day: c.activity.localDate.slice(2, 7), date: `${c.name} · ${formatDay(c.activity.localDate, { year: true })}`, rating: c.newRating }));
  const streak = streaks.core.find((s) => s.key === key)!;
  const week = rangeTotals(h, startOfWeek(today, user.settings.weekStartsOn), today);
  const heatFrom = addDays(today, -364);
  const heat = rangeDays(h, heatFrom, today).map((d) => ({ date: d.date, value: d.modules[key] ?? 0, label: `${d.modules[key] ?? 0} ${label} records` }));
  const ratingBuckets = new Map<number, number>();
  if (platform === "CODEFORCES") for (const p of solved) if (p.rating) ratingBuckets.set(p.rating, (ratingBuckets.get(p.rating) ?? 0) + 1);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={label}
        description={
          platform === "LEETCODE"
            ? profile?.sourceRepo
              ? `Auto-tracked from your LeetHub repo (github.com/${profile.sourceRepo}) plus anything you log by hand.`
              : "Connect your LeetHub GitHub repo in Profile to auto-track every accepted submission, or log problems by hand."
            : profile?.handle
              ? `Auto-tracked from the official Codeforces API (@${profile.handle}) plus anything you log by hand.`
              : "Add your handle in Profile to auto-import solved problems and rated contests from the official Codeforces API."
        }
        icon={<ModuleIcon color={color} size="lg">{platform === "LEETCODE" ? <Code /> : <Trophy />}</ModuleIcon>}
        actions={<PlatformActions platform={platform} profile={profile ? { handle: profile.handle, baselineEasy: profile.baselineEasy, baselineMedium: profile.baselineMedium, baselineHard: profile.baselineHard, baselineSolved: profile.baselineSolved, globalRanking: profile.globalRanking, lastSyncedAt: profile.lastSyncedAt?.toISOString() ?? null, sourceRepo: profile.sourceRepo } : null} lastRating={current} />}
      />
      <Card className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label={profile?.handle ? `@${profile.handle}` : "Profile"} value={fmtNum(solved.length + baselineTotal)} sub={baselineTotal ? `${solved.length} tracked + ${baselineTotal} baseline` : `${solved.length} tracked in Daymark`} color={color} />
        {platform === "LEETCODE" ? (
          <Stat label="Easy · Med · Hard" value={`${diff.EASY + (profile?.baselineEasy ?? 0)} · ${diff.MEDIUM + (profile?.baselineMedium ?? 0)} · ${diff.HARD + (profile?.baselineHard ?? 0)}`} sub="incl. baseline" />
        ) : (
          <Stat label="Avg problem rating" value={solved.filter((p) => p.rating).length ? Math.round(solved.filter((p) => p.rating).reduce((s, p) => s + p.rating!, 0) / solved.filter((p) => p.rating).length) : "—"} sub="tracked problems" />
        )}
        <Stat label="Contest rating" value={current ?? "—"} sub={max ? `Max ${max}` : "No rated contests"} />
        <Stat label="Contests" value={contestRows.length} sub={platform === "LEETCODE" && profile?.globalRanking ? `Global rank ${fmtNum(profile.globalRanking)}` : undefined} />
        <Stat label="This week" value={plural(week[key], "problem")} />
        <Stat label="Streak" value={plural(streak.current, "day")} sub={`Best ${streak.longest}`} />
      </Card>
      {profile?.lastSyncError && (
        <p className="-mt-2 flex items-center gap-1.5 text-[11.5px] text-amber-400">
          <Info className="size-3" /> {profile.lastSyncError} Daymark will retry automatically.
        </p>
      )}
      {baselineTotal > 0 && (
        <p className="-mt-2 flex items-center gap-1.5 text-[11.5px] text-faint">
          <Info className="size-3" /> Baseline counts are numbers you entered for problems solved before using Daymark. They never appear on your timeline, heatmap or streaks.
        </p>
      )}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_340px]">
        <div className="flex min-w-0 flex-col gap-4">
          <LogCard title={`Log a ${label} problem`} k={key} lookups={lookups} icon={platform === "LEETCODE" ? <Code className="size-4" style={{ color }} /> : <Trophy className="size-4" style={{ color }} />} />
          <Card className="p-4">
            <CardHeader title="Activity" description="Last 12 months" className="mb-3 p-0" />
            <Heatmap cells={heat} from={heatFrom} to={today} today={today} color={color} weekStartsOn={user.settings.weekStartsOn} unit={`${label} records`} />
          </Card>
          <Card className="p-4">
            <ProblemTable problems={problems} showPlatform={false} today={today} />
          </Card>
        </div>
        <div className="flex flex-col gap-4">
          <Card className="p-4">
            <CardHeader title="Rating" className="mb-2 p-0" />
            {ratingData.length ? <Chart data={ratingData} xKey="day" tooltipLabelKey="date" series={[{ key: "rating", label: "Rating", color, kind: "line" }]} height={180} /> : <EmptyState title="No rated contests yet" description="Add a contest with your new rating to chart it." />}
          </Card>
          {ratingBuckets.size > 0 && (
            <Card className="p-4">
              <CardHeader title="Solved by rating" className="mb-2 p-0" />
              <Chart data={[...ratingBuckets.entries()].sort((a, b) => a[0] - b[0]).map(([r, n]) => ({ r: String(r), n }))} xKey="r" series={[{ key: "n", label: "Solved", color }]} height={160} />
            </Card>
          )}
          <Card className="p-3">
            <CardHeader title="Contests" className="mb-1 p-0 px-1" />
            <TimelineList items={contests} groupByDay={false} empty={<p className="px-1 py-3 text-[12.5px] text-muted">No contests recorded.</p>} />
          </Card>
        </div>
      </div>
    </div>
  );
}
