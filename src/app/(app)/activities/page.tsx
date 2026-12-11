import Link from "next/link";
import type { Metadata } from "next";
import { Settings2, Shapes } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getLookups } from "@/lib/actions/lookups";
import { getTimeline } from "@/lib/queries/timeline";
import { loadHistory, rangeDays } from "@/lib/queries/history";
import { getStreaks } from "@/lib/queries/insights";
import { addDays, formatDuration } from "@/lib/time";
import { MODULES } from "@/lib/constants";
import { Card, CardHeader, EmptyState, ModuleIcon, PageHeader } from "@/components/ui/misc";
import { LogCard } from "@/components/app/inline-log";
import { TimelineList } from "@/components/app/timeline";
import { Icon } from "@/components/icon";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Custom Activities" };

export default async function ActivitiesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const h = await loadHistory(user);
  const today = h.today;
  const [lookups, streaks] = await Promise.all([getLookups(), getStreaks(user, h)]);
  const selected = lookups.categories.find((c) => c.id === sp.category) ?? null;
  const items = await getTimeline(user, { from: "2000-01-01", to: today, types: ["CUSTOM"], categoryId: selected?.id, take: 300 });
  const last30 = rangeDays(h, addDays(today, -29), today);
  const stat = (id: string) => ({
    count: last30.reduce((s, d) => s + (d.categoryCount[id] ?? 0), 0),
    min: last30.reduce((s, d) => s + (d.categoryMin[id] ?? 0), 0),
    streak: streaks.custom.find((s) => s.key === `category:${id}`),
  });

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Custom Activities"
        description="Log anything — reading, music, chess, side hustles — with your own categories and fields."
        icon={<ModuleIcon color={MODULES.custom.color} size="lg"><Shapes /></ModuleIcon>}
        actions={
          <Link href="/settings/categories" className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border px-2.5 text-[12.5px] text-muted hover:bg-hover hover:text-fg">
            <Settings2 className="size-3.5" /> Manage categories
          </Link>
        }
      />
      {lookups.categories.length > 0 && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {lookups.categories.map((c) => {
            const s = stat(c.id);
            const on = selected?.id === c.id;
            return (
              <Link key={c.id} href={on ? "/activities" : `/activities?category=${c.id}`} scroll={false}>
                <Card className={cn("p-3 transition-colors hover:border-border-strong", on && "border-border-strong bg-hover/30")}>
                  <div className="flex items-center gap-2">
                    <span className="flex size-6 items-center justify-center rounded-md" style={{ background: `${c.color}1f`, color: c.color }}>
                      <Icon name={c.icon} className="size-3.5" />
                    </span>
                    <span className="truncate text-[13px] font-medium">{c.name}</span>
                  </div>
                  <div className="mt-2 text-[11.5px] text-muted">
                    {s.count}× · {formatDuration(s.min) || "0m"} <span className="text-faint">in 30d</span>
                  </div>
                  <div className="text-[11px] text-faint">
                    Streak {s.streak?.current ?? 0} · best {s.streak?.longest ?? 0}
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1fr]">
        <LogCard title={selected ? `Log ${selected.name}` : "Log an activity"} k="custom" lookups={lookups} preset={selected ? { categoryId: selected.id } : undefined} defaultOpen icon={<Shapes className="size-4 text-muted" />} />
        <Card className="p-3 md:p-4">
          <CardHeader title={selected ? selected.name : "All custom activities"} className="mb-1 p-0 px-1" />
          <TimelineList items={items} empty={<EmptyState icon={<Shapes />} title="Nothing logged yet" description="Custom activities show up here, on your timeline, heatmap and analytics." />} />
        </Card>
      </div>
    </div>
  );
}
