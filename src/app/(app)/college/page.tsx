import type { Metadata } from "next";
import { GraduationCap } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getLookups } from "@/lib/actions/lookups";
import { addDays, todayIn } from "@/lib/time";
import { MODULES } from "@/lib/constants";
import { ModuleIcon, PageHeader } from "@/components/ui/misc";
import { CollegeView, type SubjectView } from "./college-view";

export const metadata: Metadata = { title: "College" };

export default async function CollegePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const today = todayIn(user.timezone);
  const semesters = await db.semester.findMany({ where: { userId: user.id }, orderBy: [{ isCurrent: "desc" }, { startDate: "desc" }, { createdAt: "desc" }] });
  const semester = semesters.find((s) => s.id === sp.semester) ?? semesters[0] ?? null;
  const [lookups, subjects, assignments, attendance, study] = await Promise.all([
    getLookups(),
    semester ? db.subject.findMany({ where: { userId: user.id, semesterId: semester.id }, orderBy: { name: "asc" } }) : Promise.resolve([]),
    semester ? db.assignment.findMany({ where: { userId: user.id, subject: { semesterId: semester.id } }, include: { subject: { select: { name: true, color: true } } }, orderBy: [{ dueDate: "asc" }] }) : Promise.resolve([]),
    semester ? db.attendanceRecord.findMany({ where: { userId: user.id, subject: { semesterId: semester.id } }, include: { subject: { select: { name: true, color: true } }, activity: { select: { durationMin: true } } }, orderBy: { date: "desc" } }) : Promise.resolve([]),
    semester ? db.activity.groupBy({ by: ["subjectId"], where: { userId: user.id, type: "STUDY", subject: { semesterId: semester.id }, localDate: { lte: today } }, _sum: { durationMin: true }, _count: { _all: true } }) : Promise.resolve([]),
  ]);
  const study30 = semester ? await db.activity.groupBy({ by: ["subjectId"], where: { userId: user.id, type: "STUDY", subject: { semesterId: semester.id }, localDate: { gte: addDays(today, -29), lte: today } }, _sum: { durationMin: true } }) : [];

  const subjectViews: SubjectView[] = subjects.map((s) => {
    const recs = attendance.filter((a) => a.subjectId === s.id && a.date <= today);
    const present = recs.filter((a) => a.status === "PRESENT").length;
    const absent = recs.filter((a) => a.status === "ABSENT").length;
    const held = present + absent;
    const target = (semester?.attendanceTarget ?? 75) / 100;
    // Classes needed to reach target, or classes that can be missed while staying at/above it.
    const need = held && present / held < target ? Math.ceil((target * held - present) / (1 - target)) : 0;
    const canMiss = held && present / held >= target ? Math.floor(present / target - held) : 0;
    const graded = assignments.filter((a) => a.subjectId === s.id && a.marks != null && a.maxMarks);
    const st = study.find((x) => x.subjectId === s.id);
    return {
      id: s.id,
      name: s.name,
      code: s.code,
      credits: s.credits,
      instructor: s.instructor,
      color: s.color,
      notes: s.notes,
      present,
      absent,
      held,
      pct: held ? present / held : null,
      need,
      canMiss,
      marks: graded.length ? { got: graded.reduce((x, a) => x + a.marks!, 0), max: graded.reduce((x, a) => x + a.maxMarks!, 0), n: graded.length } : null,
      pending: assignments.filter((a) => a.subjectId === s.id && (a.status === "PENDING" || a.status === "IN_PROGRESS")).length,
      studyMin: st?._sum.durationMin ?? 0,
      studySessions: st?._count._all ?? 0,
      study30: study30.find((x) => x.subjectId === s.id)?._sum.durationMin ?? 0,
    };
  });

  return (
    <div>
      <PageHeader title="College" description="Semesters, subjects, attendance, assignments, exams and marks." icon={<ModuleIcon color={MODULES.college.color} size="lg"><GraduationCap /></ModuleIcon>} />
      <CollegeView
        today={today}
        lookups={lookups}
        semesters={semesters.map((s) => ({ id: s.id, name: s.name, startDate: s.startDate, endDate: s.endDate, isCurrent: s.isCurrent, attendanceTarget: s.attendanceTarget }))}
        semesterId={semester?.id ?? null}
        subjects={subjectViews}
        assignments={assignments.map((a) => ({ id: a.id, subjectId: a.subjectId, subject: a.subject.name, color: a.subject.color, title: a.title, kind: a.kind, dueDate: a.dueDate, status: a.status, marks: a.marks, maxMarks: a.maxMarks, weightage: a.weightage, notes: a.notes }))}
        attendance={attendance.slice(0, 60).map((a) => ({ id: a.id, subjectId: a.subjectId, subject: a.subject.name, color: a.subject.color, date: a.date, kind: a.kind, status: a.status, notes: a.notes, durationMin: a.activity?.durationMin ?? null }))}
      />
    </div>
  );
}
