"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, BookOpen, CalendarClock, ClipboardCheck, MoreHorizontal, Pencil, Plus, Presentation, Trash2 } from "lucide-react";
import { AssignmentForm, AttendanceForm, SemesterForm, SubjectForm, type AssignmentInitial } from "@/components/forms/college-forms";
import { deleteAssignment, deleteAttendance, deleteSemester, deleteSubject, saveAssignment } from "@/lib/actions/college";
import { useAction } from "@/components/app/use-action";
import { DialogButton, EditDialog, useSetParam } from "@/components/app/bits";
import { InlineLog } from "@/components/app/inline-log";
import { ConfirmDelete } from "@/components/app/timeline";
import { BarList } from "@/components/app/charts";
import { Badge, Card, CardHeader, EmptyState, Progress } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { Dropdown, DropdownContent, DropdownItem, DropdownSeparator, DropdownTrigger } from "@/components/ui/overlay";
import { diffDays, formatDay, formatDuration } from "@/lib/time";
import type { Lookups } from "@/lib/actions/lookups";
import { cn, fmtNum } from "@/lib/utils";
import { Segmented } from "@/components/app/bits";

export type SubjectView = {
  id: string;
  name: string;
  code: string | null;
  credits: number;
  instructor: string | null;
  color: string;
  notes: string | null;
  present: number;
  absent: number;
  held: number;
  pct: number | null;
  need: number;
  canMiss: number;
  marks: { got: number; max: number; n: number } | null;
  pending: number;
  studyMin: number;
  studySessions: number;
  study30: number;
};
type Semester = { id: string; name: string; startDate: string | null; endDate: string | null; isCurrent: boolean; attendanceTarget: number };
type Task = { id: string; subjectId: string; subject: string; color: string; title: string; kind: AssignmentInitial["kind"]; dueDate: string | null; status: NonNullable<AssignmentInitial["status"]>; marks: number | null; maxMarks: number | null; weightage: number | null; notes: string | null };
type Att = { id: string; subjectId: string; subject: string; color: string; date: string; kind: "LECTURE" | "LAB" | "TUTORIAL"; status: "PRESENT" | "ABSENT" | "CANCELLED"; notes: string | null; durationMin: number | null };

const KIND_LABEL: Record<string, string> = { ASSIGNMENT: "Assignment", LAB: "Lab", QUIZ: "Quiz", INTERNAL: "Internal", MIDTERM: "Mid-term", FINAL: "Final exam", PROJECT: "Project" };

export function CollegeView({ today, lookups, semesters, semesterId, subjects, assignments, attendance }: { today: string; lookups: Lookups; semesters: Semester[]; semesterId: string | null; subjects: SubjectView[]; assignments: Task[]; attendance: Att[] }) {
  const set = useSetParam();
  const router = useRouter();
  const semester = semesters.find((s) => s.id === semesterId) ?? null;
  const [editSem, setEditSem] = React.useState(false);
  const [editSubject, setEditSubject] = React.useState<SubjectView | null>(null);
  const [editTask, setEditTask] = React.useState<Task | null>(null);
  const [editAtt, setEditAtt] = React.useState<Att | null>(null);
  const [logKind, setLogKind] = React.useState<"attendance" | "study" | "assignment">("attendance");
  const del = useAction();
  const quick = useAction();
  const [confirm, setConfirm] = React.useState<null | { title: string; run: () => Promise<unknown> }>(null);
  const refresh = () => router.refresh();

  if (!semesters.length) {
    return (
      <Card className="p-6">
        <EmptyState
          icon={<BookOpen />}
          title="Set up your first semester"
          description="Add a semester, then its subjects. Attendance, study sessions, assignments and exams all attach to subjects."
          action={
            <DialogButton variant="primary" label={<><Plus /> Add semester</>} title="New semester">
              {(close) => <SemesterForm onDone={close} onCancel={close} />}
            </DialogButton>
          }
        />
      </Card>
    );
  }

  const open = assignments.filter((a) => a.status === "PENDING" || a.status === "IN_PROGRESS").sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
  const graded = assignments.filter((a) => a.marks != null);
  const overall = subjects.reduce((s, x) => ({ p: s.p + x.present, h: s.h + x.held }), { p: 0, h: 0 });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Select className="h-7 w-auto" value={semesterId ?? ""} onChange={(e) => set({ semester: e.target.value })} aria-label="Semester">
          {semesters.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
              {s.isCurrent ? " (current)" : ""}
            </option>
          ))}
        </Select>
        {semester && (
          <span className="text-[12px] text-faint">
            {semester.startDate ? `${formatDay(semester.startDate)} – ${semester.endDate ? formatDay(semester.endDate, { year: true }) : "…"}` : ""} · attendance target {semester.attendanceTarget}%
          </span>
        )}
        <div className="ml-auto flex gap-2">
          <Button size="sm" variant="ghost" onClick={() => setEditSem(true)}>
            <Pencil /> Semester
          </Button>
          <DialogButton label={<><Plus /> Semester</>} title="New semester">
            {(close) => <SemesterForm onDone={close} onCancel={close} />}
          </DialogButton>
          {semester && (
            <DialogButton variant="primary" label={<><Plus /> Subject</>} title={`Add subject to ${semester.name}`}>
              {(close) => <SubjectForm semesterId={semester.id} onDone={close} onCancel={close} />}
            </DialogButton>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_340px]">
        <div className="flex min-w-0 flex-col gap-4">
          <Card className="p-4">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="text-[13px] font-medium">Log</span>
              <Segmented value={logKind} onChange={setLogKind} options={[{ value: "attendance", label: "Class" }, { value: "study", label: "Study session" }, { value: "assignment", label: "Assignment / exam" }]} />
            </div>
            {subjects.length ? <InlineLog key={logKind} k={logKind} lookups={lookups} /> : <p className="text-[12.5px] text-muted">Add subjects to this semester first.</p>}
          </Card>

          {subjects.length ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {subjects.map((s) => {
                const low = s.pct !== null && semester && s.pct * 100 < semester.attendanceTarget;
                return (
                  <Card key={s.id} className="group p-4">
                    <div className="flex items-start gap-2">
                      <span className="mt-1 size-2.5 shrink-0 rounded-sm" style={{ background: s.color }} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13.5px] font-medium">{s.name}</div>
                        <div className="truncate text-[11.5px] text-faint">{[s.code, s.credits ? `${s.credits} credits` : null, s.instructor].filter(Boolean).join(" · ")}</div>
                      </div>
                      <Dropdown>
                        <DropdownTrigger asChild>
                          <Button variant="ghost" size="icon-sm" className="opacity-50 group-hover:opacity-100" aria-label="Subject actions">
                            <MoreHorizontal />
                          </Button>
                        </DropdownTrigger>
                        <DropdownContent>
                          <DropdownItem onSelect={() => setEditSubject(s)}>
                            <Pencil /> Edit
                          </DropdownItem>
                          <DropdownSeparator />
                          <DropdownItem danger onSelect={() => setConfirm({ title: `Delete ${s.name}? Its attendance, assignments and marks are deleted too; study sessions stay on your timeline.`, run: () => del.run(() => deleteSubject(s.id), { onSuccess: () => setConfirm(null) }) })}>
                            <Trash2 /> Delete
                          </DropdownItem>
                        </DropdownContent>
                      </Dropdown>
                    </div>
                    <div className="mt-3">
                      <div className="mb-1 flex items-baseline justify-between text-[12px]">
                        <span className="text-muted">Attendance</span>
                        <span className={cn("tabular-nums font-medium", low ? "text-danger" : "text-fg")}>{s.pct === null ? "—" : `${Math.round(s.pct * 100)}%`} <span className="font-normal text-faint">({s.present}/{s.held})</span></span>
                      </div>
                      <Progress value={s.pct ?? 0} color={low ? "var(--danger)" : s.color} />
                      {s.held > 0 && (
                        <p className={cn("mt-1 text-[11px]", low ? "text-danger" : "text-faint")}>
                          {low ? (
                            <span className="inline-flex items-center gap-1">
                              <AlertTriangle className="size-3" /> Attend the next {s.need} {s.need === 1 ? "class" : "classes"} to reach {semester?.attendanceTarget}%
                            </span>
                          ) : (
                            `Can miss ${s.canMiss} ${s.canMiss === 1 ? "class" : "classes"} and stay ≥ ${semester?.attendanceTarget}%`
                          )}
                        </p>
                      )}
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-2 border-t border-border pt-2.5 text-[11.5px]">
                      <div>
                        <div className="text-faint">Study</div>
                        <div className="font-medium">{formatDuration(s.studyMin) || "0m"}</div>
                      </div>
                      <div>
                        <div className="text-faint">Marks</div>
                        <div className="font-medium">{s.marks ? `${fmtNum(s.marks.got, 1)}/${fmtNum(s.marks.max)}` : "—"}</div>
                      </div>
                      <div>
                        <div className="text-faint">Open tasks</div>
                        <div className="font-medium">{s.pending}</div>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          ) : (
            <Card>
              <EmptyState icon={<BookOpen />} title="No subjects in this semester" />
            </Card>
          )}

          <Card className="p-4">
            <CardHeader title="Attendance log" description={overall.h ? `Overall ${Math.round((overall.p / overall.h) * 100)}% · ${overall.p}/${overall.h} classes` : "Present, absent and cancelled classes"} icon={<Presentation className="size-4" />} className="mb-2 p-0" />
            {attendance.length ? (
              <ul className="flex flex-col divide-y divide-border/60">
                {attendance.map((a) => (
                  <li key={a.id} className="group flex items-center gap-2 py-1.5 text-[12.5px]">
                    <span className="w-16 shrink-0 text-[11.5px] text-faint">{formatDay(a.date)}</span>
                    <span className="size-2 shrink-0 rounded-sm" style={{ background: a.color }} />
                    <span className="min-w-0 flex-1 truncate">
                      {a.subject} <span className="text-faint">· {a.kind.toLowerCase()}</span>
                    </span>
                    <Badge className={a.status === "PRESENT" ? "text-success" : a.status === "ABSENT" ? "text-danger" : ""}>{a.status.toLowerCase()}</Badge>
                    <Button variant="ghost" size="icon-sm" className="opacity-40 group-hover:opacity-100" onClick={() => setEditAtt(a)} aria-label="Edit">
                      <Pencil />
                    </Button>
                    <Button variant="ghost" size="icon-sm" className="opacity-40 group-hover:opacity-100" onClick={() => setConfirm({ title: "Delete this attendance record?", run: () => del.run(() => deleteAttendance(a.id), { onSuccess: () => setConfirm(null) }) })} aria-label="Delete">
                      <Trash2 />
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[12.5px] text-muted">No classes recorded yet.</p>
            )}
          </Card>
        </div>

        <div className="flex flex-col gap-4">
          <Card className="p-4">
            <CardHeader title="Deadlines & exams" icon={<CalendarClock className="size-4" />} className="mb-2 p-0" />
            {open.length ? (
              <ul className="flex flex-col gap-2">
                {open.map((a) => {
                  const days = a.dueDate ? diffDays(a.dueDate, today) : null;
                  return (
                    <li key={a.id} className="group rounded-lg border border-border p-2.5">
                      <div className="flex items-start gap-2">
                        <span className="mt-1 size-2 shrink-0 rounded-sm" style={{ background: a.color }} />
                        <button className="min-w-0 flex-1 text-left" onClick={() => setEditTask(a)}>
                          <div className="truncate text-[12.5px] font-medium">{a.title}</div>
                          <div className="text-[11px] text-faint">
                            {KIND_LABEL[a.kind ?? "ASSIGNMENT"]} · {a.subject}
                          </div>
                        </button>
                        <span className={cn("shrink-0 text-[11px]", days === null ? "text-faint" : days < 0 ? "text-danger" : days <= 2 ? "text-warning" : "text-muted")}>{days === null ? "no date" : days < 0 ? `${-days}d overdue` : days === 0 ? "today" : `${days}d`}</span>
                      </div>
                      <div className="mt-2 flex gap-1">
                        <Button size="sm" variant="outline" className="h-6 text-[11.5px]" loading={quick.pending} onClick={() => quick.run(() => saveAssignment(a.id, { ...a, status: "SUBMITTED" }), { successMessage: "Marked done", onSuccess: refresh })}>
                          <ClipboardCheck /> Done
                        </Button>
                        {a.status === "PENDING" && (
                          <Button size="sm" variant="ghost" className="h-6 text-[11.5px]" onClick={() => quick.run(() => saveAssignment(a.id, { ...a, status: "IN_PROGRESS" }), { successMessage: "In progress", onSuccess: refresh })}>
                            Start
                          </Button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-[12.5px] text-muted">No open assignments or exams.</p>
            )}
          </Card>
          <Card className="p-4">
            <CardHeader title="Study time" description="Last 30 days, by subject" className="mb-3 p-0" />
            <BarList items={subjects.filter((s) => s.study30 > 0).sort((a, b) => b.study30 - a.study30).map((s) => ({ label: s.name, value: Math.round((s.study30 / 60) * 10) / 10, color: s.color }))} unit="h" empty="No study sessions in the last 30 days" />
          </Card>
          <Card className="p-4">
            <CardHeader title="Marks" className="mb-2 p-0" />
            {graded.length ? (
              <ul className="flex flex-col divide-y divide-border/60">
                {graded.map((a) => (
                  <li key={a.id} className="flex items-center gap-2 py-1.5 text-[12.5px]">
                    <button className="min-w-0 flex-1 truncate text-left hover:underline" onClick={() => setEditTask(a)}>
                      {a.title} <span className="text-faint">· {a.subject}</span>
                    </button>
                    <span className="tabular-nums">
                      {a.marks}
                      {a.maxMarks ? `/${a.maxMarks}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[12.5px] text-muted">Marks you enter on assignments and exams show here.</p>
            )}
            {assignments.filter((a) => a.status === "SUBMITTED" && a.marks == null).length > 0 && <p className="mt-2 text-[11px] text-faint">{assignments.filter((a) => a.status === "SUBMITTED" && a.marks == null).length} submitted, awaiting marks.</p>}
          </Card>
        </div>
      </div>

      <EditDialog open={editSem} onOpenChange={setEditSem} title="Edit semester">
        {semester && (
          <div className="flex flex-col gap-4">
            <SemesterForm initial={semester} onDone={() => { setEditSem(false); refresh(); }} onCancel={() => setEditSem(false)} />
            <Button variant="danger" size="sm" className="self-start" onClick={() => { setEditSem(false); setConfirm({ title: `Delete ${semester.name}? All its subjects, attendance and assignments are deleted.`, run: () => del.run(() => deleteSemester(semester.id), { onSuccess: () => { setConfirm(null); set({ semester: null }); } }) }); }}>
              <Trash2 /> Delete semester
            </Button>
          </div>
        )}
      </EditDialog>
      <EditDialog open={!!editSubject} onOpenChange={(o) => !o && setEditSubject(null)} title="Edit subject">
        {editSubject && semester && <SubjectForm semesterId={semester.id} initial={editSubject} onDone={() => { setEditSubject(null); refresh(); }} onCancel={() => setEditSubject(null)} />}
      </EditDialog>
      <EditDialog open={!!editTask} onOpenChange={(o) => !o && setEditTask(null)} title="Edit task">
        {editTask && (
          <div className="flex flex-col gap-3">
            <AssignmentForm initial={editTask} subjects={lookups.subjects} onDone={() => { setEditTask(null); refresh(); }} onCancel={() => setEditTask(null)} />
            <Button variant="ghost" size="sm" className="self-start text-danger" onClick={() => { const t = editTask; setEditTask(null); setConfirm({ title: `Delete “${t.title}”?`, run: () => del.run(() => deleteAssignment(t.id), { onSuccess: () => setConfirm(null) }) }); }}>
              <Trash2 /> Delete task
            </Button>
          </div>
        )}
      </EditDialog>
      <EditDialog open={!!editAtt} onOpenChange={(o) => !o && setEditAtt(null)} title="Edit attendance">
        {editAtt && <AttendanceForm initial={{ ...editAtt, time: undefined }} subjects={lookups.subjects} onDone={() => { setEditAtt(null); refresh(); }} onCancel={() => setEditAtt(null)} />}
      </EditDialog>
      <ConfirmDelete open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)} title={confirm?.title ?? ""} pending={del.pending} onConfirm={() => confirm?.run()} />
    </div>
  );
}
