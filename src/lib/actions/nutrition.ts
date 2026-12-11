"use server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { foodItemSchema, nutritionLogSchema } from "@/lib/validation";
import { MEAL_LABEL } from "@/lib/constants";
import { activityCreateData, activityUpdateData, fail, ok, parse, refresh, safe, type ActionResult } from "./utils";

const round1 = (n: number) => Math.round(n * 10) / 10;

export async function saveNutritionLog(id: string | null, input: unknown, source: "MANUAL" | "QUICK_ADD" = "MANUAL"): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const p = parse(nutritionLogSchema, input);
  if (!p.ok) return p.result;
  const d = p.data;
  return safe(async () => {
    let foodItemId = d.foodItemId ?? null;
    if (foodItemId && !(await db.foodItem.findFirst({ where: { id: foodItemId, userId: user.id } }))) foodItemId = null;
    if (d.saveAsFood && !foodItemId) {
      const item = await db.foodItem.upsert({
        where: { userId_name: { userId: user.id, name: d.name } },
        create: { userId: user.id, name: d.name, servingSize: d.quantity, servingUnit: d.unit, calories: d.calories, protein: d.protein, carbs: d.carbs, fat: d.fat },
        update: {},
      });
      foodItemId = item.id;
    }
    const meal = d.mealType === "OTHER" && d.mealLabel ? d.mealLabel : MEAL_LABEL[d.mealType];
    const title = `${meal}: ${d.name}`;
    const detail = {
      foodItemId,
      name: d.name,
      quantity: d.quantity,
      unit: d.unit,
      calories: round1(d.calories),
      protein: round1(d.protein),
      carbs: round1(d.carbs),
      fat: round1(d.fat),
      mealType: d.mealType,
      mealLabel: d.mealLabel ?? null,
      notes: d.notes ?? null,
    };
    if (id) {
      const log = await db.nutritionLog.findFirst({ where: { id, userId: user.id } });
      if (!log) return fail("Entry not found");
      await db.$transaction([
        db.activity.update({ where: { id: log.activityId }, data: activityUpdateData(user, { date: d.date, time: d.time, title, description: d.notes ?? null }) }),
        db.nutritionLog.update({ where: { id }, data: detail }),
      ]);
      refresh();
      return ok({ id }, "Meal updated");
    }
    const created = await db.$transaction(async (tx) => {
      const act = await tx.activity.create({ data: activityCreateData(user, { type: "MEAL", title, date: d.date, time: d.time, description: d.notes ?? null, source }) });
      return tx.nutritionLog.create({ data: { ...detail, userId: user.id, activityId: act.id } });
    });
    refresh();
    return ok({ id: created.id }, "Meal logged");
  });
}

export async function saveFoodItem(id: string | null, input: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const p = parse(foodItemSchema, input);
  if (!p.ok) return p.result;
  return safe(async () => {
    if (id) {
      const r = await db.foodItem.updateMany({ where: { id, userId: user.id }, data: { ...p.data, brand: p.data.brand ?? null } });
      if (!r.count) return fail("Food not found");
      refresh();
      return ok({ id }, "Food updated");
    }
    const item = await db.foodItem.create({ data: { ...p.data, brand: p.data.brand ?? null, userId: user.id } });
    refresh();
    return ok({ id: item.id }, "Food saved");
  });
}

export async function deleteFoodItem(id: string): Promise<ActionResult> {
  const user = await requireUser();
  return safe(async () => {
    const r = await db.foodItem.deleteMany({ where: { id, userId: user.id } });
    if (!r.count) return fail("Food not found");
    refresh();
    return ok(undefined, "Food removed (past logs are kept)");
  });
}
