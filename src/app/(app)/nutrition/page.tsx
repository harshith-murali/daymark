import type { Metadata } from "next";
import { Apple, Utensils } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getLookups } from "@/lib/actions/lookups";
import { loadHistory, rangeDays } from "@/lib/queries/history";
import { getTimeline } from "@/lib/queries/timeline";
import { addDays, isDateStr, shortDay, formatDay } from "@/lib/time";
import { MEAL_LABEL, MEAL_TYPES, MODULES } from "@/lib/constants";
import { Card, CardHeader, EmptyState, ModuleIcon, PageHeader, Progress, Ring } from "@/components/ui/misc";
import { DateNav, LinkTabs } from "@/components/app/bits";
import { LogCard } from "@/components/app/inline-log";
import { TimelineList } from "@/components/app/timeline";
import { Chart, BarList } from "@/components/app/charts";
import { FoodLibrary } from "./food-library";
import { fmtNum } from "@/lib/utils";

export const metadata: Metadata = { title: "Nutrition" };

export default async function NutritionPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const tab = sp.tab === "foods" ? "foods" : sp.tab === "trends" ? "trends" : "day";
  const h = await loadHistory(user);
  const today = h.today;
  const date = isDateStr(sp.date) && sp.date <= today ? sp.date : today;
  const lookups = await getLookups();
  const goal = (m: string) => h.goals.find((g) => g.enabled && g.metric === m && g.period === "DAILY");
  const calGoal = goal("CALORIES");
  const proGoal = goal("PROTEIN");
  const color = MODULES.nutrition.color;

  const header = (
    <PageHeader title="Nutrition" description="Meals, macros and trends — calculated only from what you log." icon={<ModuleIcon color={color} size="lg"><Apple /></ModuleIcon>}>
      <LinkTabs
        value={tab}
        options={[
          { value: "day", label: "Daily log", href: "/nutrition" },
          { value: "trends", label: "Trends", href: "/nutrition?tab=trends" },
          { value: "foods", label: `Saved foods (${lookups.foods.length})`, href: "/nutrition?tab=foods" },
        ]}
      />
    </PageHeader>
  );

  if (tab === "foods") {
    const foods = await db.foodItem.findMany({ where: { userId: user.id }, orderBy: [{ favorite: "desc" }, { name: "asc" }], include: { _count: { select: { logs: true } } } });
    return (
      <div>
        {header}
        <FoodLibrary foods={foods.map((f) => ({ id: f.id, name: f.name, brand: f.brand, servingSize: f.servingSize, servingUnit: f.servingUnit, calories: f.calories, protein: f.protein, carbs: f.carbs, fat: f.fat, favorite: f.favorite, uses: f._count.logs }))} />
      </div>
    );
  }

  if (tab === "trends") {
    const days = rangeDays(h, addDays(today, -29), today);
    const logged = days.filter((d) => d.meals > 0);
    const avg = (k: "calories" | "protein" | "carbs" | "fat", list = logged) => (list.length ? list.reduce((s, d) => s + d[k], 0) / list.length : 0);
    const last7 = logged.filter((d) => d.date > addDays(today, -7));
    const data = days.map((d) => ({ day: shortDay(d.date), date: formatDay(d.date, { weekday: true }), calories: d.meals ? Math.round(d.calories) : null, protein: d.meals ? Math.round(d.protein) : null }));
    const foodsTop = await db.nutritionLog.groupBy({ by: ["name"], where: { userId: user.id, activity: { localDate: { gte: addDays(today, -29) } } }, _count: { _all: true }, _sum: { calories: true }, orderBy: { _count: { name: "desc" } }, take: 8 });
    const proteinDays = proGoal ? logged.filter((d) => d.protein >= proGoal.target).length : null;
    return (
      <div className="flex flex-col gap-4">
        {header}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Card className="p-4"><Avg label="Avg calories · 7d" value={avg("calories", last7)} unit="kcal" sub={`${last7.length} logged days`} /></Card>
          <Card className="p-4"><Avg label="Avg protein · 7d" value={avg("protein", last7)} unit="g" sub={proGoal ? `target ${proGoal.target} g` : undefined} /></Card>
          <Card className="p-4"><Avg label="Avg calories · 30d" value={avg("calories")} unit="kcal" sub={`${logged.length} logged days`} /></Card>
          <Card className="p-4"><Avg label="Protein target hit" value={proteinDays ?? 0} unit={`/ ${logged.length} days`} sub="last 30 days" /></Card>
        </div>
        <Card className="p-4">
          <CardHeader title="Calories" description="Last 30 days · days without meals are left blank, not zero" className="mb-2 p-0" />
          <Chart data={data} xKey="day" tooltipLabelKey="date" series={[{ key: "calories", label: "Calories", color, unit: "kcal" }]} target={calGoal?.target} targetLabel="Target" height={220} />
        </Card>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card className="p-4">
            <CardHeader title="Protein" description="Grams per day" className="mb-2 p-0" />
            <Chart data={data} xKey="day" tooltipLabelKey="date" series={[{ key: "protein", label: "Protein", color: "var(--series-1)", kind: "line", unit: "g" }]} target={proGoal?.target} height={180} />
          </Card>
          <Card className="p-4">
            <CardHeader title="Most logged foods" description="Last 30 days" className="mb-3 p-0" />
            <BarList items={foodsTop.map((f) => ({ label: f.name, value: f._count._all, sub: `${fmtNum(f._sum.calories ?? 0)} kcal total` }))} unit="×" color={color} empty="No meals logged in the last 30 days" />
          </Card>
        </div>
      </div>
    );
  }

  const m = h.days.get(date)!;
  const items = await getTimeline(user, { from: date, to: date, types: ["MEAL"] });
  const byMeal = new Map<string, typeof items>();
  for (const i of [...items].reverse()) {
    const mt = String((i.edit?.initial as { mealType?: string })?.mealType ?? "OTHER");
    byMeal.set(mt, [...(byMeal.get(mt) ?? []), i]);
  }
  const macroCals = m.protein * 4 + m.carbs * 4 + m.fat * 9;
  return (
    <div className="flex flex-col gap-4">
      {header}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <DateNav date={date} />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_320px]">
        <div className="flex min-w-0 flex-col gap-4">
          <LogCard title="Log food" k="meal" lookups={lookups} preset={date !== today ? { date } : undefined} defaultOpen={!items.length} icon={<Utensils className="size-4" style={{ color }} />} />
          {items.length ? (
            MEAL_TYPES.filter((t) => byMeal.has(t)).map((t) => {
              const list = byMeal.get(t)!;
              const kcal = list.reduce((s, i) => s + Number((i.edit?.initial as { calories?: number }).calories ?? 0), 0);
              return (
                <Card key={t} className="p-3">
                  <div className="mb-1 flex items-baseline justify-between px-2">
                    <span className="text-[13px] font-medium">{MEAL_LABEL[t]}</span>
                    <span className="text-[12px] tabular-nums text-muted">{fmtNum(kcal)} kcal</span>
                  </div>
                  <TimelineList items={list} groupByDay={false} />
                </Card>
              );
            })
          ) : (
            <Card>
              <EmptyState icon={<Apple />} title={date === today ? "No food logged today" : "No food logged on this day"} description="Totals stay at zero until you log something — nutrition goals are never credited without meals." />
            </Card>
          )}
        </div>
        <div className="flex flex-col gap-4">
          <Card className="p-4">
            <div className="flex items-center gap-4">
              <Ring value={calGoal ? m.calories / calGoal.target : m.calories > 0 ? 1 : 0} size={84} stroke={7} color={color}>
                <span className="text-center leading-none">
                  <span className="block text-lg font-semibold tabular-nums">{fmtNum(m.calories)}</span>
                  <span className="text-[10px] text-faint">kcal</span>
                </span>
              </Ring>
              <div className="text-[12.5px]">
                <div className="text-muted">{calGoal ? `Target ≈ ${fmtNum(calGoal.target)} kcal` : "No calorie target"}</div>
                {calGoal && <div className="mt-0.5 text-faint">{m.calories > calGoal.target ? `${fmtNum(m.calories - calGoal.target)} over` : `${fmtNum(calGoal.target - m.calories)} remaining`}</div>}
                <div className="mt-0.5 text-faint">{m.meals} items logged</div>
              </div>
            </div>
            <div className="mt-4 flex flex-col gap-3">
              <Macro label="Protein" value={m.protein} target={proGoal?.target} color="var(--series-1)" pct={macroCals ? (m.protein * 4) / macroCals : 0} />
              <Macro label="Carbs" value={m.carbs} color="var(--series-2)" pct={macroCals ? (m.carbs * 4) / macroCals : 0} />
              <Macro label="Fat" value={m.fat} color="var(--series-3)" pct={macroCals ? (m.fat * 9) / macroCals : 0} />
            </div>
          </Card>
          <Card className="p-4">
            <CardHeader title="Last 7 days" className="mb-2 p-0" />
            <Chart
              data={rangeDays(h, addDays(date, -6), date).map((d) => ({ day: shortDay(d.date), date: formatDay(d.date, { weekday: true }), calories: d.meals ? Math.round(d.calories) : null }))}
              xKey="day"
              tooltipLabelKey="date"
              series={[{ key: "calories", label: "Calories", color, unit: "kcal" }]}
              target={calGoal?.target}
              height={150}
            />
          </Card>
        </div>
      </div>
    </div>
  );
}

function Avg({ label, value, unit, sub }: { label: string; value: number; unit: string; sub?: string }) {
  return (
    <div>
      <div className="text-[11.5px] text-faint">{label}</div>
      <div className="mt-0.5 text-lg font-semibold tabular-nums">
        {fmtNum(value)} <span className="text-[12px] font-normal text-faint">{unit}</span>
      </div>
      {sub && <div className="text-[11px] text-faint">{sub}</div>}
    </div>
  );
}

function Macro({ label, value, target, color, pct }: { label: string; value: number; target?: number; color: string; pct: number }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-[12px]">
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-sm" style={{ background: color }} />
          {label}
        </span>
        <span className="tabular-nums text-muted">
          {fmtNum(value, value % 1 ? 1 : 0)} g{target ? ` / ${target} g` : ""} <span className="text-faint">· {Math.round(pct * 100)}% kcal</span>
        </span>
      </div>
      <Progress value={target ? value / target : pct} color={color} height={5} />
    </div>
  );
}
