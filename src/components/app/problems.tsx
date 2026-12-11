"use client";
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, CircleDashed, ExternalLink, Filter, MoreHorizontal, Pencil, RotateCcw, Search, Trash2 } from "lucide-react";
import type { ProblemView } from "@/lib/queries/problems";
import { ProblemForm, RevisionForm } from "@/components/forms/dsa-forms";
import { setRevisionStatus } from "@/lib/actions/dsa";
import { deleteActivity } from "@/lib/actions/activities";
import { useAction } from "./use-action";
import { EditDialog, useSetParam } from "./bits";
import { ConfirmDelete } from "./timeline";
import { Markdown } from "./markdown";
import { Badge, EmptyState } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { Dialog, DialogContent, Dropdown, DropdownContent, DropdownItem, DropdownSeparator, DropdownTrigger } from "@/components/ui/overlay";
import { PLATFORM_LABEL, DSA_TOPICS } from "@/lib/constants";
import { formatDay } from "@/lib/time";
import { cn } from "@/lib/utils";

const DIFF_COLOR = { EASY: "#22c55e", MEDIUM: "#f59e0b", HARD: "#ef4444" } as const;

export function Difficulty({ d, rating }: { d: ProblemView["difficulty"]; rating?: number | null }) {
  if (rating) return <span className="tabular-nums text-[11.5px] text-muted">{rating}</span>;
  if (!d) return <span className="text-faint">—</span>;
  return (
    <span className="text-[11.5px] font-medium" style={{ color: DIFF_COLOR[d] }}>
      {d[0] + d.slice(1).toLowerCase()}
    </span>
  );
}

function StatusIcon({ s }: { s: ProblemView["status"] }) {
  if (s === "SOLVED") return <CheckCircle2 className="size-3.5 text-success" aria-label="Solved" />;
  if (s === "REVISIT") return <RotateCcw className="size-3.5 text-warning" aria-label="Revisit" />;
  return <CircleDashed className="size-3.5 text-faint" aria-label="Attempted" />;
}

/** Filterable problem table with a detail panel, revision logging, edit and delete. */
export function ProblemTable({ problems, showPlatform = true, today }: { problems: ProblemView[]; showPlatform?: boolean; today: string }) {
  const sp = useSearchParams();
  const set = useSetParam();
  const router = useRouter();
  const [q, setQ] = React.useState("");
  const [platform, setPlatform] = React.useState("");
  const [diff, setDiff] = React.useState("");
  const [topic, setTopic] = React.useState("");
  const [status, setStatus] = React.useState("");
  const [editing, setEditing] = React.useState<ProblemView | null>(null);
  const [revising, setRevising] = React.useState<ProblemView | null>(null);
  const openId = sp.get("problem");
  const open = problems.find((p) => p.id === openId) ?? null;

  const topics = React.useMemo(() => {
    const s = new Set<string>();
    problems.forEach((p) => p.topics.forEach((t) => s.add(t)));
    return [...s].sort((a, b) => (DSA_TOPICS.indexOf(a as never) + 1 || 999) - (DSA_TOPICS.indexOf(b as never) + 1 || 999) || a.localeCompare(b));
  }, [problems]);
  const platforms = React.useMemo(() => [...new Set(problems.map((p) => p.platform))], [problems]);
  const list = problems.filter(
    (p) =>
      (!q || p.name.toLowerCase().includes(q.toLowerCase()) || p.externalId?.toLowerCase().includes(q.toLowerCase())) &&
      (!platform || p.platform === platform) &&
      (!diff || p.difficulty === diff) &&
      (!topic || p.topics.includes(topic)) &&
      (!status || (status === "DUE" ? p.revisionStatus === "SCHEDULED" && !!p.nextRevisionDate && p.nextRevisionDate <= today : p.status === status)),
  );
  const [limit, setLimit] = React.useState(100);
  const done = () => router.refresh();

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search problems…" className="h-7 w-48 pl-8" />
        </div>
        <Filter className="size-3.5 text-faint" />
        {showPlatform && platforms.length > 1 && (
          <Select className="h-7 w-auto" value={platform} onChange={(e) => setPlatform(e.target.value)} aria-label="Platform">
            <option value="">All platforms</option>
            {platforms.map((p) => (
              <option key={p} value={p}>
                {PLATFORM_LABEL[p as keyof typeof PLATFORM_LABEL]}
              </option>
            ))}
          </Select>
        )}
        <Select className="h-7 w-auto" value={diff} onChange={(e) => setDiff(e.target.value)} aria-label="Difficulty">
          <option value="">Any difficulty</option>
          <option value="EASY">Easy</option>
          <option value="MEDIUM">Medium</option>
          <option value="HARD">Hard</option>
        </Select>
        <Select className="h-7 w-auto max-w-[180px]" value={topic} onChange={(e) => setTopic(e.target.value)} aria-label="Topic">
          <option value="">All topics</option>
          {topics.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </Select>
        <Select className="h-7 w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
          <option value="">Any status</option>
          <option value="SOLVED">Solved</option>
          <option value="ATTEMPTED">Attempted</option>
          <option value="REVISIT">Revisit</option>
          <option value="DUE">Revision due</option>
        </Select>
        <span className="ml-auto text-[11.5px] text-faint">{list.length} problems</span>
      </div>
      {list.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-[12.5px]">
            <thead>
              <tr className="border-b border-border text-left text-[10.5px] uppercase tracking-wide text-faint">
                <th className="w-6 py-2" />
                <th className="py-2 pr-3 font-medium">Problem</th>
                {showPlatform && <th className="py-2 pr-3 font-medium">Platform</th>}
                <th className="py-2 pr-3 font-medium">Difficulty</th>
                <th className="py-2 pr-3 font-medium">Topics</th>
                <th className="py-2 pr-3 font-medium">Revision</th>
                <th className="py-2 text-right font-medium">Date</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody>
              {list.slice(0, limit).map((p) => (
                <tr key={p.id} className="group cursor-pointer border-b border-border/60 last:border-0 hover:bg-hover/40" onClick={() => set({ problem: p.id })}>
                  <td className="py-2">
                    <StatusIcon s={p.status} />
                  </td>
                  <td className="max-w-[280px] py-2 pr-3">
                    <span className="block truncate font-medium">
                      {p.problemIndex && <span className="mr-1 font-mono text-[11px] text-faint">{p.externalId ?? p.problemIndex}</span>}
                      {p.name}
                    </span>
                  </td>
                  {showPlatform && <td className="whitespace-nowrap py-2 pr-3 text-muted">{PLATFORM_LABEL[p.platform as keyof typeof PLATFORM_LABEL]}</td>}
                  <td className="whitespace-nowrap py-2 pr-3">
                    <Difficulty d={p.difficulty} rating={p.rating} />
                  </td>
                  <td className="max-w-[220px] py-2 pr-3">
                    <span className="block truncate text-[11.5px] text-muted">{p.topics.join(", ") || "—"}</span>
                  </td>
                  <td className="whitespace-nowrap py-2 pr-3 text-[11.5px]">
                    {p.revisionStatus === "MASTERED" ? (
                      <span className="text-success">Mastered</span>
                    ) : p.revisionStatus === "SCHEDULED" && p.nextRevisionDate ? (
                      <span className={p.nextRevisionDate < today ? "text-danger" : p.nextRevisionDate === today ? "text-warning" : "text-muted"}>{p.nextRevisionDate <= today ? (p.nextRevisionDate < today ? "Overdue" : "Due today") : formatDay(p.nextRevisionDate)}</span>
                    ) : (
                      <span className="text-faint">—</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap py-2 text-right text-[11.5px] tabular-nums text-faint">{formatDay(p.date)}</td>
                  <td className="py-2 text-right" onClick={(e) => e.stopPropagation()}>
                    <RowMenu p={p} onEdit={() => setEditing(p)} onRevise={() => setRevising(p)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {list.length > limit && (
            <div className="mt-3 text-center">
              <Button variant="ghost" size="sm" onClick={() => setLimit((l) => l + 200)}>
                Show more ({list.length - limit})
              </Button>
            </div>
          )}
        </div>
      ) : (
        <EmptyState title={problems.length ? "No problems match these filters" : "No problems logged yet"} description={problems.length ? undefined : "Log problems with Quick Add (⌘K). Every problem is one record — it is never counted twice."} />
      )}

      <Dialog open={!!open} onOpenChange={(o) => !o && set({ problem: null })}>
        {open && (
          <DialogContent title={open.name} description={`${PLATFORM_LABEL[open.platform as keyof typeof PLATFORM_LABEL]} · ${formatDay(open.date, { weekday: true, year: true })} ${open.time}`} wide>
            <ProblemDetail p={open} onEdit={() => { set({ problem: null }); setEditing(open); }} onRevise={() => { set({ problem: null }); setRevising(open); }} />
          </DialogContent>
        )}
      </Dialog>
      <EditDialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)} title="Edit problem" wide>
        {editing && <ProblemForm initial={{ ...editing, platform: editing.platform as never }} onDone={() => { setEditing(null); done(); }} onCancel={() => setEditing(null)} />}
      </EditDialog>
      <EditDialog open={!!revising} onOpenChange={(o) => !o && setRevising(null)} title="Log revision">
        {revising && <RevisionForm problemId={revising.id} problemName={revising.name} onDone={() => { setRevising(null); done(); }} onCancel={() => setRevising(null)} />}
      </EditDialog>
    </div>
  );
}

function RowMenu({ p, onEdit, onRevise }: { p: ProblemView; onEdit: () => void; onRevise: () => void }) {
  const [confirm, setConfirm] = React.useState(false);
  const { pending, run } = useAction();
  return (
    <>
      <Dropdown>
        <DropdownTrigger asChild>
          <Button variant="ghost" size="icon-sm" className="opacity-50 group-hover:opacity-100" aria-label="Problem actions">
            <MoreHorizontal />
          </Button>
        </DropdownTrigger>
        <DropdownContent>
          <DropdownItem onSelect={onRevise}>
            <RotateCcw /> Log revision
          </DropdownItem>
          <DropdownItem onSelect={onEdit}>
            <Pencil /> Edit
          </DropdownItem>
          {p.url && (
            <DropdownItem asChild>
              <a href={p.url} target="_blank" rel="noreferrer noopener">
                <ExternalLink /> Open problem
              </a>
            </DropdownItem>
          )}
          <DropdownSeparator />
          {p.revisionStatus !== "SCHEDULED" && <DropdownItem onSelect={() => run(() => setRevisionStatus(p.id, "SCHEDULED"))}>Schedule revision</DropdownItem>}
          {p.revisionStatus !== "MASTERED" && <DropdownItem onSelect={() => run(() => setRevisionStatus(p.id, "MASTERED"))}>Mark mastered</DropdownItem>}
          {p.revisionStatus !== "NONE" && <DropdownItem onSelect={() => run(() => setRevisionStatus(p.id, "NONE"))}>Stop revising</DropdownItem>}
          <DropdownSeparator />
          <DropdownItem danger onSelect={() => setConfirm(true)}>
            <Trash2 /> Delete
          </DropdownItem>
        </DropdownContent>
      </Dropdown>
      <ConfirmDelete open={confirm} onOpenChange={setConfirm} title={`Delete “${p.name}”?`} description="The problem, its revisions and their timeline entries will be removed." pending={pending} onConfirm={() => run(() => deleteActivity(p.activityId), { onSuccess: () => setConfirm(false) })} />
    </>
  );
}

function ProblemDetail({ p, onEdit, onRevise }: { p: ProblemView; onEdit: () => void; onRevise: () => void }) {
  const field = (label: string, value: React.ReactNode) =>
    value ? (
      <div>
        <dt className="text-[11px] text-faint">{label}</dt>
        <dd className="text-[12.5px]">{value}</dd>
      </div>
    ) : null;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <StatusIcon s={p.status} />
        <span className="text-[12.5px]">{p.status.toLowerCase()}</span>
        <Difficulty d={p.difficulty} />
        {p.rating && <Badge>rated {p.rating}</Badge>}
        {p.topics.map((t) => (
          <Badge key={t}>{t}</Badge>
        ))}
        {p.source === "IMPORT" && <Badge>imported</Badge>}
      </div>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {field("Time taken", p.timeTakenMin ? `${p.timeTakenMin} min` : null)}
        {field("Time complexity", p.timeComplexity)}
        {field("Space complexity", p.spaceComplexity)}
        {field("Revisions", `${p.revisionCount}${p.revisionStatus === "SCHEDULED" && p.nextRevisionDate ? ` · next ${formatDay(p.nextRevisionDate)}` : p.revisionStatus === "MASTERED" ? " · mastered" : ""}`)}
      </dl>
      {p.approach && (
        <div>
          <div className="mb-1 text-[11px] uppercase tracking-wide text-faint">Approach</div>
          <Markdown className="text-[13px]">{p.approach}</Markdown>
        </div>
      )}
      {p.notes && (
        <div>
          <div className="mb-1 text-[11px] uppercase tracking-wide text-faint">Notes / mistakes</div>
          <Markdown className="text-[13px]">{p.notes}</Markdown>
        </div>
      )}
      {p.revisions.length > 0 && (
        <div>
          <div className="mb-1 text-[11px] uppercase tracking-wide text-faint">Revision history</div>
          <ul className="flex flex-col gap-1 text-[12.5px]">
            {p.revisions.map((r) => (
              <li key={r.id} className="flex gap-2">
                <span className="w-20 shrink-0 text-faint">{formatDay(r.date)}</span>
                <span className="shrink-0">{r.confidence ? `${r.confidence}/5` : "—"}</span>
                <span className="text-muted">{r.notes}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="-mx-5 -mb-4 flex items-center gap-2 border-t border-border bg-subtle/50 px-5 py-3">
        {p.url && (
          <a href={p.url} target="_blank" rel="noreferrer noopener" className={cn("inline-flex items-center gap-1 text-[12.5px] text-muted hover:text-fg")}>
            <ExternalLink className="size-3.5" /> Open
          </a>
        )}
        <Button variant="secondary" size="sm" className="ml-auto" onClick={onEdit}>
          <Pencil /> Edit
        </Button>
        <Button variant="primary" size="sm" onClick={onRevise}>
          <RotateCcw /> Log revision
        </Button>
      </div>
    </div>
  );
}
