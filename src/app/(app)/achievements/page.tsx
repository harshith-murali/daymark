import type { Metadata } from "next";
import { Lock } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { syncAchievements } from "@/lib/queries/insights";
import { ACHIEVEMENTS } from "@/lib/engine/achievements";
import { formatDay } from "@/lib/time";
import { Card, PageHeader, Progress, SectionLabel } from "@/components/ui/misc";
import { Icon } from "@/components/icon";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Achievements" };

const TIER = { bronze: "#d1a17a", silver: "#c7ccd6", gold: "#f5c451", platinum: "#9ee7f5" } as const;

export default async function AchievementsPage() {
  const user = await requireUser();
  const { earned, progress } = await syncAchievements(user);
  const unlocked = new Map(earned.map((e) => [e.key, e.unlockedOn]));
  const groups = [...new Set(ACHIEVEMENTS.map((a) => a.group))];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Achievements" description={`${earned.length} of ${ACHIEVEMENTS.length} unlocked. Unlocked automatically from real records — and revoked if those records are deleted.`} />
      {groups.map((g) => (
        <section key={g}>
          <SectionLabel>{g}</SectionLabel>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {ACHIEVEMENTS.filter((a) => a.group === g).map((a) => {
              const on = unlocked.get(a.key);
              const pr = progress[a.key];
              return (
                <Card key={a.key} className={cn("flex gap-3 p-4", !on && "opacity-70")}>
                  <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", !on && "grayscale")} style={{ background: on ? `${TIER[a.tier]}22` : "var(--subtle)", color: on ? TIER[a.tier] : "var(--faint)", boxShadow: on ? `inset 0 0 0 1px ${TIER[a.tier]}55` : undefined }}>
                    {on ? <Icon name={a.icon} className="size-4.5" /> : <Lock className="size-4" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[13px] font-medium">{a.title}</span>
                      <span className="text-[10px] uppercase tracking-wide" style={{ color: TIER[a.tier] }}>
                        {a.tier}
                      </span>
                    </div>
                    <p className="text-[11.5px] text-muted">{a.description}</p>
                    {on ? (
                      <p className="mt-1 text-[11px] text-faint">Unlocked {formatDay(on, { year: true })}</p>
                    ) : pr ? (
                      <div className="mt-1.5">
                        <Progress value={pr.value / pr.target} height={4} />
                        <p className="mt-1 text-[10.5px] tabular-nums text-faint">
                          {pr.value} / {pr.target}
                        </p>
                      </div>
                    ) : null}
                  </div>
                </Card>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
