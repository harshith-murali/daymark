import type { Metadata } from "next";
import { Flame, Info } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getStreaks, persistStreaks, type StreakRow } from "@/lib/queries/insights";
import { loadHistory } from "@/lib/queries/history";
import { formatDay } from "@/lib/time";
import { Card, PageHeader, Progress, SectionLabel } from "@/components/ui/misc";
import { Icon } from "@/components/icon";

export const metadata: Metadata = { title: "Streaks" };

export default async function StreaksPage() {
  const user = await requireUser();
  const h = await loadHistory(user);
  const { core, habits, custom } = await getStreaks(user, h);
  await persistStreaks(user.id, [...core, ...habits, ...custom]);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Streaks" description={`Computed from your records in ${user.timezone}. Today never breaks a streak until it's over.`} />
      <Section title="Core" rows={core} today={h.today} />
      {habits.length > 0 && <Section title="Habits" rows={habits} today={h.today} />}
      {custom.length > 0 && <Section title="Custom categories" rows={custom} today={h.today} />}
      <Card className="p-4 text-[12px] leading-relaxed text-muted">
        <div className="mb-1 flex items-center gap-1.5 font-medium text-fg">
          <Info className="size-3.5" /> How streaks work
        </div>
        <ul className="list-disc space-y-0.5 pl-5">
          <li>A day counts when at least one matching record exists on that calendar day in your timezone.</li>
          <li>Scheduled days without activity break a streak. Unscheduled rest days (e.g. non-training days, habits not due) are neutral — they neither break nor extend it.</li>
          <li>Today is still in progress: a streak only breaks once a scheduled day has fully passed.</li>
          <li>Future-dated records are ignored. Month and year boundaries don&apos;t matter — days are counted continuously.</li>
          <li>Weekly habits count consecutive weeks where the weekly target was met.</li>
        </ul>
      </Card>
    </div>
  );
}

function Section({ title, rows, today }: { title: string; rows: StreakRow[]; today: string }) {
  return (
    <section>
      <SectionLabel>{title}</SectionLabel>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map((r) => {
          const alive = r.current > 0;
          return (
            <Card key={r.key} className="p-4">
              <div className="flex items-center gap-2">
                <span className="flex size-7 items-center justify-center rounded-md" style={{ background: `${r.color}1f`, color: r.color }}>
                  <Icon name={r.icon} className="size-3.5" />
                </span>
                <span className="truncate text-[13px] font-medium">{r.label}</span>
                {alive && <Flame className="ml-auto size-4 text-orange-400" />}
              </div>
              <div className="mt-3 flex items-end gap-4">
                <div>
                  <div className="text-2xl font-semibold tabular-nums leading-none">{r.current}</div>
                  <div className="mt-1 text-[11px] text-faint">current {r.unit}</div>
                </div>
                <div>
                  <div className="text-lg font-medium tabular-nums leading-none text-muted">{r.longest}</div>
                  <div className="mt-1 text-[11px] text-faint">longest</div>
                </div>
                <div>
                  <div className="text-lg font-medium tabular-nums leading-none text-muted">{r.totalActiveDays}</div>
                  <div className="mt-1 text-[11px] text-faint">active days</div>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3 text-[11px]">
                <div>
                  <div className="mb-1 flex justify-between text-faint">
                    <span>7-day consistency</span>
                    <span className="tabular-nums">{r.weeklyConsistency === null ? "—" : `${Math.round(r.weeklyConsistency * 100)}%`}</span>
                  </div>
                  <Progress value={r.weeklyConsistency ?? 0} color={r.color} height={4} />
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-faint">
                    <span>30-day</span>
                    <span className="tabular-nums">{r.monthlyConsistency === null ? "—" : `${Math.round(r.monthlyConsistency * 100)}%`}</span>
                  </div>
                  <Progress value={r.monthlyConsistency ?? 0} color={r.color} height={4} />
                </div>
              </div>
              <div className="mt-2 truncate text-[11px] text-faint">
                {r.lastActiveDate ? `Last: ${r.lastActiveDate === today ? "today" : formatDay(r.lastActiveDate, { weekday: true })}` : "No activity yet"}
                {r.scheduleNote ? ` · ${r.scheduleNote}` : ""}
              </div>
            </Card>
          );
        })}
      </div>
    </section>
  );
}
