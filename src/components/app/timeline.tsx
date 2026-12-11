"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Clock, ExternalLink, Loader2, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import type { EditPayload, TimelineItem } from "@/lib/queries/timeline";
import { getLookups, type Lookups } from "@/lib/actions/lookups";
import { deleteActivity } from "@/lib/actions/activities";
import { useAction } from "./use-action";
import { Icon } from "@/components/icon";
import { Badge } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, Dropdown, DropdownContent, DropdownItem, DropdownSeparator, DropdownTrigger } from "@/components/ui/overlay";
import { JournalEntryForm } from "@/components/forms/journal-form";
import { NutritionLogForm } from "@/components/forms/nutrition-forms";
import { WorkoutForm } from "@/components/forms/fitness-form";
import { ContestForm, ProblemForm } from "@/components/forms/dsa-forms";
import { AssignmentForm, AttendanceForm } from "@/components/forms/college-forms";
import { ActivityForm } from "@/components/forms/activity-form";
import { formatDuration, relativeDayLabel } from "@/lib/time";
import { useNow } from "./user-context";
import { cn } from "@/lib/utils";

/** Opens the right module form for any timeline record. */
export function RecordEditor({ payload, open, onOpenChange, title }: { payload: EditPayload | null; open: boolean; onOpenChange: (o: boolean) => void; title?: string }) {
  const router = useRouter();
  const [lookups, setLookups] = React.useState<Lookups | null>(null);
  React.useEffect(() => {
    if (open && !lookups) getLookups().then(setLookups).catch(() => {});
  }, [open, lookups]);
  if (!payload) return null;
  const done = () => {
    onOpenChange(false);
    router.refresh();
  };
  const cancel = () => onOpenChange(false);
  const init = payload.initial as never;
  const wide = ["journal", "workout", "problem"].includes(payload.form);
  let body: React.ReactNode = null;
  if (!lookups) body = <div className="flex justify-center py-10 text-muted"><Loader2 className="size-4 animate-spin" /></div>;
  else
    switch (payload.form) {
      case "journal":
        body = <JournalEntryForm initial={init} recent={lookups.recent} tagSuggestions={lookups.tags} onDone={done} onCancel={cancel} />;
        break;
      case "meal":
        body = <NutritionLogForm initial={init} foods={lookups.foods} onDone={done} onCancel={cancel} />;
        break;
      case "workout":
        body = <WorkoutForm initial={init} exercises={lookups.exercises} onDone={done} onCancel={cancel} />;
        break;
      case "problem":
        body = <ProblemForm initial={init} onDone={done} onCancel={cancel} />;
        break;
      case "contest":
        body = <ContestForm initial={init} platform={(payload.initial as { platform: "CODEFORCES" }).platform} onDone={done} onCancel={cancel} />;
        break;
      case "attendance":
        body = <AttendanceForm initial={init} subjects={lookups.subjects} onDone={done} onCancel={cancel} />;
        break;
      case "assignment":
        body = <AssignmentForm initial={init} subjects={lookups.subjects} onDone={done} onCancel={cancel} />;
        break;
      case "activity":
        body = <ActivityForm initial={init} lookups={lookups} onDone={done} onCancel={cancel} />;
        break;
      default:
        body = null;
    }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={title ?? "Edit record"} wide={wide}>
        {body}
      </DialogContent>
    </Dialog>
  );
}

export function ConfirmDelete({ open, onOpenChange, title, description, onConfirm, pending }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: React.ReactNode; onConfirm: () => void; pending?: boolean }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={title} description={description ?? "This can't be undone."}>
        <DialogFooter>
          <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="danger" size="sm" loading={pending} onClick={onConfirm} autoFocus>
            Delete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ItemMenu({ item, onEdit }: { item: TimelineItem; onEdit: () => void }) {
  const [confirm, setConfirm] = React.useState(false);
  const { pending, run } = useAction();
  const editable = item.edit && item.edit.form !== "reflection" && item.edit.form !== "habit";
  return (
    <>
      <Dropdown>
        <DropdownTrigger asChild>
          <Button variant="ghost" size="icon-sm" className="opacity-60 group-hover:opacity-100 data-[state=open]:opacity-100" aria-label="Actions">
            <MoreHorizontal />
          </Button>
        </DropdownTrigger>
        <DropdownContent>
          {editable && (
            <DropdownItem onSelect={onEdit}>
              <Pencil /> Edit
            </DropdownItem>
          )}
          <DropdownItem asChild>
            <Link href={item.href}>
              <ExternalLink /> Open in module
            </Link>
          </DropdownItem>
          <DropdownSeparator />
          <DropdownItem danger onSelect={() => setConfirm(true)}>
            <Trash2 /> Delete
          </DropdownItem>
        </DropdownContent>
      </Dropdown>
      <ConfirmDelete
        open={confirm}
        onOpenChange={setConfirm}
        title={`Delete “${item.title}”?`}
        description={item.type === "PROBLEM" ? "The problem, its revisions and their timeline entries will be removed." : "The record and its timeline entry will be removed. This can't be undone."}
        pending={pending}
        onConfirm={() => run(() => deleteActivity(item.id), { onSuccess: () => setConfirm(false), successMessage: "Deleted" })}
      />
    </>
  );
}

export function TimelineRow({ item, onEdit, showDate }: { item: TimelineItem; onEdit: (i: TimelineItem) => void; showDate?: boolean }) {
  const [open, setOpen] = React.useState(false);
  const hasMore = item.details.length > 0 || !!item.description || item.badges.length > 2;
  return (
    <div id={`a-${item.id}`} className="group relative flex gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-hover/50">
      <div className="flex w-12 shrink-0 flex-col items-end pt-0.5 text-right font-mono text-[11.5px] tabular-nums text-faint">
        {item.time}
        {showDate && <span className="text-[10px]">{item.localDate.slice(5)}</span>}
      </div>
      <div className="relative flex flex-col items-center">
        <span className="z-10 flex size-7 items-center justify-center rounded-lg ring-4 ring-bg" style={{ background: `color-mix(in oklab, ${item.color} 16%, var(--panel))`, color: item.color }}>
          <Icon name={item.icon} className="size-3.5" />
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <button className="block w-full text-left" onClick={() => hasMore && setOpen((o) => !o)} aria-expanded={open}>
          <div className="flex items-baseline gap-2">
            <span className="truncate text-[13.5px] font-medium">{item.title}</span>
            <span className="shrink-0 text-[11px] text-faint">{item.typeLabel}</span>
            {item.source === "SEED" && <Badge className="shrink-0">test data</Badge>}
          </div>
          {item.subtitle && <div className="mt-0.5 line-clamp-1 text-[12.5px] text-muted">{item.subtitle}</div>}
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {item.durationMin ? (
              <span className="flex items-center gap-1 text-[11.5px] text-faint">
                <Clock className="size-3" />
                {formatDuration(item.durationMin)}
              </span>
            ) : null}
            {item.details.slice(0, open ? 0 : 3).map((d) => (
              <span key={d.label} className="text-[11.5px] text-faint">
                <span className="text-muted">{d.value}</span> {d.label.toLowerCase()}
              </span>
            ))}
            {item.badges.slice(0, open ? 8 : 2).map((b) => (
              <Badge key={b}>{b}</Badge>
            ))}
          </div>
        </button>
        <AnimatePresence initial={false}>
          {open && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
              <div className="mt-2 rounded-lg border border-border bg-subtle/50 p-3">
                {item.details.length > 0 && (
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[12px] sm:grid-cols-4">
                    {item.details.map((d) => (
                      <div key={d.label}>
                        <dt className="text-faint">{d.label}</dt>
                        <dd className="font-medium">{d.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {item.description && <p className={cn("whitespace-pre-wrap text-[12.5px] text-muted", item.details.length && "mt-2")}>{item.description}</p>}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className="shrink-0">
        <ItemMenu item={item} onEdit={() => onEdit(item)} />
      </div>
    </div>
  );
}

/** Grouped by day, newest first. Each record appears exactly once. */
export function TimelineList({ items, groupByDay = true, empty }: { items: TimelineItem[]; groupByDay?: boolean; empty?: React.ReactNode }) {
  const [editing, setEditing] = React.useState<TimelineItem | null>(null);
  const today = useNow()().date;
  const groups = React.useMemo(() => {
    const m = new Map<string, TimelineItem[]>();
    for (const i of items) m.set(i.localDate, [...(m.get(i.localDate) ?? []), i]);
    return [...m.entries()];
  }, [items]);
  if (!items.length) return <>{empty}</>;
  return (
    <>
      {groupByDay ? (
        <div className="flex flex-col gap-5">
          {groups.map(([date, list]) => (
            <section key={date}>
              <div className="sticky top-0 z-10 -mx-2 mb-1 flex items-baseline gap-2 bg-bg/90 px-2 py-1.5 backdrop-blur">
                <h3 className="text-[12.5px] font-semibold">{relativeDayLabel(date as never, today as never)}</h3>
                <span className="text-[11.5px] text-faint">
                  {list.length} {list.length === 1 ? "record" : "records"}
                  {(() => {
                    const m = list.reduce((s, i) => s + (i.durationMin ?? 0), 0);
                    return m ? ` · ${formatDuration(m)} tracked` : "";
                  })()}
                </span>
              </div>
              <div className="relative">
                <div className="absolute bottom-3 left-[77px] top-3 w-px bg-border" aria-hidden />
                {list.map((i) => (
                  <TimelineRow key={i.id} item={i} onEdit={setEditing} />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="relative">
          <div className="absolute bottom-3 left-[77px] top-3 w-px bg-border" aria-hidden />
          {items.map((i) => (
            <TimelineRow key={i.id} item={i} onEdit={setEditing} />
          ))}
        </div>
      )}
      <RecordEditor payload={editing?.edit ?? null} open={!!editing} onOpenChange={(o) => !o && setEditing(null)} title={editing ? `Edit ${editing.typeLabel.toLowerCase()}` : undefined} />
    </>
  );
}
