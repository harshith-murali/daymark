"use server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { assignmentSchema, attendanceSchema, semesterSchema, subjectSchema } from "@/lib/validation";
import { todayIn, toLocalTime } from "@/lib/time";
import { activityCreateData, activityUpdateData, fail, ok, parse, refresh, safe, type ActionResult } from "./utils";

const KIND_LABEL = { LECTURE: "Lecture", LAB: "Lab", TUTORIAL: "Tutorial" } as const;

export async function saveSemester(id: string | null, input: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const p = parse(semesterSchema, input);
  if (!p.ok) return p.result;
  const d = { ...p.data, startDate: p.data.startDate ?? null, endDate: p.data.endDate ?? null };
  return safe(async () => {
    const result = await db.$transaction(async (tx) => {
      if (d.isCurrent) await tx.semester.updateMany({ where: { userId: user.id }, data: { isCurrent: false } });
      if (id) {
        const r = await tx.semester.updateMany({ where: { id, userId: user.id }, data: d });
        return r.count ? id : null;
      }
      return (await tx.semester.create({ data: { ...d, userId: user.id } })).id;
    });
    if (!result) return fail("Semester not found");
    refresh();
    return ok({ id: result }, "Semester saved");
  });
}

export async function deleteSemester(id: string): Promise<ActionResult> {
  const user = await requireUser();
  return safe(async () => {
    const sem = await db.semester.findFirst({ where: { id, userId: user.id }, include: { subjects: { include: { attendance: true } } } });
    if (!sem) return fail("Semester not found");
    const actIds = sem.subjects.flatMap((s) => s.attendance.map((a) => a.activityId).filter((x): x is string => !!x));
    await db.$transaction([db.activity.deleteMany({ where: { id: { in: actIds }, userId: user.id } }), db.semester.delete({ where: { id } })]);
    refresh();
    return ok(undefined, "Semester deleted");
  });
}

export async function saveSubject(id: string | null, input: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const p = parse(subjectSchema, input);
  if (!p.ok) return p.result;
  const d = { ...p.data, code: p.data.code ?? null, instructor: p.data.instructor ?? null, notes: p.data.notes ?? null };
  return safe(async () => {
    if (!(await db.semester.findFirst({ where: { id: d.semesterId, userId: user.id } }))) return fail("Semester not found");
    if (id) {
      const r = await db.subject.updateMany({ where: { id, userId: user.id }, data: d });
      if (!r.count) return fail("Subject not found");
      refresh();
      return ok({ id }, "Subject saved");
    }
    const s = await db.subject.create({ data: { ...d, userId: user.id } });
    refresh();
    return ok({ id: s.id }, "Subject added");
  });
}

export async function deleteSubject(id: string): Promise<ActionResult> {
  const user = await requireUser();
  return safe(async () => {
    const s = await db.subject.findFirst({ where: { id, userId: user.id }, include: { attendance: true } });
    if (!s) return fail("Subject not found");
    const actIds = s.attendance.map((a) => a.activityId).filter((x): x is string => !!x);
    await db.$transaction([db.activity.deleteMany({ where: { id: { in: actIds }, userId: user.id } }), db.subject.delete({ where: { id } })]);
    refresh();
    return ok(undefined, "Subject deleted");
  });
}

/** Attendance: only PRESENT classes create a timeline activity. */
export async function saveAttendance(id: string | null, input: unknown, source: "MANUAL" | "QUICK_ADD" = "MANUAL"): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const p = parse(attendanceSchema, input);
  if (!p.ok) return p.result;
  const d = p.data;
  return safe(async () => {
    const subject = await db.subject.findFirst({ where: { id: d.subjectId, userId: user.id } });
    if (!subject) return fail("Subject not found");
    const title = `${KIND_LABEL[d.kind]} attended: ${subject.name}`;
    const result = await db.$transaction(async (tx) => {
      let rec = id ? await tx.attendanceRecord.findFirst({ where: { id, userId: user.id } }) : null;
      if (id && !rec) return null;
      let activityId = rec?.activityId ?? null;
      if (d.status === "PRESENT") {
        const actData = { type: "LECTURE" as const, title, date: d.date, time: d.time, durationMin: d.durationMin ?? 60, subjectId: subject.id, description: d.notes ?? null, source };
        if (activityId) await tx.activity.update({ where: { id: activityId }, data: { ...activityUpdateData(user, actData), subjectId: subject.id } });
        else activityId = (await tx.activity.create({ data: activityCreateData(user, actData) })).id;
      } else if (activityId) {
        await tx.attendanceRecord.update({ where: { id: rec!.id }, data: { activityId: null } });
        await tx.activity.delete({ where: { id: activityId } });
        activityId = null;
      }
      const data = { subjectId: subject.id, date: d.date, kind: d.kind, status: d.status, notes: d.notes ?? null, activityId };
      rec = rec ? await tx.attendanceRecord.update({ where: { id: rec.id }, data }) : await tx.attendanceRecord.create({ data: { ...data, userId: user.id } });
      return rec.id;
    });
    if (!result) return fail("Record not found");
    refresh();
    return ok({ id: result }, "Attendance saved");
  });
}

export async function deleteAttendance(id: string): Promise<ActionResult> {
  const user = await requireUser();
  return safe(async () => {
    const rec = await db.attendanceRecord.findFirst({ where: { id, userId: user.id } });
    if (!rec) return fail("Record not found");
    await db.$transaction([
      db.attendanceRecord.delete({ where: { id } }),
      ...(rec.activityId ? [db.activity.deleteMany({ where: { id: rec.activityId, userId: user.id } })] : []),
    ]);
    refresh();
    return ok(undefined, "Attendance removed");
  });
}

const DONE = ["SUBMITTED", "GRADED"];

export async function saveAssignment(id: string | null, input: unknown, source: "MANUAL" | "QUICK_ADD" = "MANUAL"): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const p = parse(assignmentSchema, input);
  if (!p.ok) return p.result;
  const d = p.data;
  return safe(async () => {
    const subject = await db.subject.findFirst({ where: { id: d.subjectId, userId: user.id } });
    if (!subject) return fail("Subject not found");
    const data = {
      subjectId: subject.id,
      title: d.title,
      kind: d.kind,
      dueDate: d.dueDate ?? null,
      status: d.status,
      marks: d.marks ?? null,
      maxMarks: d.maxMarks ?? null,
      weightage: d.weightage ?? null,
      notes: d.notes ?? null,
    };
    const result = await db.$transaction(async (tx) => {
      let rec = id ? await tx.assignment.findFirst({ where: { id, userId: user.id } }) : null;
      if (id && !rec) return null;
      rec = rec ? await tx.assignment.update({ where: { id: rec.id }, data }) : await tx.assignment.create({ data: { ...data, userId: user.id } });
      // Completion appears on the timeline once, when the task is first submitted.
      if (DONE.includes(d.status) && !rec.activityId) {
        const now = new Date();
        const act = await tx.activity.create({
          data: activityCreateData(user, { type: "ASSIGNMENT", title: `Completed: ${d.title} (${subject.name})`, date: todayIn(user.timezone), time: toLocalTime(now, user.timezone), subjectId: subject.id, source }),
        });
        await tx.assignment.update({ where: { id: rec.id }, data: { activityId: act.id } });
      } else if (!DONE.includes(d.status) && rec.activityId) {
        const actId = rec.activityId;
        await tx.assignment.update({ where: { id: rec.id }, data: { activityId: null } });
        await tx.activity.delete({ where: { id: actId } });
      }
      return rec.id;
    });
    if (!result) return fail("Task not found");
    refresh();
    return ok({ id: result }, "Task saved");
  });
}

export async function deleteAssignment(id: string): Promise<ActionResult> {
  const user = await requireUser();
  return safe(async () => {
    const rec = await db.assignment.findFirst({ where: { id, userId: user.id } });
    if (!rec) return fail("Task not found");
    await db.$transaction([
      db.assignment.delete({ where: { id } }),
      ...(rec.activityId ? [db.activity.deleteMany({ where: { id: rec.activityId, userId: user.id } })] : []),
    ]);
    refresh();
    return ok(undefined, "Task deleted");
  });
}
