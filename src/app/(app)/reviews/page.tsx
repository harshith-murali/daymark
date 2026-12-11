import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, ScrollText, Sparkles } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ensureWeeklyReviews, type WeekStats } from "@/lib/queries/reviews";
import { formatDay, startOfWeek, todayIn } from "@/lib/time";
import { Card, EmptyState, PageHeader } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Weekly Reviews" };

export default async function ReviewsPage() {
  const user = await requireUser();
  await ensureWeeklyReviews(user);
  const today = todayIn(user.timezone);
  const thisWeek = startOfWeek(today, user.settings.weekStartsOn);
  const reviews = await db.weeklyReview.findMany({ where: { userId: user.id }, orderBy: { weekStart: "desc" }, take: 104 });

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Weekly Reviews" description="Statistics are computed from your records; the narrative is written by your local model from those numbers only." />
      <Link href={`/reviews/${thisWeek}`} className="group">
        <Card className="flex items-center gap-3 p-4 transition-colors group-hover:border-border-strong">
          <ScrollText className="size-5 text-accent" />
          <div className="flex-1">
            <div className="text-[13.5px] font-medium">This week so far</div>
            <div className="text-[12px] text-faint">
              {formatDay(thisWeek)} – today · live, updates as you log
            </div>
          </div>
          <ArrowRight className="size-4 text-faint group-hover:text-fg" />
        </Card>
      </Link>
      {reviews.length ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {reviews.map((r) => {
            const s = r.stats as unknown as WeekStats;
            const c = s.current;
            return (
              <Link key={r.id} href={`/reviews/${r.weekStart}`} className="group">
                <Card className="h-full p-4 transition-colors group-hover:border-border-strong">
                  <div className="flex items-center gap-2">
                    <span className="text-[13.5px] font-medium">
                      {formatDay(r.weekStart)} – {formatDay(r.weekEnd, { year: true })}
                    </span>
                    {r.narrative && <Sparkles className="size-3.5 text-accent" aria-label="Has AI narrative" />}
                    {c.avgScore !== null && <span className="ml-auto text-[12px] tabular-nums text-muted">avg score {c.avgScore}</span>}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted">
                    <span>{c.activities} activities</span>
                    <span>{c.productiveHours}h focused</span>
                    <span>{c.dsa} DSA</span>
                    <span>{c.workouts} workouts</span>
                    <span>{c.activeDays}/7 active days</span>
                  </div>
                  {s.highlights?.[0] && <p className="mt-2 line-clamp-1 text-[12px] text-faint">✦ {s.highlights[0]}</p>}
                </Card>
              </Link>
            );
          })}
        </div>
      ) : (
        <Card>
          <EmptyState icon={<ScrollText />} title="No completed weeks yet" description="A review is created automatically for every finished week that has records. Open this week's live review above in the meantime." />
        </Card>
      )}
    </div>
  );
}
