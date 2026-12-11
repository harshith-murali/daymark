import type { Metadata } from "next";
import { FolderGit2 } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getLookups } from "@/lib/actions/lookups";
import { getTimeline } from "@/lib/queries/timeline";
import { addDays, todayIn } from "@/lib/time";
import { MODULES } from "@/lib/constants";
import { Card, CardHeader, EmptyState, ModuleIcon, PageHeader } from "@/components/ui/misc";
import { LogCard } from "@/components/app/inline-log";
import { TimelineList } from "@/components/app/timeline";
import { ProjectList, type ProjectView } from "./project-list";

export const metadata: Metadata = { title: "Projects" };

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const today = todayIn(user.timezone);
  const [lookups, projects, totals, recent30, last] = await Promise.all([
    getLookups(),
    db.project.findMany({ where: { userId: user.id }, orderBy: [{ status: "asc" }, { name: "asc" }] }),
    db.activity.groupBy({ by: ["projectId"], where: { userId: user.id, type: "PROJECT", projectId: { not: null }, localDate: { lte: today } }, _sum: { durationMin: true }, _count: { _all: true } }),
    db.activity.groupBy({ by: ["projectId"], where: { userId: user.id, type: "PROJECT", projectId: { not: null }, localDate: { gte: addDays(today, -29), lte: today } }, _sum: { durationMin: true } }),
    db.activity.groupBy({ by: ["projectId"], where: { userId: user.id, type: "PROJECT", projectId: { not: null }, localDate: { lte: today } }, _max: { localDate: true } }),
  ]);
  const selected = projects.find((p) => p.id === sp.project) ?? null;
  const items = await getTimeline(user, { from: "2000-01-01", to: today, types: ["PROJECT"], projectId: selected?.id, take: 200 });
  const views: ProjectView[] = projects.map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    status: p.status,
    color: p.color,
    repoUrl: p.repoUrl,
    techStack: (p.techStack as string[] | null) ?? [],
    totalMin: totals.find((t) => t.projectId === p.id)?._sum.durationMin ?? 0,
    sessions: totals.find((t) => t.projectId === p.id)?._count._all ?? 0,
    min30: recent30.find((t) => t.projectId === p.id)?._sum.durationMin ?? 0,
    lastDate: last.find((t) => t.projectId === p.id)?._max.localDate ?? null,
  }));
  const color = MODULES.projects.color;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Projects" description="Track time and progress on what you're building." icon={<ModuleIcon color={color} size="lg"><FolderGit2 /></ModuleIcon>} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1fr]">
        <ProjectList projects={views} selectedId={selected?.id ?? null} today={today} />
        <div className="flex flex-col gap-4">
          <LogCard title="Log project work" k="project" lookups={lookups} preset={selected ? { projectId: selected.id } : undefined} defaultOpen={projects.length > 0} icon={<FolderGit2 className="size-4" style={{ color }} />} />
          <Card className="p-3 md:p-4">
            <CardHeader title={selected ? `${selected.name} · work log` : "All project work"} className="mb-1 p-0 px-1" />
            <TimelineList items={items} empty={<EmptyState icon={<FolderGit2 />} title="No project work logged" description={projects.length ? "Log a session above." : "Create a project first."} />} />
          </Card>
        </div>
      </div>
    </div>
  );
}
