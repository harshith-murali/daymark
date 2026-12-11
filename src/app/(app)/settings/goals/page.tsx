import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui/misc";
import { SettingsNav } from "../nav";
import { GoalsManager } from "../settings-client";
import type { GoalMetricKey } from "@/lib/constants";

export const metadata: Metadata = { title: "Goals" };

export default async function Page() {
  const user = await requireUser();
  const [goals, categories] = await Promise.all([
    db.goal.findMany({ where: { userId: user.id }, include: { category: { select: { name: true } } }, orderBy: [{ period: "asc" }, { sortOrder: "asc" }, { createdAt: "asc" }] }),
    db.category.findMany({ where: { userId: user.id, archived: false }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  return (
    <div className="max-w-3xl">
      <PageHeader title="Settings" description="Goals define your daily scorecard. Leave days empty to apply a goal every day; unselected days are rest days.">
        <SettingsNav value="goals" />
      </PageHeader>
      <GoalsManager
        categories={categories}
        goals={goals.map((g) => ({ id: g.id, metric: g.metric as GoalMetricKey, categoryId: g.categoryId, label: g.label, target: g.target, period: g.period, mode: g.mode, daysOfWeek: Array.isArray(g.daysOfWeek) ? (g.daysOfWeek as number[]) : [], weight: g.weight, enabled: g.enabled, category: g.category?.name ?? null }))}
      />
    </div>
  );
}
