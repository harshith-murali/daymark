"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { Dialog as D } from "radix-ui";
import { ArrowLeft, CornerDownLeft, Loader2, Search } from "lucide-react";
import { ALL_NAV } from "./nav";
import { useUser } from "./user-context";
import { getLookups, type Lookups } from "@/lib/actions/lookups";
import { Icon } from "@/components/icon";
import { Kbd } from "@/components/ui/misc";
import { MODULES } from "@/lib/constants";
import { JournalEntryForm } from "@/components/forms/journal-form";
import { NutritionLogForm } from "@/components/forms/nutrition-forms";
import { WorkoutForm } from "@/components/forms/fitness-form";
import { ProblemForm } from "@/components/forms/dsa-forms";
import { AssignmentForm, AttendanceForm } from "@/components/forms/college-forms";
import { ActivityForm } from "@/components/forms/activity-form";
import { HabitChecklist } from "@/components/forms/habit-forms";
import { cn } from "@/lib/utils";

// ── Store (module-level so any client component can open Quick Add) ──
export type QuickAddKey = "journal" | "meal" | "workout" | "dsa" | "leetcode" | "codeforces" | "attendance" | "study" | "assignment" | "habit" | "project" | "custom";
type State = { open: boolean; mode: "add" | "search"; form: QuickAddKey | null; preset?: Record<string, unknown> };
let state: State = { open: false, mode: "add", form: null };
const listeners = new Set<() => void>();
function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}
const api = {
  open: (mode: "add" | "search" = "add", form: QuickAddKey | null = null, preset?: Record<string, unknown>) => set({ open: true, mode, form, preset }),
  close: () => set({ open: false }),
  toggle: () => (state.open ? set({ open: false }) : set({ open: true, mode: "add", form: null })),
};
export const openQuickAdd = (form: QuickAddKey | null = null, preset?: Record<string, unknown>) => api.open("add", form, preset);

export function useCommandPalette() {
  return api;
}
function usePaletteState() {
  return React.useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );
}

export const QUICK_ADD: { key: QuickAddKey; label: string; hint: string; icon: string; color: string; keywords: string[] }[] = [
  { key: "journal", label: "Journal entry", hint: "Thoughts, notes, reflections", icon: "notebook-pen", color: MODULES.journal.color, keywords: ["note", "write", "diary", "reflection"] },
  { key: "meal", label: "Food / meal", hint: "Calories & macros", icon: "apple", color: MODULES.nutrition.color, keywords: ["eat", "nutrition", "protein", "calories", "breakfast", "lunch", "dinner", "snack"] },
  { key: "workout", label: "Workout", hint: "Strength, cardio, sports", icon: "dumbbell", color: MODULES.fitness.color, keywords: ["gym", "exercise", "run", "fitness"] },
  { key: "dsa", label: "DSA problem", hint: "Any platform", icon: "binary", color: MODULES.dsa.color, keywords: ["problem", "algorithm", "solve", "gfg"] },
  { key: "leetcode", label: "LeetCode problem", hint: "Manual entry", icon: "code", color: MODULES.leetcode.color, keywords: ["lc"] },
  { key: "codeforces", label: "Codeforces problem", hint: "Manual entry", icon: "trophy", color: MODULES.codeforces.color, keywords: ["cf"] },
  { key: "attendance", label: "College class", hint: "Lecture / lab attendance", icon: "presentation", color: MODULES.college.color, keywords: ["lecture", "attendance", "lab", "college"] },
  { key: "study", label: "Study session", hint: "Self-study for a subject", icon: "book-open", color: MODULES.college.color, keywords: ["study", "revise", "exam", "college"] },
  { key: "assignment", label: "College task", hint: "Assignment, quiz or exam", icon: "clipboard-check", color: MODULES.college.color, keywords: ["assignment", "exam", "quiz", "deadline", "college"] },
  { key: "habit", label: "Habit check-in", hint: "Tick today's habits", icon: "repeat", color: MODULES.habits.color, keywords: ["habit", "check", "done"] },
  { key: "project", label: "Project work", hint: "Time on a project", icon: "folder-git-2", color: MODULES.projects.color, keywords: ["code", "build", "side project"] },
  { key: "custom", label: "Custom activity", hint: "Anything else", icon: "shapes", color: MODULES.custom.color, keywords: ["other", "reading", "custom"] },
];

type SearchResult = { id: string; group: string; title: string; subtitle: string; href: string };

export function CommandPalette() {
  const s = usePaletteState();
  const router = useRouter();
  const user = useUser();
  const [lookups, setLookups] = React.useState<Lookups | null>(null);

  // Refresh reference data every time the palette opens.
  React.useEffect(() => {
    if (!s.open) return;
    let alive = true;
    getLookups()
      .then((l) => alive && setLookups(l))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [s.open]);

  const go = (href: string) => {
    api.close();
    router.push(href);
  };
  const done = () => {
    api.close();
    router.refresh();
  };
  const form = s.form ? QUICK_ADD.find((q) => q.key === s.form) : null;

  return (
    <D.Root open={s.open} onOpenChange={(o) => (o ? null : api.close())}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px]" />
        <D.Content
          className={cn("fixed left-1/2 top-[10vh] z-50 flex max-h-[80vh] w-[calc(100vw-24px)] -translate-x-1/2 flex-col overflow-hidden rounded-xl border border-border bg-panel shadow-pop outline-none", form ? "max-w-2xl" : "max-w-xl")}
          aria-describedby={undefined}
        >
          {form ? (
            <>
              <div className="flex items-center gap-2 border-b border-border px-3 py-2.5">
                <button onClick={() => set({ form: null })} className="rounded-md p-1 text-faint hover:bg-hover hover:text-fg" aria-label="Back">
                  <ArrowLeft className="size-4" />
                </button>
                <span className="flex size-6 items-center justify-center rounded-md" style={{ background: `${form.color}1f`, color: form.color }}>
                  <Icon name={form.icon} className="size-3.5" />
                </span>
                <D.Title className="text-sm font-semibold">{form.label}</D.Title>
                <span className="ml-auto hidden text-[11px] text-faint sm:block">
                  <Kbd>Esc</Kbd> to close
                </span>
              </div>
              <div className="overflow-y-auto p-4">
                {!lookups ? (
                  <div className="flex items-center justify-center py-10 text-muted">
                    <Loader2 className="size-4 animate-spin" />
                  </div>
                ) : (
                  <QuickAddForm k={form.key} lookups={lookups} preset={s.preset} onDone={done} onCancel={() => set({ form: null })} />
                )}
              </div>
            </>
          ) : (
            <PaletteList mode={s.mode} go={go} timezone={user.timezone} />
          )}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

export function QuickAddForm({ k, lookups, preset, onDone, onCancel, source = "QUICK_ADD", compact = true }: { k: QuickAddKey; lookups: Lookups; preset?: Record<string, unknown>; onDone: () => void; onCancel?: () => void; source?: "MANUAL" | "QUICK_ADD"; compact?: boolean }) {
  const common = { onDone, onCancel, source, compact };
  const p = (preset ?? {}) as Record<string, string | undefined>;
  switch (k) {
    case "journal":
      return <JournalEntryForm {...common} initial={p.date ? { date: p.date } : undefined} recent={lookups.recent} tagSuggestions={lookups.tags} />;
    case "meal":
      return <NutritionLogForm {...common} foods={lookups.foods} initial={p.date ? { date: p.date } : undefined} />;
    case "workout":
      return <WorkoutForm {...common} exercises={lookups.exercises} initial={p.date ? { date: p.date } : undefined} />;
    case "dsa":
      return <ProblemForm {...common} initial={p.date ? { date: p.date } : undefined} />;
    case "leetcode":
      return <ProblemForm {...common} platform="LEETCODE" lockPlatform />;
    case "codeforces":
      return <ProblemForm {...common} platform="CODEFORCES" lockPlatform />;
    case "attendance":
      return <AttendanceForm onDone={onDone} onCancel={onCancel} source={source} subjects={lookups.subjects} />;
    case "assignment":
      return <AssignmentForm onDone={onDone} onCancel={onCancel} source={source} compact={compact} subjects={lookups.subjects} />;
    case "study":
      return <ActivityForm {...common} kind="STUDY" lookups={lookups} />;
    case "project":
      return <ActivityForm {...common} kind="PROJECT" lookups={lookups} initial={p.projectId ? { projectId: p.projectId } : undefined} />;
    case "custom":
      return <ActivityForm {...common} kind="CUSTOM" lookups={lookups} initial={p.categoryId ? { categoryId: p.categoryId } : undefined} />;
    case "habit":
      return (
        <div className="flex flex-col gap-3">
          <HabitChecklist habits={lookups.habits} completions={lookups.completionsToday} date={lookups.today} source={source} />
          <p className="text-[11.5px] text-faint">Automatic habits complete themselves from the records you log.</p>
        </div>
      );
  }
}

/** Search + command list. Mounted only while the palette is open, so its state resets on close. */
function PaletteList({ mode, go, timezone }: { mode: "add" | "search"; go: (href: string) => void; timezone: string }) {
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<{ q: string; items: SearchResult[] }>({ q: "", items: [] });
  const [pendingQ, setPendingQ] = React.useState("");
  const q = query.trim();

  // Debounced global search (state is only set from async callbacks).
  React.useEffect(() => {
    if (q.length < 2) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      setPendingQ(q);
      fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal })
        .then((r) => r.json())
        .then((d) => setResults({ q, items: d.results ?? [] }))
        .catch(() => {});
    }, 180);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);
  const searching = q.length >= 2 && pendingQ === q && results.q !== q;
  const groups = React.useMemo(() => {
    const m = new Map<string, SearchResult[]>();
    if (q.length >= 2 && results.q === q) for (const r of results.items) m.set(r.group, [...(m.get(r.group) ?? []), r]);
    return [...m.entries()];
  }, [results, q]);
  const addItems = (
    <Command.Group heading="Quick add">
      {QUICK_ADD.map((q) => (
        <Command.Item key={q.key} value={`add ${q.label} ${q.keywords.join(" ")}`} onSelect={() => set({ form: q.key, mode: "add" })} className="cmd-item">
          <span className="flex size-6 items-center justify-center rounded-md" style={{ background: `${q.color}1f`, color: q.color }}>
            <Icon name={q.icon} className="size-3.5" />
          </span>
          <span className="flex-1">{q.label}</span>
          <span className="text-[11.5px] text-faint">{q.hint}</span>
        </Command.Item>
      ))}
    </Command.Group>
  );
  const navItems = (
    <Command.Group heading="Go to">
      {ALL_NAV.map((n) => (
        <Command.Item key={n.href} value={`go ${n.label} ${n.href}`} onSelect={() => go(n.href)} className="cmd-item">
          <n.icon className="size-4 text-muted" style={n.color ? { color: n.color } : undefined} />
          <span className="flex-1">{n.label}</span>
          {n.keys && <span className="text-[11px] text-faint">{n.keys}</span>}
        </Command.Item>
      ))}
    </Command.Group>
  );

  return (
            <Command loop className="flex min-h-0 flex-col" shouldFilter>
              <D.Title className="sr-only">{mode === "search" ? "Search" : "Quick add"}</D.Title>
              <div className="flex items-center gap-2 border-b border-border px-3.5">
                <Search className="size-4 text-faint" />
                <Command.Input
                  autoFocus
                  value={query}
                  onValueChange={setQuery}
                  placeholder={mode === "search" ? "Search journal, problems, activities… or jump to a page" : "What did you do? Log something, search, or jump…"}
                  className="h-12 flex-1 bg-transparent text-[14px] outline-none placeholder:text-faint"
                />
                {searching && <Loader2 className="size-3.5 animate-spin text-faint" />}
              </div>
              <Command.List className="max-h-[60vh] overflow-y-auto p-1.5 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:text-[10.5px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-[0.08em] [&_[cmdk-group-heading]]:text-faint">
                <Command.Empty className="py-8 text-center text-[13px] text-muted">{searching ? "Searching…" : "No results."}</Command.Empty>
                {groups.map(([g, items]) => (
                  <Command.Group key={g} heading={g}>
                    {items.map((r) => (
                      <Command.Item key={`${g}-${r.id}`} value={`result ${r.id} ${r.title} ${query}`} onSelect={() => go(r.href)} className="cmd-item">
                        <span className="min-w-0 flex-1 truncate">{r.title}</span>
                        <span className="shrink-0 text-[11.5px] text-faint">{r.subtitle}</span>
                      </Command.Item>
                    ))}
                  </Command.Group>
                ))}
                {mode === "search" ? (
                  <>
                    {navItems}
                    {addItems}
                  </>
                ) : (
                  <>
                    {addItems}
                    {navItems}
                  </>
                )}
              </Command.List>
              <div className="flex items-center gap-3 border-t border-border px-3 py-2 text-[11px] text-faint">
                <span className="flex items-center gap-1">
                  <Kbd>↑</Kbd>
                  <Kbd>↓</Kbd> navigate
                </span>
                <span className="flex items-center gap-1">
                  <Kbd>
                    <CornerDownLeft className="size-2.5" />
                  </Kbd>{" "}
                  select
                </span>
                <span className="ml-auto">{timezone}</span>
              </div>
            </Command>
  );
}
