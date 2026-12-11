"use client";
import * as React from "react";
import { Search, X } from "lucide-react";
import { DateNav, Segmented, useSetParam } from "@/components/app/bits";
import { Input } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { MODULES } from "@/lib/constants";
import { cn } from "@/lib/utils";

const COLORS: Record<string, string> = {
  journal: MODULES.journal.color,
  nutrition: MODULES.nutrition.color,
  fitness: MODULES.fitness.color,
  dsa: MODULES.dsa.color,
  college: MODULES.college.color,
  projects: MODULES.projects.color,
  habits: MODULES.habits.color,
  custom: MODULES.custom.color,
};

export function TimelineFilters({ groups, selected, from, to, single, range, q, count }: { groups: { key: string; label: string }[]; selected: string[]; from: string; to: string; single: string | null; range: number; q: string; count: number }) {
  const set = useSetParam();
  const [search, setSearch] = React.useState(q);
  const toggle = (k: string) => {
    const next = selected.includes(k) ? selected.filter((x) => x !== k) : [...selected, k];
    set({ types: next.join(",") || null });
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {single ? (
          <>
            <DateNav date={single} />
            <Button variant="ghost" size="sm" onClick={() => set({ date: null })}>
              Show range
            </Button>
          </>
        ) : (
          <>
            <Segmented
              value={String(range)}
              onChange={(v) => set({ range: v === "14" ? null : v, from: null, to: null })}
              options={[
                { value: "1", label: "Today" },
                { value: "7", label: "7d" },
                { value: "14", label: "14d" },
                { value: "30", label: "30d" },
                { value: "90", label: "90d" },
              ]}
            />
            <div className="flex items-center gap-1 text-[12px] text-muted">
              <Input type="date" value={from} max={to} onChange={(e) => e.target.value && set({ from: e.target.value, range: null })} className="h-7 w-[136px]" aria-label="From" />
              –
              <Input type="date" value={to} min={from} onChange={(e) => e.target.value && set({ to: e.target.value, range: null })} className="h-7 w-[136px]" aria-label="To" />
            </div>
          </>
        )}
        <form
          className="relative ml-auto"
          onSubmit={(e) => {
            e.preventDefault();
            set({ q: search.trim() || null });
          }}
        >
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filter by title…" className="h-7 w-52 pl-8" />
        </form>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {groups.map((g) => {
          const on = selected.includes(g.key);
          return (
            <button key={g.key} onClick={() => toggle(g.key)} className={cn("flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-[12px] transition-colors", on ? "border-border-strong bg-hover text-fg" : "border-border text-muted hover:text-fg")} aria-pressed={on}>
              <span className="size-1.5 rounded-full" style={{ background: COLORS[g.key] }} />
              {g.label}
            </button>
          );
        })}
        {(selected.length > 0 || q) && (
          <Button variant="ghost" size="sm" onClick={() => { setSearch(""); set({ types: null, q: null }); }}>
            <X /> Clear filters
          </Button>
        )}
        <span className="ml-auto text-[11.5px] text-faint">{count} records</span>
      </div>
    </div>
  );
}
