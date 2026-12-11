import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { EXPORT_TABLES } from "@/lib/export-tables";
import { PageHeader } from "@/components/ui/misc";
import { SettingsNav } from "../nav";
import { ExportPanel } from "../settings-client";

export const metadata: Metadata = { title: "Data Export" };

export default async function Page() {
  const user = await requireUser();
  const w = { where: { userId: user.id } };
  const [activities, journal, reflections, nutrition, foods, workouts, problems, contests, habits, habitCompletions, attendance, assignments, projects, goals, categories, weeklyReviews, achievements] = await Promise.all([
    db.activity.count(w), db.journalEntry.count(w), db.dailyJournal.count(w), db.nutritionLog.count(w), db.foodItem.count(w), db.workout.count(w), db.problem.count(w), db.contest.count(w), db.habit.count(w), db.habitCompletion.count(w), db.attendanceRecord.count(w), db.assignment.count(w), db.project.count(w), db.goal.count(w), db.category.count(w), db.weeklyReview.count(w), db.achievement.count(w),
  ]);
  const counts = { activities, journal, reflections, nutrition, foods, workouts, problems, contests, habits, habitCompletions, attendance, assignments, projects, goals, categories, weeklyReviews, achievements };
  return (
    <div className="max-w-3xl">
      <PageHeader title="Settings" description="Your data is yours. Export it any time.">
        <SettingsNav value="export" />
      </PageHeader>
      <ExportPanel tables={EXPORT_TABLES} counts={counts} />
    </div>
  );
}
