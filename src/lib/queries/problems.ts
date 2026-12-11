import "server-only";
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth";
import { toLocalTime } from "@/lib/time";
import type { Prisma } from "@/generated/prisma/client";

export type ProblemView = {
  id: string;
  activityId: string;
  platform: string;
  name: string;
  url: string | null;
  externalId: string | null;
  problemIndex: string | null;
  difficulty: "EASY" | "MEDIUM" | "HARD" | null;
  rating: number | null;
  status: "SOLVED" | "ATTEMPTED" | "REVISIT";
  topics: string[];
  timeTakenMin: number | null;
  approach: string | null;
  notes: string | null;
  timeComplexity: string | null;
  spaceComplexity: string | null;
  revisionStatus: "NONE" | "SCHEDULED" | "MASTERED";
  nextRevisionDate: string | null;
  revisionCount: number;
  date: string;
  time: string;
  source: string;
  revisions: { id: string; date: string; confidence: number | null; notes: string | null }[];
};

export async function getProblems(user: CurrentUser, where: Prisma.ProblemWhereInput = {}, take = 1000): Promise<ProblemView[]> {
  const rows = await db.problem.findMany({
    where: { userId: user.id, ...where },
    include: { activity: { select: { localDate: true, occurredAt: true, source: true } }, revisions: { include: { activity: { select: { localDate: true } } }, orderBy: { activity: { occurredAt: "desc" } } } },
    orderBy: { activity: { occurredAt: "desc" } },
    take,
  });
  return rows.map((p) => ({
    id: p.id,
    activityId: p.activityId,
    platform: p.platform,
    name: p.name,
    url: p.url,
    externalId: p.externalId,
    problemIndex: p.problemIndex,
    difficulty: p.difficulty,
    rating: p.rating,
    status: p.status,
    topics: (p.topics as string[]) ?? [],
    timeTakenMin: p.timeTakenMin,
    approach: p.approach,
    notes: p.notes,
    timeComplexity: p.timeComplexity,
    spaceComplexity: p.spaceComplexity,
    revisionStatus: p.revisionStatus,
    nextRevisionDate: p.nextRevisionDate,
    revisionCount: p.revisionCount,
    date: p.activity.localDate,
    time: toLocalTime(p.activity.occurredAt, user.timezone),
    source: p.activity.source,
    revisions: p.revisions.map((r) => ({ id: r.id, date: r.activity.localDate, confidence: r.confidence, notes: r.notes })),
  }));
}
