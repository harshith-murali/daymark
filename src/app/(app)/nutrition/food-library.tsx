"use client";
import * as React from "react";
import { Pencil, Plus, Star, Trash2, UtensilsCrossed } from "lucide-react";
import { FoodItemForm } from "@/components/forms/nutrition-forms";
import { deleteFoodItem } from "@/lib/actions/nutrition";
import { useAction } from "@/components/app/use-action";
import { DialogButton, EditDialog, useEditDialog } from "@/components/app/bits";
import { ConfirmDelete } from "@/components/app/timeline";
import { openQuickAdd } from "@/components/app/command-palette";
import { Card, EmptyState } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { fmtNum } from "@/lib/utils";

type Food = { id: string; name: string; brand: string | null; servingSize: number; servingUnit: string; calories: number; protein: number; carbs: number; fat: number; favorite: boolean; uses: number };

export function FoodLibrary({ foods }: { foods: Food[] }) {
  const edit = useEditDialog<Food>();
  const [del, setDel] = React.useState<Food | null>(null);
  const [q, setQ] = React.useState("");
  const { pending, run } = useAction();
  const list = foods.filter((f) => !q || f.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <Card className="p-4">
      <div className="mb-3 flex items-center gap-2">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter foods…" className="max-w-xs" />
        <DialogButton className="ml-auto" variant="primary" label={<><Plus /> Add food</>} title="Add saved food">
          {(close) => <FoodItemForm onDone={close} onCancel={close} />}
        </DialogButton>
      </div>
      {list.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-[12.5px]">
            <thead>
              <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-faint">
                <th className="py-2 font-medium">Food</th>
                <th className="py-2 font-medium">Serving</th>
                <th className="py-2 text-right font-medium">kcal</th>
                <th className="py-2 text-right font-medium">P</th>
                <th className="py-2 text-right font-medium">C</th>
                <th className="py-2 text-right font-medium">F</th>
                <th className="py-2 text-right font-medium">Used</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.map((f) => (
                <tr key={f.id} className="group border-b border-border/60 last:border-0 hover:bg-hover/40">
                  <td className="py-2">
                    <span className="flex items-center gap-1.5">
                      {f.favorite && <Star className="size-3 fill-current text-warning" />}
                      {f.name}
                      {f.brand && <span className="text-faint">· {f.brand}</span>}
                    </span>
                  </td>
                  <td className="py-2 text-muted">
                    {f.servingSize} {f.servingUnit}
                  </td>
                  <td className="py-2 text-right tabular-nums">{fmtNum(f.calories)}</td>
                  <td className="py-2 text-right tabular-nums text-muted">{fmtNum(f.protein, 1)}</td>
                  <td className="py-2 text-right tabular-nums text-muted">{fmtNum(f.carbs, 1)}</td>
                  <td className="py-2 text-right tabular-nums text-muted">{fmtNum(f.fat, 1)}</td>
                  <td className="py-2 text-right tabular-nums text-faint">{f.uses}</td>
                  <td className="py-2 text-right">
                    <span className="inline-flex opacity-60 group-hover:opacity-100">
                      <Button variant="ghost" size="sm" onClick={() => openQuickAdd("meal")}>
                        Log
                      </Button>
                      <Button variant="ghost" size="icon-sm" onClick={() => edit.open(f)} aria-label="Edit">
                        <Pencil />
                      </Button>
                      <Button variant="ghost" size="icon-sm" onClick={() => setDel(f)} aria-label="Delete">
                        <Trash2 />
                      </Button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState icon={<UtensilsCrossed />} title={foods.length ? "No foods match" : "No saved foods yet"} description="Save foods you eat often — logging them then fills calories and macros automatically, scaled by quantity." />
      )}
      <EditDialog open={!!edit.item} onOpenChange={(o) => !o && edit.setItem(null)} title="Edit food">
        {edit.item && <FoodItemForm initial={edit.item} onDone={edit.close} onCancel={() => edit.setItem(null)} />}
      </EditDialog>
      <ConfirmDelete open={!!del} onOpenChange={(o) => !o && setDel(null)} title={`Delete “${del?.name}”?`} description="Past meal logs keep their values; only the saved food is removed." pending={pending} onConfirm={() => del && run(() => deleteFoodItem(del.id), { onSuccess: () => setDel(null) })} />
    </Card>
  );
}
