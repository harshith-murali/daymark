"use client";
import * as React from "react";
import { assignmentSchema, attendanceSchema, semesterSchema, subjectSchema } from "@/lib/validation";
import { saveAssignment, saveAttendance, saveSemester, saveSubject } from "@/lib/actions/college";
import { useAction } from "@/components/app/use-action";
import { useNow } from "@/components/app/user-context";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormActions, MoreDetails, WhenFields, errorOf, grid2, grid3, useZodForm } from "./common";
import type { Lookups } from "@/lib/actions/lookups";

type Subject = Lookups["subjects"][number];
const n = (v: number | null | undefined) => (v === null || v === undefined ? ("" as unknown as number) : v);

function SubjectSelect({ subjects, ...props }: { subjects: Subject[] } & React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <Select {...props}>
      <option value="">Select subject…</option>
      {subjects.map((s) => (
        <option key={s.id} value={s.id}>
          {s.name}
          {s.code ? ` (${s.code})` : ""}
          {!s.current ? ` · ${s.semester}` : ""}
        </option>
      ))}
    </Select>
  );
}

export type AttendanceInitial = Partial<{ id: string; subjectId: string; date: string; time: string; kind: "LECTURE" | "LAB" | "TUTORIAL"; status: "PRESENT" | "ABSENT" | "CANCELLED"; durationMin: number | null; notes: string | null }>;

export function AttendanceForm({ initial, subjects, onDone, onCancel, source = "MANUAL" }: { initial?: AttendanceInitial; subjects: Subject[]; onDone?: () => void; onCancel?: () => void; source?: "MANUAL" | "QUICK_ADD" }) {
  const now = useNow()();
  const form = useZodForm(attendanceSchema, {
    subjectId: initial?.subjectId ?? subjects.find((s) => s.current)?.id ?? "",
    date: initial?.date ?? now.date,
    time: initial?.time ?? now.time,
    kind: initial?.kind ?? "LECTURE",
    status: initial?.status ?? "PRESENT",
    durationMin: n(initial?.durationMin ?? 60),
    notes: initial?.notes ?? "",
  });
  const { pending, run } = useAction();
  const onSubmit = form.handleSubmit((v) => run(() => saveAttendance(initial?.id ?? null, v, source), { setError: form.setError as never, onSuccess: onDone }));
  if (!subjects.length) return <p className="text-[13px] text-muted">Add a semester and subjects on the College page first.</p>;
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
      <Field label="Subject" error={errorOf(form, "subjectId")}>
        <SubjectSelect subjects={subjects} {...form.register("subjectId")} />
      </Field>
      <div className={grid3}>
        <Field label="Class">
          <Select {...form.register("kind")}>
            <option value="LECTURE">Lecture</option>
            <option value="LAB">Lab</option>
            <option value="TUTORIAL">Tutorial</option>
          </Select>
        </Field>
        <Field label="Status">
          <Select {...form.register("status")}>
            <option value="PRESENT">Present</option>
            <option value="ABSENT">Absent</option>
            <option value="CANCELLED">Cancelled</option>
          </Select>
        </Field>
        <Field label="Duration (min)">
          <Input type="number" {...form.register("durationMin")} />
        </Field>
      </div>
      <WhenFields form={form} />
      <Field label="Notes">
        <Input {...form.register("notes")} />
      </Field>
      <FormActions pending={pending} onCancel={onCancel} submitLabel={initial?.id ? "Save changes" : "Record class"} />
    </form>
  );
}

export type AssignmentInitial = Partial<{
  id: string;
  subjectId: string;
  title: string;
  kind: "ASSIGNMENT" | "LAB" | "QUIZ" | "INTERNAL" | "MIDTERM" | "FINAL" | "PROJECT";
  dueDate: string | null;
  status: "PENDING" | "IN_PROGRESS" | "SUBMITTED" | "GRADED";
  marks: number | null;
  maxMarks: number | null;
  weightage: number | null;
  notes: string | null;
}>;

export function AssignmentForm({ initial, subjects, compact, onDone, onCancel, source = "MANUAL" }: { initial?: AssignmentInitial; subjects: Subject[]; compact?: boolean; onDone?: () => void; onCancel?: () => void; source?: "MANUAL" | "QUICK_ADD" }) {
  const form = useZodForm(assignmentSchema, {
    subjectId: initial?.subjectId ?? subjects.find((s) => s.current)?.id ?? "",
    title: initial?.title ?? "",
    kind: initial?.kind ?? "ASSIGNMENT",
    dueDate: initial?.dueDate ?? "",
    status: initial?.status ?? "PENDING",
    marks: n(initial?.marks),
    maxMarks: n(initial?.maxMarks),
    weightage: n(initial?.weightage),
    notes: initial?.notes ?? "",
  });
  const { pending, run } = useAction();
  const onSubmit = form.handleSubmit((v) => run(() => saveAssignment(initial?.id ?? null, v, source), { setError: form.setError as never, onSuccess: onDone }));
  if (!subjects.length) return <p className="text-[13px] text-muted">Add a semester and subjects on the College page first.</p>;
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
      <div className={grid2}>
        <Field label="Title" error={errorOf(form, "title")}>
          <Input autoFocus {...form.register("title")} />
        </Field>
        <Field label="Subject" error={errorOf(form, "subjectId")}>
          <SubjectSelect subjects={subjects} {...form.register("subjectId")} />
        </Field>
      </div>
      <div className={grid3}>
        <Field label="Type">
          <Select {...form.register("kind")}>
            <option value="ASSIGNMENT">Assignment</option>
            <option value="LAB">Lab work</option>
            <option value="QUIZ">Quiz</option>
            <option value="INTERNAL">Internal assessment</option>
            <option value="MIDTERM">Mid-term exam</option>
            <option value="FINAL">Final exam</option>
            <option value="PROJECT">Project</option>
          </Select>
        </Field>
        <Field label="Due / exam date">
          <Input type="date" {...form.register("dueDate")} />
        </Field>
        <Field label="Status">
          <Select {...form.register("status")}>
            <option value="PENDING">Pending</option>
            <option value="IN_PROGRESS">In progress</option>
            <option value="SUBMITTED">Submitted / done</option>
            <option value="GRADED">Graded</option>
          </Select>
        </Field>
      </div>
      <MoreDetails label="Marks & notes" defaultOpen={!compact && (initial?.marks != null || !!initial?.notes)}>
        <div className={grid3}>
          <Field label="Marks">
            <Input type="number" step="any" {...form.register("marks")} />
          </Field>
          <Field label="Out of">
            <Input type="number" step="any" {...form.register("maxMarks")} />
          </Field>
          <Field label="Weightage %">
            <Input type="number" step="any" {...form.register("weightage")} />
          </Field>
        </div>
        <Field label="Notes">
          <Textarea rows={2} {...form.register("notes")} />
        </Field>
      </MoreDetails>
      <FormActions pending={pending} onCancel={onCancel} submitLabel={initial?.id ? "Save changes" : "Add task"} />
    </form>
  );
}

export function SemesterForm({ initial, onDone, onCancel }: { initial?: Partial<{ id: string; name: string; startDate: string | null; endDate: string | null; isCurrent: boolean; attendanceTarget: number }>; onDone?: () => void; onCancel?: () => void }) {
  const form = useZodForm(semesterSchema, {
    name: initial?.name ?? "",
    startDate: initial?.startDate ?? "",
    endDate: initial?.endDate ?? "",
    isCurrent: initial?.isCurrent ?? true,
    attendanceTarget: initial?.attendanceTarget ?? 75,
  });
  const { pending, run } = useAction();
  const onSubmit = form.handleSubmit((v) => run(() => saveSemester(initial?.id ?? null, v), { setError: form.setError as never, onSuccess: onDone }));
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
      <div className={grid2}>
        <Field label="Name" error={errorOf(form, "name")}>
          <Input autoFocus placeholder="Semester 5" {...form.register("name")} />
        </Field>
        <Field label="Attendance target %">
          <Input type="number" {...form.register("attendanceTarget")} />
        </Field>
      </div>
      <div className={grid2}>
        <Field label="Starts">
          <Input type="date" {...form.register("startDate")} />
        </Field>
        <Field label="Ends">
          <Input type="date" {...form.register("endDate")} />
        </Field>
      </div>
      <FormActions pending={pending} onCancel={onCancel} extra={<Checkbox label="Current semester" {...form.register("isCurrent")} />} />
    </form>
  );
}

export function SubjectForm({ semesterId, initial, onDone, onCancel }: { semesterId: string; initial?: Partial<{ id: string; name: string; code: string | null; credits: number; instructor: string | null; color: string; notes: string | null }>; onDone?: () => void; onCancel?: () => void }) {
  const form = useZodForm(subjectSchema, {
    semesterId,
    name: initial?.name ?? "",
    code: initial?.code ?? "",
    credits: initial?.credits ?? 3,
    instructor: initial?.instructor ?? "",
    color: initial?.color ?? "#2dd4bf",
    notes: initial?.notes ?? "",
  });
  const { pending, run } = useAction();
  const onSubmit = form.handleSubmit((v) => run(() => saveSubject(initial?.id ?? null, v), { setError: form.setError as never, onSuccess: onDone }));
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
      <div className={grid2}>
        <Field label="Subject" error={errorOf(form, "name")}>
          <Input autoFocus placeholder="Operating Systems" {...form.register("name")} />
        </Field>
        <Field label="Code">
          <Input placeholder="CS301" {...form.register("code")} />
        </Field>
      </div>
      <div className={grid3}>
        <Field label="Credits">
          <Input type="number" step="any" {...form.register("credits")} />
        </Field>
        <Field label="Instructor">
          <Input {...form.register("instructor")} />
        </Field>
        <Field label="Color" error={errorOf(form, "color")}>
          <Input type="color" className="h-8 p-1" {...form.register("color")} />
        </Field>
      </div>
      <Field label="Notes">
        <Textarea rows={3} {...form.register("notes")} />
      </Field>
      <FormActions pending={pending} onCancel={onCancel} />
    </form>
  );
}
