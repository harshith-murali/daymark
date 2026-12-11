"use client";
import * as React from "react";
import { nutritionLogSchema, foodItemSchema } from "@/lib/validation";
import { saveFoodItem, saveNutritionLog } from "@/lib/actions/nutrition";
import { MEAL_LABEL, MEAL_TYPES } from "@/lib/constants";
import { useAction } from "@/components/app/use-action";
import { useNow, useUser } from "@/components/app/user-context";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import { FormActions, MoreDetails, WhenFields, errorOf, grid2, grid4, useZodForm } from "./common";
import type { Lookups } from "@/lib/actions/lookups";

type Food = Lookups["foods"][number];

export function defaultMeal(time: string): (typeof MEAL_TYPES)[number] {
  const h = Number(time.slice(0, 2));
  if (h < 11) return "BREAKFAST";
  if (h < 16) return "LUNCH";
  if (h >= 19) return "DINNER";
  return "SNACK";
}

export type NutritionInitial = Partial<{
  id: string;
  date: string;
  time: string;
  mealType: (typeof MEAL_TYPES)[number];
  mealLabel: string | null;
  foodItemId: string | null;
  name: string;
  quantity: number;
  unit: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  notes: string | null;
}>;

export function NutritionLogForm({ initial, foods = [], compact, onDone, onCancel, source = "MANUAL" }: { initial?: NutritionInitial; foods?: Food[]; compact?: boolean; onDone?: () => void; onCancel?: () => void; source?: "MANUAL" | "QUICK_ADD" }) {
  const now = useNow()();
  const user = useUser();
  const time = initial?.time ?? now.time;
  const form = useZodForm(nutritionLogSchema, {
    date: initial?.date ?? now.date,
    time,
    mealType: initial?.mealType ?? defaultMeal(time),
    mealLabel: initial?.mealLabel ?? "",
    foodItemId: initial?.foodItemId ?? "",
    name: initial?.name ?? "",
    quantity: initial?.quantity ?? 1,
    unit: initial?.unit ?? "serving",
    calories: initial?.calories ?? ("" as unknown as number),
    protein: initial?.protein ?? ("" as unknown as number),
    carbs: initial?.carbs ?? 0,
    fat: initial?.fat ?? 0,
    notes: initial?.notes ?? "",
    saveAsFood: false,
  });
  const { pending, run } = useAction();
  const [base, setBase] = React.useState<Food | null>(foods.find((f) => f.id === initial?.foodItemId) ?? null);

  const applyFood = (f: Food | null, qty?: number) => {
    setBase(f);
    if (!f) {
      form.setValue("foodItemId", "");
      return;
    }
    const q = qty ?? f.servingSize;
    const k = q / f.servingSize;
    form.setValue("foodItemId", f.id);
    form.setValue("name", f.name);
    form.setValue("quantity", q);
    form.setValue("unit", f.servingUnit);
    form.setValue("calories", Math.round(f.calories * k));
    form.setValue("protein", Math.round(f.protein * k * 10) / 10);
    form.setValue("carbs", Math.round(f.carbs * k * 10) / 10);
    form.setValue("fat", Math.round(f.fat * k * 10) / 10);
  };
  const mealType = form.watch("mealType");

  const onSubmit = form.handleSubmit((values) =>
    run(() => saveNutritionLog(initial?.id ?? null, values, source), {
      setError: form.setError as never,
      onSuccess: () => {
        if (!initial?.id) {
          form.reset({ ...form.getValues(), name: "", foodItemId: "", calories: "" as unknown as number, protein: "" as unknown as number, carbs: 0, fat: 0, quantity: 1, notes: "", saveAsFood: false });
          setBase(null);
        }
        onDone?.();
      },
    }),
  );

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
      {foods.length > 0 && (
        <Field label="Saved food" hint="Pick a saved food to fill in macros, or enter manually below">
          <Select value={base?.id ?? ""} onChange={(e) => applyFood(foods.find((f) => f.id === e.target.value) ?? null)}>
            <option value="">— Manual entry —</option>
            {foods.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} · {f.calories} kcal / {f.servingSize} {f.servingUnit}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <div className={grid2}>
        <Field label="Food" error={errorOf(form, "name")}>
          <Input placeholder="e.g. Paneer bhurji" autoFocus={!foods.length} {...form.register("name")} />
        </Field>
        <Field label="Meal">
          <Select {...form.register("mealType")}>
            {MEAL_TYPES.map((m) => (
              <option key={m} value={m}>
                {MEAL_LABEL[m]}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {mealType === "OTHER" && (
        <Field label="Meal category">
          <Input list="custom-meals" placeholder="e.g. Pre-workout" {...form.register("mealLabel")} />
          <datalist id="custom-meals">
            {user.customMeals.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </Field>
      )}
      <div className={grid2}>
        <Field label="Quantity" error={errorOf(form, "quantity")}>
          <Input
            type="number"
            step="any"
            {...form.register("quantity", {
              onChange: (e) => {
                const q = Number(e.target.value);
                if (base && q > 0) applyFood(base, q);
              },
            })}
          />
        </Field>
        <Field label="Unit" error={errorOf(form, "unit")}>
          <Input placeholder="g, ml, serving…" {...form.register("unit")} />
        </Field>
      </div>
      <div className={grid4}>
        <Field label="Calories" error={errorOf(form, "calories")}>
          <Input type="number" step="any" inputMode="decimal" {...form.register("calories")} />
        </Field>
        <Field label="Protein (g)" error={errorOf(form, "protein")}>
          <Input type="number" step="any" inputMode="decimal" {...form.register("protein")} />
        </Field>
        <Field label="Carbs (g)" error={errorOf(form, "carbs")}>
          <Input type="number" step="any" inputMode="decimal" {...form.register("carbs")} />
        </Field>
        <Field label="Fat (g)" error={errorOf(form, "fat")}>
          <Input type="number" step="any" inputMode="decimal" {...form.register("fat")} />
        </Field>
      </div>
      <MoreDetails label="Time & notes" defaultOpen={!compact && !!initial?.id}>
        <WhenFields form={form} />
        <Field label="Notes">
          <Input {...form.register("notes")} />
        </Field>
      </MoreDetails>
      <FormActions
        pending={pending}
        onCancel={onCancel}
        submitLabel={initial?.id ? "Save changes" : "Log food"}
        extra={!initial?.id && !base ? <Checkbox label="Save as reusable food" {...form.register("saveAsFood")} /> : undefined}
      />
    </form>
  );
}

export function FoodItemForm({ initial, onDone, onCancel }: { initial?: Partial<Food & { brand: string | null; favorite: boolean }>; onDone?: () => void; onCancel?: () => void }) {
  const form = useZodForm(foodItemSchema, {
    name: initial?.name ?? "",
    brand: initial?.brand ?? "",
    servingSize: initial?.servingSize ?? 100,
    servingUnit: initial?.servingUnit ?? "g",
    calories: initial?.calories ?? ("" as unknown as number),
    protein: initial?.protein ?? 0,
    carbs: initial?.carbs ?? 0,
    fat: initial?.fat ?? 0,
    favorite: initial?.favorite ?? false,
  });
  const { pending, run } = useAction();
  const onSubmit = form.handleSubmit((v) => run(() => saveFoodItem(initial?.id ?? null, v), { setError: form.setError as never, onSuccess: onDone }));
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
      <div className={grid2}>
        <Field label="Name" error={errorOf(form, "name")}>
          <Input autoFocus {...form.register("name")} />
        </Field>
        <Field label="Brand (optional)">
          <Input {...form.register("brand")} />
        </Field>
      </div>
      <div className={grid2}>
        <Field label="Serving size" error={errorOf(form, "servingSize")}>
          <Input type="number" step="any" {...form.register("servingSize")} />
        </Field>
        <Field label="Unit" error={errorOf(form, "servingUnit")}>
          <Input {...form.register("servingUnit")} />
        </Field>
      </div>
      <div className={grid4}>
        <Field label="Calories" error={errorOf(form, "calories")}>
          <Input type="number" step="any" {...form.register("calories")} />
        </Field>
        <Field label="Protein (g)">
          <Input type="number" step="any" {...form.register("protein")} />
        </Field>
        <Field label="Carbs (g)">
          <Input type="number" step="any" {...form.register("carbs")} />
        </Field>
        <Field label="Fat (g)">
          <Input type="number" step="any" {...form.register("fat")} />
        </Field>
      </div>
      <FormActions pending={pending} onCancel={onCancel} extra={<Checkbox label="Favorite" {...form.register("favorite")} />} />
    </form>
  );
}
