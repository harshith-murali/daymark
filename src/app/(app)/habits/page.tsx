import type { Metadata } from "next";
import { Repeat } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { loadHistory } from "@/lib/queries/history";
import { getStreaks } from "@/lib/queries/insights";
import { habitValue } from "@/lib/engine/metrics";
import { addDays, dayOfWeek, eachDay } from "@/lib/time";
import { GOAL_METRIC_META, MODULES, type GoalMetricKey } from "@/lib/constants";
import { ModuleIcon, PageHeader } from "@/components/ui/misc";
import { HabitBoard, type HabitRow } from "./habit-board";

export const metadata: Metadata = { title: "Habits" };

export default async function HabitsPage() {
  const user = await requireUser();
  const h = await loadHistory(user);
  const today = h.today;
  const [habits, streaks, categories] = await Promise.all([
    db.habit.findMany({ where: { userId: user.id }, orderBy: [{ archived: "asc" }, { sortOrder: "asc" }, { createdAt: "asc" }] }),
    getStreaks(user, h),
    db.category.findMany({ where: { userId: user.id, archived: false }, orderBy: { name: "asc" } }),
  ]);
  const days = eachDay(addDays(today, -13), today);
  const completionMap = new Map(h.completions.map((c) => [`${c.habitId}|${c.date}`, c.value]));

  const rows: HabitRow[] = habits.map((hb) => {
    const def = h.habitDefs.find((d) => d.id === hb.id)!;
    const cells = days.map((d) => {
      const m = h.days.get(d);
      const value = m ? habitValue(def, m, completionMap.get(`${hb.id}|${d}`)) : 0;
      const scheduled = def.frequency === "WEEKLY" || def.daysOfWeek.length === 0 || def.daysOfWeek.includes(dayOfWeek(d));
      return { date: d, value, done: value >= def.target, scheduled };
    });
    // 30-day completion rate over scheduled days since the habit started.
    let sched = 0;
    let done = 0;
    for (const d of eachDay(addDays(today, -29), today)) {
      if (d < def.createdDate || d === today) continue;
      const m = h.days.get(d);
      if (!m) continue;
      const isSched = def.frequency === "WEEKLY" || def.daysOfWeek.length === 0 || def.daysOfWeek.includes(dayOfWeek(d));
      if (def.frequency === "DAILY" && !isSched) continue;
      if (def.frequency === "DAILY") sched++;
      if (habitValue(def, m, completionMap.get(`${hb.id}|${d}`)) >= def.target) done++;
    }
    const st = streaks.habits.find((s) => s.key === `habit:${hb.id}`);
    return {
      id: hb.id,
      name: hb.name,
      description: hb.description,
      icon: hb.icon,
      color: hb.color,
      frequency: hb.frequency,
      daysOfWeek: def.daysOfWeek,
      weeklyTarget: hb.weeklyTarget,
      target: hb.target,
      unit: hb.unit,
      tracking: hb.tracking,
      autoMetric: hb.autoMetric,
      autoCategoryId: hb.autoCategoryId,
      autoLabel: hb.autoMetric ? `${GOAL_METRIC_META[hb.autoMetric as GoalMetricKey].label} ≥ ${hb.target} ${GOAL_METRIC_META[hb.autoMetric as GoalMetricKey].unit}` : null,
      archived: hb.archived,
      cells,
      rate: hb.frequency === "DAILY" ? (sched ? done / sched : null) : null,
      doneLast30: done,
      current: st?.current ?? 0,
      longest: st?.longest ?? 0,
      streakUnit: st?.unit ?? "days",
      since: def.createdDate,
    };
  });

  return (
    <div>
      <PageHeader title="Habits" description="Daily and weekly habits. Automatic habits complete from records you already log — never duplicated." icon={<ModuleIcon color={MODULES.habits.color} size="lg"><Repeat /></ModuleIcon>} />
      <HabitBoard rows={rows} days={days} today={today} categories={categories.map((c) => ({ id: c.id, name: c.name, icon: c.icon, color: c.color, fields: [] }))} />
    </div>
  );
}
