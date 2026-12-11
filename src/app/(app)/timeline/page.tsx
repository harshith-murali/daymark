import type { Metadata } from "next";
import { ListTree } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getTimeline } from "@/lib/queries/timeline";
import { addDays, isDateStr, todayIn } from "@/lib/time";
import { FILTER_GROUPS, typesForGroups } from "@/lib/queries/groups";
import { Card, EmptyState, PageHeader } from "@/components/ui/misc";
import { TimelineList } from "@/components/app/timeline";
import { QuickAddButton } from "@/components/app/bits";
import { TimelineFilters } from "./filters";

export const metadata: Metadata = { title: "Activity Timeline" };


export default async function TimelinePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const today = todayIn(user.timezone);
  const single = isDateStr(sp.date) ? sp.date : null;
  const range = Number(sp.range) || 14;
  const to = single ?? (isDateStr(sp.to) ? sp.to : today);
  const from = single ?? (isDateStr(sp.from) ? sp.from : addDays(to, -(range - 1)));
  const groups = (sp.types ?? "").split(",").filter(Boolean);
  const types = typesForGroups(groups);
  const q = (sp.q ?? "").trim().slice(0, 100) || undefined;
  const items = await getTimeline(user, { from, to, types, q, take: 600 });

  return (
    <div>
      <PageHeader title="Activity Timeline" description="Every record from every module, in order. Generated from your logs — each record appears once." actions={<QuickAddButton form="custom" />} />
      <TimelineFilters groups={FILTER_GROUPS.map(({ key, label }) => ({ key, label }))} selected={groups} from={from} to={to} single={single} range={range} q={q ?? ""} count={items.length} />
      <Card className="mt-4 p-3 md:p-4">
        <TimelineList
          items={items}
          empty={<EmptyState icon={<ListTree />} title="No activity in this range" description={groups.length || q ? "Try clearing the filters." : "Log anything with Quick Add (⌘K) and it appears here automatically."} />}
        />
      </Card>
    </div>
  );
}
