"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Link2, MoreHorizontal, NotebookPen, Pencil, Plus, Search, Sparkles, Trash2, X } from "lucide-react";
import { JournalEntryForm } from "@/components/forms/journal-form";
import { ReflectionForm, type ReflectionInitial } from "@/components/forms/reflection-form";
import { deleteJournalEntry } from "@/lib/actions/journal";
import { useAction } from "@/components/app/use-action";
import { DateNav, EditDialog, useSetParam } from "@/components/app/bits";
import { ConfirmDelete } from "@/components/app/timeline";
import { Markdown } from "@/components/app/markdown";
import { Badge, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { Dropdown, DropdownContent, DropdownItem, DropdownTrigger } from "@/components/ui/overlay";
import { addMonths, dayOfWeek, eachDay, endOfMonth, formatDay, formatMonth, relativeDayLabel, WEEKDAY_SHORT } from "@/lib/time";
import { JOURNAL_KINDS, MODULES } from "@/lib/constants";
import { useUser } from "@/components/app/user-context";
import { cn } from "@/lib/utils";

export type EntryView = { id: string; date: string; time: string; title: string | null; content: string; kind: string; tags: string[]; links: { id: string; title: string; type: string; localDate: string }[] };

const kindLabel = (k: string) => JOURNAL_KINDS.find((x) => x.value === k)?.label ?? k;
const MOODS = ["😞", "😕", "😐", "🙂", "😄"];

export function JournalView(props: {
  date: string;
  today: string;
  month: string;
  q: string;
  tag: string;
  entries: EntryView[];
  reflection: ReflectionInitial | null;
  monthDays: { date: string; entries: number; reflected: boolean }[];
  highlights: { date: string; text: string; mood: number | null }[];
  recent: { id: string; title: string; localDate: string }[];
  tags: { tag: string; count: number }[];
}) {
  const { date, today, entries, q, tag } = props;
  const set = useSetParam();
  const router = useRouter();
  const [composing, setComposing] = React.useState(false);
  const [editing, setEditing] = React.useState<EntryView | null>(null);
  const [search, setSearch] = React.useState(q);
  const searching = !!q || !!tag;
  const tagNames = props.tags.map((t) => t.tag);

  return (
    <div>
      <PageHeader
        title="Daily Journal"
        description="Markdown entries, structured reflection, and the story of each day."
        actions={
          <form
            className="relative"
            onSubmit={(e) => {
              e.preventDefault();
              set({ q: search.trim() || null, tag: null });
            }}
          >
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search entries…" className="w-56 pl-8" />
          </form>
        }
      />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_300px]">
        <div className="flex min-w-0 flex-col gap-4">
          {searching ? (
            <Card className="p-4">
              <div className="mb-3 flex items-center gap-2">
                <span className="text-[13px] font-medium">
                  {entries.length} {entries.length === 1 ? "entry" : "entries"}
                  {q && <> matching “{q}”</>}
                  {tag && <> tagged #{tag}</>}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="ml-auto"
                  onClick={() => {
                    setSearch("");
                    set({ q: null, tag: null });
                  }}
                >
                  <X /> Clear
                </Button>
              </div>
              {entries.length ? (
                <div className="flex flex-col divide-y divide-border">
                  {entries.map((e) => (
                    <EntryCard key={e.id} entry={e} onEdit={setEditing} showDate />
                  ))}
                </div>
              ) : (
                <EmptyState icon={<Search />} title="No entries found" />
              )}
            </Card>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <DateNav date={date} />
                {!composing && (
                  <Button size="sm" variant="primary" onClick={() => setComposing(true)}>
                    <Plus /> New entry
                  </Button>
                )}
              </div>
              {composing && (
                <Card className="p-4">
                  <JournalEntryForm
                    key={date}
                    initial={{ date, time: date === today ? undefined : "21:00" }}
                    recent={props.recent}
                    tagSuggestions={tagNames}
                    onDone={() => {
                      setComposing(false);
                      router.refresh();
                    }}
                    onCancel={() => setComposing(false)}
                  />
                </Card>
              )}
              <Card className="p-4">
                <CardHeader title={`${relativeDayLabel(date, today)} · ${entries.length} ${entries.length === 1 ? "entry" : "entries"}`} icon={<NotebookPen className="size-4" style={{ color: MODULES.journal.color }} />} className="mb-1 p-0" />
                {entries.length ? (
                  <div className="flex flex-col divide-y divide-border">
                    {entries.map((e) => (
                      <EntryCard key={e.id} entry={e} onEdit={setEditing} />
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    icon={<NotebookPen />}
                    title={date === today ? "Nothing written today yet" : "No entries for this day"}
                    description="Write about what you did, learned, struggled with or are thinking about. Drafts autosave as you type."
                    action={
                      !composing && (
                        <Button size="sm" onClick={() => setComposing(true)}>
                          <Plus /> Write an entry
                        </Button>
                      )
                    }
                  />
                )}
              </Card>
              <Card className="p-4">
                <CardHeader title="Daily reflection" description="Five questions to close the day" icon={<Sparkles className="size-4 text-accent" />} className="mb-3 p-0" />
                <ReflectionForm date={date} initial={props.reflection} onDone={() => router.refresh()} />
              </Card>
            </>
          )}
        </div>
        <aside className="flex flex-col gap-4">
          <MonthCalendar month={props.month} date={date} today={today} days={props.monthDays} />
          {props.tags.length > 0 && (
            <Card className="p-4">
              <CardHeader title="Tags" className="mb-2 p-0" />
              <div className="flex flex-wrap gap-1.5">
                {props.tags.map((t) => (
                  <button key={t.tag} onClick={() => set({ tag: tag === t.tag ? null : t.tag, q: null })} className={cn("rounded-md border px-1.5 py-0.5 text-[11.5px] transition-colors", tag === t.tag ? "border-accent bg-accent-soft text-accent" : "border-border text-muted hover:text-fg")}>
                    #{t.tag} <span className="text-faint">{t.count}</span>
                  </button>
                ))}
              </div>
            </Card>
          )}
          <Card className="p-4">
            <CardHeader title="Daily highlights" className="mb-2 p-0" />
            {props.highlights.length ? (
              <ul className="flex flex-col gap-2">
                {props.highlights.map((h) => (
                  <li key={h.date}>
                    <Link href={`/journal?date=${h.date}`} className="group block">
                      <span className="text-[11px] text-faint">
                        {formatDay(h.date, { weekday: true })} {h.mood ? MOODS[h.mood - 1] : ""}
                      </span>
                      <span className="block text-[12.5px] leading-snug group-hover:underline">{h.text}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[12px] text-faint">Add a highlight in your daily reflection and it appears here.</p>
            )}
          </Card>
        </aside>
      </div>
      <EditDialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)} title="Edit entry" wide>
        {editing && (
          <JournalEntryForm
            initial={{ ...editing, linkActivityIds: editing.links.map((l) => l.id) }}
            recent={[...editing.links.map((l) => ({ id: l.id, title: l.title, localDate: l.localDate })), ...props.recent.filter((r) => !editing.links.some((l) => l.id === r.id))]}
            tagSuggestions={tagNames}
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

function EntryCard({ entry, onEdit, showDate }: { entry: EntryView; onEdit: (e: EntryView) => void; showDate?: boolean }) {
  const [confirm, setConfirm] = React.useState(false);
  const { pending, run } = useAction();
  return (
    <article id={`entry-${entry.id}`} className="group scroll-mt-20 py-3 first:pt-2 last:pb-1">
      <div className="mb-1.5 flex items-center gap-2">
        <span className="font-mono text-[11.5px] text-faint">{showDate ? `${entry.date} · ` : ""}{entry.time}</span>
        <Badge>{kindLabel(entry.kind)}</Badge>
        {entry.title && <h3 className="truncate text-[13.5px] font-semibold">{entry.title}</h3>}
        <Dropdown>
          <DropdownTrigger asChild>
            <Button variant="ghost" size="icon-sm" className="ml-auto opacity-50 group-hover:opacity-100" aria-label="Entry actions">
              <MoreHorizontal />
            </Button>
          </DropdownTrigger>
          <DropdownContent>
            <DropdownItem onSelect={() => onEdit(entry)}>
              <Pencil /> Edit
            </DropdownItem>
            {showDate && (
              <DropdownItem asChild>
                <Link href={`/journal?date=${entry.date}`}>Open day</Link>
              </DropdownItem>
            )}
            <DropdownItem danger onSelect={() => setConfirm(true)}>
              <Trash2 /> Delete
            </DropdownItem>
          </DropdownContent>
        </Dropdown>
      </div>
      <Markdown className="text-[13.5px]">{entry.content}</Markdown>
      {(entry.tags.length > 0 || entry.links.length > 0) && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {entry.tags.map((t) => (
            <Link key={t} href={`/journal?tag=${encodeURIComponent(t)}`} className="text-[11.5px] text-accent hover:underline">
              #{t}
            </Link>
          ))}
          {entry.links.map((l) => (
            <Link key={l.id} href={`/timeline?date=${l.localDate}#a-${l.id}`} className="inline-flex items-center gap-1 rounded-md border border-border px-1.5 py-0.5 text-[11px] text-muted hover:text-fg">
              <Link2 className="size-3" /> {l.title}
            </Link>
          ))}
        </div>
      )}
      <ConfirmDelete open={confirm} onOpenChange={setConfirm} title="Delete this entry?" pending={pending} onConfirm={() => run(() => deleteJournalEntry(entry.id), { onSuccess: () => setConfirm(false) })} />
    </article>
  );
}

function MonthCalendar({ month, date, today, days }: { month: string; date: string; today: string; days: { date: string; entries: number; reflected: boolean }[] }) {
  const user = useUser();
  const set = useSetParam();
  const map = new Map(days.map((d) => [d.date, d]));
  const all = eachDay(month, endOfMonth(month));
  const lead = (dayOfWeek(month) - user.weekStartsOn + 7) % 7;
  const head = Array.from({ length: 7 }, (_, i) => WEEKDAY_SHORT[(i + user.weekStartsOn) % 7].slice(0, 2));
  return (
    <Card className="p-4">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[13px] font-medium">{formatMonth(month)}</span>
        <div className="flex">
          <Button variant="ghost" size="icon-sm" onClick={() => set({ month: addMonths(month, -1).slice(0, 7) })} aria-label="Previous month">
            <ChevronLeft />
          </Button>
          <Button variant="ghost" size="icon-sm" disabled={addMonths(month, 1) > today} onClick={() => set({ month: addMonths(month, 1).slice(0, 7) })} aria-label="Next month">
            <ChevronRight />
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center text-[10.5px] text-faint">
        {head.map((h, i) => (
          <span key={i} className="py-1">
            {h}
          </span>
        ))}
        {Array.from({ length: lead }).map((_, i) => (
          <span key={`l${i}`} />
        ))}
        {all.map((d) => {
          const info = map.get(d);
          const future = d > today;
          return (
            <button
              key={d}
              disabled={future}
              onClick={() => set({ date: d === today ? null : d, q: null, tag: null })}
              className={cn(
                "relative flex aspect-square flex-col items-center justify-center rounded-md text-[12px] transition-colors",
                d === date ? "bg-fg text-bg" : future ? "text-faint/50" : "text-fg hover:bg-hover",
                d === today && d !== date && "ring-1 ring-border-strong",
              )}
              aria-label={`${formatDay(d)}${info ? `, ${info.entries} entries` : ""}`}
            >
              {Number(d.slice(8))}
              {info && (info.entries > 0 || info.reflected) && <span className={cn("absolute bottom-1 size-1 rounded-full", d === date ? "bg-bg" : "")} style={d === date ? undefined : { background: MODULES.journal.color }} />}
            </button>
          );
        })}
      </div>
    </Card>
  );
}
