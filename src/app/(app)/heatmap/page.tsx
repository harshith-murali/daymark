import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { loadHistory, rangeDays } from "@/lib/queries/history";
import { computeStreak } from "@/lib/engine/streaks";
import { addDays, formatDay, formatDuration } from "@/lib/time";
import { HEATMAP_FILTERS, MODULES, type HeatmapFilter } from "@/lib/constants";
import { Card, CardHeader, PageHeader, Stat } from "@/components/ui/misc";
import { Heatmap } from "@/components/app/heatmap";
import { ParamTabs } from "@/components/app/bits";
import { YearPicker } from "./year-picker";
import { plural } from "@/lib/utils";

export const metadata: Metadata = { title: "Consistency Heatmap" };

const LABEL: Record<HeatmapFilter, string> = { all: "All", dsa: "DSA", leetcode: "LeetCode", codeforces: "Codeforces", fitness: "Fitness", college: "College", habits: "Habits", journal: "Journal", nutrition: "Nutrition", projects: "Projects" };

export default async function HeatmapPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const h = await loadHistory(user);
  const today = h.today;
  const filter: HeatmapFilter = (HEATMAP_FILTERS as readonly string[]).includes(sp.filter ?? "") ? (sp.filter as HeatmapFilter) : "all";
  const metric = sp.metric === "minutes" ? "minutes" : "count";
  const firstYear = Number(h.firstDate.slice(0, 4));
  const thisYear = Number(today.slice(0, 4));
  const year = Number(sp.year) >= firstYear && Number(sp.year) <= thisYear ? Number(sp.year) : null;
  const from = year ? `${year}-01-01` : addDays(today, -364);
  const to = year ? (year === thisYear ? today : `${year}-12-31`) : today;
  const days = rangeDays(h, from < h.firstDate ? h.firstDate : from, to);
  const value = (d: (typeof days)[number]) => {
    if (metric === "minutes") return filter === "all" ? d.productiveMin : filter === "projects" ? d.projectMin : filter === "college" ? d.studyMin : filter === "fitness" ? d.activeMin : (d.modules[filter] ?? 0);
    return filter === "all" ? d.activities : (d.modules[filter] ?? 0);
  };
  const unit = metric === "minutes" ? "minutes" : filter === "all" ? "activities" : `${LABEL[filter]} records`;
  const cells = days.map((d) => ({ date: d.date, value: value(d), label: metric === "minutes" ? `${formatDuration(value(d)) || "0m"}` : plural(value(d), filter === "all" ? "activity" : "record", filter === "all" ? "activities" : "records") }));
  const active = cells.filter((c) => c.value > 0);
  const best = active.reduce<(typeof cells)[number] | null>((b, c) => (!b || c.value > b.value ? c : b), null);
  const run = computeStreak(active.map((c) => c.date), { today: to });
  const color = filter === "all" ? "var(--accent)" : MODULES[filter as keyof typeof MODULES]?.color ?? "var(--accent)";
  const years = Array.from({ length: thisYear - firstYear + 1 }, (_, i) => thisYear - i).filter((y) => y >= Math.max(firstYear, thisYear - 10));

  const modules = HEATMAP_FILTERS.filter((f) => f !== "all").map((f) => ({ f, n: days.reduce((s, d) => ((d.modules[f] ?? 0) > 0 ? s + 1 : s), 0) }));

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Consistency Heatmap" description="Each square is a day. Built from your actual records — no activity, no color." />
      <div className="flex flex-wrap items-center gap-2">
        <ParamTabs param="filter" value={filter} options={HEATMAP_FILTERS.map((f) => ({ value: f, label: LABEL[f] }))} />
        <ParamTabs param="metric" value={metric} options={[{ value: "count", label: "Records" }, { value: "minutes", label: "Minutes" }]} />
        <YearPicker years={years} value={year} />
      </div>
      <Card className="p-5">
        <Heatmap cells={cells} from={from} to={to} today={today} color={color} weekStartsOn={user.settings.weekStartsOn} unit={unit} cellSize={13} />
      </Card>
      <Card className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-4">
        <Stat label="Active days" value={active.length} sub={`of ${days.length} days`} />
        <Stat label="Longest run" value={plural(run.longest, "day")} sub="consecutive active days" />
        <Stat label="Current run" value={plural(run.current, "day")} />
        <Stat label="Best day" value={best ? best.label : "—"} sub={best ? formatDay(best.date, { weekday: true, year: true }) : undefined} />
      </Card>
      <Card className="p-4">
        <CardHeader title="Active days by module" description="Days with at least one record in the selected period" className="mb-3 p-0" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {modules.map(({ f, n }) => (
            <div key={f} className="flex items-center gap-2 text-[12.5px]">
              <span className="size-2 rounded-sm" style={{ background: MODULES[f as keyof typeof MODULES]?.color }} />
              <span className="flex-1">{LABEL[f]}</span>
              <span className="tabular-nums text-muted">{n}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
