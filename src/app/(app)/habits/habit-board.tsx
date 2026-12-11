"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, Check, Flame, MoreHorizontal, Pencil, Plus, Repeat, Trash2, Zap } from "lucide-react";
import { HabitForm } from "@/components/forms/habit-forms";
import { archiveHabit, checkHabit, deleteHabit } from "@/lib/actions/habits";
import { useAction } from "@/components/app/use-action";
import { DialogButton, EditDialog } from "@/components/app/bits";
import { ConfirmDelete } from "@/components/app/timeline";
import { Icon } from "@/components/icon";
import { Badge, Card, EmptyState } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Dropdown, DropdownContent, DropdownItem, DropdownSeparator, DropdownTrigger, Tooltip } from "@/components/ui/overlay";
import { formatDay, WEEKDAY_SHORT, dayOfWeek } from "@/lib/time";
import type { Lookups } from "@/lib/actions/lookups";
import { cn } from "@/lib/utils";

export type HabitRow = {
  id: string;
  name: string;
  description: string | null;
  icon: string;
  color: string;
  frequency: "DAILY" | "WEEKLY";
  daysOfWeek: number[];
  weeklyTarget: number | null;
  target: number;
  unit: string | null;
  tracking: "MANUAL" | "AUTO";
  autoMetric: string | null;
  autoCategoryId: string | null;
  autoLabel: string | null;
  archived: boolean;
  cells: { date: string; value: number; done: boolean; scheduled: boolean }[];
  rate: number | null;
  doneLast30: number;
  current: number;
  longest: number;
  streakUnit: "days" | "weeks";
  since: string;
};

export function HabitBoard({ rows, days, today, categories }: { rows: HabitRow[]; days: string[]; today: string; categories: Lookups["categories"] }) {
  const [editing, setEditing] = React.useState<HabitRow | null>(null);
  const router = useRouter();
  const active = rows.filter((r) => !r.archived);
  const archived = rows.filter((r) => r.archived);
  const todayRow = active.filter((r) => r.frequency === "WEEKLY" || r.cells[r.cells.length - 1].scheduled);
  const doneToday = todayRow.filter((r) => r.cells[r.cells.length - 1].done).length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-[13px] text-muted">
          Today: <b className="font-semibold text-fg">{doneToday}</b> of {todayRow.length} done
        </span>
        <DialogButton className="ml-auto" variant="primary" label={<><Plus /> New habit</>} title="New habit" wide>
          {(close) => <HabitForm categories={categories} onDone={close} onCancel={close} />}
        </DialogButton>
      </div>
      <Card className="overflow-x-auto">
        {active.length ? (
          <table className="w-full min-w-[760px] text-[12.5px]">
            <thead>
              <tr className="border-b border-border text-[10.5px] text-faint">
                <th className="px-4 py-2 text-left font-medium uppercase tracking-wide">Habit</th>
                {days.map((d) => (
                  <th key={d} className={cn("w-8 py-2 text-center font-medium", d === today && "text-fg")}>
                    <div>{WEEKDAY_SHORT[dayOfWeek(d)].slice(0, 1)}</div>
                    <div className="tabular-nums">{Number(d.slice(8))}</div>
                  </th>
                ))}
                <th className="px-3 py-2 text-right font-medium uppercase tracking-wide">Streak</th>
                <th className="px-3 py-2 text-right font-medium uppercase tracking-wide">30d</th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody>
              {active.map((r) => (
                <HabitTr key={r.id} row={r} today={today} onEdit={() => setEditing(r)} />
              ))}
            </tbody>
          </table>
        ) : (
          <EmptyState
            icon={<Repeat />}
            title="No habits yet"
            description="Create manual habits you tick off, or automatic ones like “Solve 2 DSA problems” that complete themselves from your logs."
          />
        )}
      </Card>
      {archived.length > 0 && (
        <details className="group">
          <summary className="cursor-pointer text-[12.5px] text-muted hover:text-fg">Archived habits ({archived.length})</summary>
          <Card className="mt-2 overflow-x-auto">
            <table className="w-full text-[12.5px]">
              <tbody>
                {archived.map((r) => (
                  <HabitTr key={r.id} row={r} today={today} onEdit={() => setEditing(r)} compact />
                ))}
              </tbody>
            </table>
          </Card>
        </details>
      )}
      <p className="text-[11.5px] text-faint">Click a cell to check in (past days allowed, future days are locked). Days a habit isn&apos;t scheduled are shown faded and never break a streak.</p>
      <EditDialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)} title="Edit habit" wide>
        {editing && (
          <HabitForm
            initial={editing as never}
            categories={categories}
            onDone={() => {
              setEditing(null);
              router.refresh();
            }}
            onCancel={() => setEditing(null)}
          />
        )}
      </EditDialog>
    </div>
  );
}

function HabitTr({ row, today, onEdit, compact }: { row: HabitRow; today: string; onEdit: () => void; compact?: boolean }) {
  const { run } = useAction();
  const [confirm, setConfirm] = React.useState(false);
  const del = useAction();
  // Optimistic check-ins reset automatically when fresh server data arrives.
  const [opt, setOpt] = React.useState<{ base: HabitRow["cells"]; map: Record<string, boolean> }>({ base: row.cells, map: {} });
  const optimistic = opt.base === row.cells ? opt.map : {};
  const setOptimistic = (f: (m: Record<string, boolean>) => Record<string, boolean>) => setOpt((o) => ({ base: row.cells, map: f(o.base === row.cells ? o.map : {}) }));
  return (
    <tr className="group border-b border-border/60 last:border-0 hover:bg-hover/30">
      <td className="px-4 py-2">
        <div className="flex items-center gap-2">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-md" style={{ background: `${row.color}1f`, color: row.color }}>
            <Icon name={row.icon} className="size-3.5" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 font-medium">
              <span className="truncate">{row.name}</span>
              {row.tracking === "AUTO" && (
                <Tooltip content={`Automatic: ${row.autoLabel}`}>
                  <Zap className="size-3 text-warning" />
                </Tooltip>
              )}
            </div>
            <div className="truncate text-[11px] text-faint">
              {row.frequency === "WEEKLY" ? `${row.weeklyTarget ?? 1}× per week` : row.daysOfWeek.length ? row.daysOfWeek.map((d) => WEEKDAY_SHORT[d]).join(" ") : "Every day"}
              {row.unit ? ` · ${row.target} ${row.unit}` : ""}
            </div>
          </div>
        </div>
      </td>
      {!compact &&
        row.cells.map((c) => {
          const future = c.date > today;
          const before = c.date < row.since && !c.done;
          const done = optimistic[c.date] ?? c.done;
          const clickable = row.tracking === "MANUAL" && !future && !row.archived;
          return (
            <td key={c.date} className="py-2 text-center">
              <button
                disabled={!clickable}
                onClick={() => {
                  const next = !done;
                  setOptimistic((o) => ({ ...o, [c.date]: next }));
                  run(() => checkHabit({ habitId: row.id, date: c.date, value: next ? row.target : 0 }), { silent: true }).then((ok) => !ok && setOptimistic((o) => ({ ...o, [c.date]: !next })));
                }}
                title={`${formatDay(c.date, { weekday: true })}${row.unit ? ` · ${c.value} ${row.unit}` : ""}${!c.scheduled ? " · not scheduled" : ""}`}
                className={cn(
                  "mx-auto flex size-6 items-center justify-center rounded-md border transition-colors",
                  done ? "border-transparent text-bg" : "border-border",
                  !c.scheduled && !done && "border-dashed opacity-40",
                  before && "opacity-20",
                  clickable && !done && "hover:border-border-strong hover:bg-hover",
                  !clickable && "cursor-default",
                )}
                style={done ? { background: row.color } : undefined}
                aria-pressed={done}
                aria-label={`${row.name} on ${c.date}`}
              >
                {done && <Check className="size-3.5" strokeWidth={3} />}
              </button>
            </td>
          );
        })}
      <td className="px-3 py-2 text-right">
        <span className="inline-flex items-center gap-1 tabular-nums">
          {row.current > 0 && <Flame className="size-3 text-orange-400" />}
          {row.current}
          <span className="text-faint">/{row.longest}</span>
        </span>
        <div className="text-[10.5px] text-faint">{row.streakUnit}</div>
      </td>
      <td className="px-3 py-2 text-right tabular-nums">{row.rate === null ? <Badge>{row.doneLast30}×</Badge> : `${Math.round(row.rate * 100)}%`}</td>
      <td className="pr-3">
        <Dropdown>
          <DropdownTrigger asChild>
            <Button variant="ghost" size="icon-sm" className="opacity-50 group-hover:opacity-100" aria-label="Habit actions">
              <MoreHorizontal />
            </Button>
          </DropdownTrigger>
          <DropdownContent>
            <DropdownItem onSelect={onEdit}>
              <Pencil /> Edit
            </DropdownItem>
            <DropdownItem onSelect={() => run(() => archiveHabit(row.id, !row.archived))}>
              {row.archived ? <ArchiveRestore /> : <Archive />} {row.archived ? "Restore" : "Archive"}
            </DropdownItem>
            <DropdownSeparator />
            <DropdownItem danger onSelect={() => setConfirm(true)}>
              <Trash2 /> Delete
            </DropdownItem>
          </DropdownContent>
        </Dropdown>
        <ConfirmDelete open={confirm} onOpenChange={setConfirm} title={`Delete “${row.name}”?`} description="All its check-ins are removed too. Archive instead to keep history." pending={del.pending} onConfirm={() => del.run(() => deleteHabit(row.id), { onSuccess: () => setConfirm(false) })} />
      </td>
    </tr>
  );
}
