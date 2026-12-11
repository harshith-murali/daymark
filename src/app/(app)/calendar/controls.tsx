"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Segmented, useSetParam } from "@/components/app/bits";
import { Button } from "@/components/ui/button";
import { useNow } from "@/components/app/user-context";
import { MODULES } from "@/lib/constants";
import { addDays, addMonths } from "@/lib/time";
import { cn } from "@/lib/utils";

const COLOR: Record<string, string> = { journal: MODULES.journal.color, nutrition: MODULES.nutrition.color, fitness: MODULES.fitness.color, dsa: MODULES.dsa.color, college: MODULES.college.color, projects: MODULES.projects.color, habits: MODULES.habits.color, custom: MODULES.custom.color };

export function CalendarControls({ view, date, title, groups, selected }: { view: "month" | "week" | "day"; date: string; title: string; groups: { key: string; label: string }[]; selected: string[] }) {
  const set = useSetParam();
  const today = useNow()().date;
  const step = (dir: number) => set({ date: view === "month" ? addMonths(date, dir) : addDays(date, view === "week" ? 7 * dir : dir) });
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented value={view} onChange={(v) => set({ view: v })} options={[{ value: "month", label: "Month" }, { value: "week", label: "Week" }, { value: "day", label: "Day" }]} />
        <div className="flex items-center">
          <Button variant="ghost" size="icon-sm" onClick={() => step(-1)} aria-label="Previous">
            <ChevronLeft />
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={() => step(1)} aria-label="Next">
            <ChevronRight />
          </Button>
        </div>
        <h2 className="text-[14px] font-semibold">{title}</h2>
        <Button variant="outline" size="sm" className="ml-auto" onClick={() => set({ date: null })} disabled={date === today}>
          Today
        </Button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {groups.map((g) => {
          const on = selected.includes(g.key);
          return (
            <button
              key={g.key}
              onClick={() => set({ types: (on ? selected.filter((x) => x !== g.key) : [...selected, g.key]).join(",") || null })}
              className={cn("flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-[12px]", on ? "border-border-strong bg-hover text-fg" : "border-border text-muted hover:text-fg")}
              aria-pressed={on}
            >
              <span className="size-1.5 rounded-full" style={{ background: COLOR[g.key] }} />
              {g.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
