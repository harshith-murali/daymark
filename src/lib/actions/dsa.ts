"use server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { contestSchema, platformProfileSchema, problemSchema, revisionSchema } from "@/lib/validation";
import { PLATFORM_LABEL } from "@/lib/constants";
import { addDays, todayIn } from "@/lib/time";
import { describeOutcome, syncAllPlatforms, syncPlatform, type SyncOutcome } from "@/lib/sync/platforms";
import { normalizeRepo } from "@/lib/integrations/leethub-parse";
import { activityCreateData, activityUpdateData, fail, ok, parse, refresh, safe, type ActionResult } from "./utils";

/** Spaced-repetition intervals (days) after each successive revision. */
const INTERVALS = [1, 3, 7, 14, 30, 60];

export async function saveProblem(id: string | null, input: unknown, source: "MANUAL" | "QUICK_ADD" = "MANUAL"): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const p = parse(problemSchema, input);
  if (!p.ok) return p.result;
  const d = p.data;
  return safe(async () => {
    const verb = d.status === "SOLVED" ? "Solved" : d.status === "ATTEMPTED" ? "Attempted" : "To revisit";
    const title = `${verb}: ${d.name}`;
    const detail = {
      platform: d.platform,
      name: d.name,
      url: d.url ?? null,
      externalId: d.externalId ?? null,
      problemIndex: d.problemIndex ?? null,
      topics: d.topics,
      difficulty: d.difficulty ?? null,
      rating: d.rating ?? null,
      status: d.status,
      timeTakenMin: d.timeTakenMin ?? null,
      approach: d.approach ?? null,
      notes: d.notes ?? null,
      timeComplexity: d.timeComplexity ?? null,
      spaceComplexity: d.spaceComplexity ?? null,
    };
    const schedule = d.scheduleRevision || d.status === "REVISIT";
    if (id) {
      const prob = await db.problem.findFirst({ where: { id, userId: user.id } });
      if (!prob) return fail("Problem not found");
      await db.$transaction([
        db.activity.update({ where: { id: prob.activityId }, data: activityUpdateData(user, { date: d.date, time: d.time, title, durationMin: d.timeTakenMin ?? null }) }),
        db.problem.update({
          where: { id },
          data: {
            ...detail,
            ...(schedule && prob.revisionStatus === "NONE" ? { revisionStatus: "SCHEDULED" as const, nextRevisionDate: addDays(d.date, INTERVALS[0]) } : {}),
            ...(!schedule && prob.revisionStatus === "SCHEDULED" && prob.revisionCount === 0 ? { revisionStatus: "NONE" as const, nextRevisionDate: null } : {}),
          },
        }),
      ]);
      refresh();
      return ok({ id }, "Problem updated");
    }
    const created = await db.$transaction(async (tx) => {
      const act = await tx.activity.create({ data: activityCreateData(user, { type: "PROBLEM", title, date: d.date, time: d.time, durationMin: d.timeTakenMin ?? null, source }) });
      return tx.problem.create({
        data: {
          ...detail,
          userId: user.id,
          activityId: act.id,
          revisionStatus: schedule ? "SCHEDULED" : "NONE",
          nextRevisionDate: schedule ? addDays(d.date, INTERVALS[0]) : null,
        },
      });
    });
    refresh();
    return ok({ id: created.id }, `${PLATFORM_LABEL[d.platform]} problem logged`);
  });
}

export async function logRevision(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const p = parse(revisionSchema, input);
  if (!p.ok) return p.result;
  const d = p.data;
  return safe(async () => {
    const prob = await db.problem.findFirst({ where: { id: d.problemId, userId: user.id } });
    if (!prob) return fail("Problem not found");
    const count = prob.revisionCount + 1;
    const mastered = (d.confidence ?? 3) >= 5 && count >= 3;
    const interval = INTERVALS[Math.min(count, INTERVALS.length - 1)] * ((d.confidence ?? 3) <= 2 ? 0.5 : 1);
    await db.$transaction(async (tx) => {
      const act = await tx.activity.create({
        data: activityCreateData(user, { type: "REVISION", title: `Revised: ${prob.name}`, date: d.date, time: d.time, durationMin: d.durationMin ?? null, description: d.notes ?? null }),
      });
      await tx.problemRevision.create({ data: { userId: user.id, problemId: prob.id, activityId: act.id, confidence: d.confidence ?? null, notes: d.notes ?? null } });
      await tx.problem.update({
        where: { id: prob.id },
        data: {
          revisionCount: count,
          revisionStatus: mastered ? "MASTERED" : "SCHEDULED",
          nextRevisionDate: mastered ? null : addDays(d.date, Math.max(1, Math.round(interval))),
        },
      });
    });
    refresh();
    return ok(undefined, mastered ? "Marked as mastered" : "Revision logged");
  });
}

export async function setRevisionStatus(problemId: string, status: "NONE" | "SCHEDULED" | "MASTERED"): Promise<ActionResult> {
  const user = await requireUser();
  return safe(async () => {
    const today = todayIn(user.timezone);
    const r = await db.problem.updateMany({
      where: { id: problemId, userId: user.id },
      data: { revisionStatus: status, nextRevisionDate: status === "SCHEDULED" ? today : null },
    });
    if (!r.count) return fail("Problem not found");
    refresh();
    return ok(undefined, "Revision status updated");
  });
}

export async function saveContest(id: string | null, input: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const p = parse(contestSchema, input);
  if (!p.ok) return p.result;
  const d = p.data;
  return safe(async () => {
    const title = `${PLATFORM_LABEL[d.platform]} contest: ${d.name}`;
    const detail = {
      platform: d.platform,
      name: d.name,
      externalId: d.externalId ?? null,
      rank: d.rank ?? null,
      totalParticipants: d.totalParticipants ?? null,
      solved: d.solved ?? null,
      totalProblems: d.totalProblems ?? null,
      oldRating: d.oldRating ?? null,
      newRating: d.newRating ?? null,
      performance: d.performance ?? null,
    };
    if (id) {
      const c = await db.contest.findFirst({ where: { id, userId: user.id } });
      if (!c) return fail("Contest not found");
      await db.$transaction([
        db.activity.update({ where: { id: c.activityId }, data: activityUpdateData(user, { date: d.date, time: d.time, title, durationMin: d.durationMin ?? null, description: d.notes ?? null }) }),
        db.contest.update({ where: { id }, data: detail }),
      ]);
      refresh();
      return ok({ id }, "Contest updated");
    }
    const created = await db.$transaction(async (tx) => {
      const act = await tx.activity.create({ data: activityCreateData(user, { type: "CONTEST", title, date: d.date, time: d.time, durationMin: d.durationMin ?? null, description: d.notes ?? null }) });
      return tx.contest.create({ data: { ...detail, userId: user.id, activityId: act.id } });
    });
    refresh();
    return ok({ id: created.id }, "Contest logged");
  });
}

export async function savePlatformProfile(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const p = parse(platformProfileSchema, input);
  if (!p.ok) return p.result;
  const { platform, ...rest } = p.data;
  return safe(async () => {
    const sourceRepo = rest.sourceRepo ? normalizeRepo(rest.sourceRepo) : null;
    if (rest.sourceRepo && !sourceRepo) return fail("Enter the repo as owner/name or its GitHub URL", { sourceRepo: "Use owner/name, e.g. harshith-murali/leetcode-submissions" });
    const handle = rest.handle?.replace(/^https?:\/\/[^/]+\/(u\/|profile\/)?/i, "").replace(/\/+$/, "") || null;
    const data = { ...rest, handle, sourceRepo, globalRanking: rest.globalRanking ?? null, lastSyncError: null, lastSyncAttemptAt: null };
    await db.platformProfile.upsert({ where: { userId_platform: { userId: user.id, platform } }, create: { userId: user.id, platform, ...data }, update: data });
    refresh();
    return ok(undefined, "Profile saved");
  });
}

/** Manual "Sync now" for one platform (Codeforces official API / LeetCode via LeetHub repo). */
export async function syncPlatformNow(platform: "LEETCODE" | "CODEFORCES"): Promise<ActionResult<SyncOutcome>> {
  const user = await requireUser();
  if (platform !== "LEETCODE" && platform !== "CODEFORCES") return fail("Unsupported platform");
  const o = await syncPlatform(user, platform);
  if (o.skipped) return fail(o.skipped);
  if (!o.ok) return fail(o.error ?? "Sync failed");
  refresh();
  return ok(o, describeOutcome(o));
}

/** Kept for existing callers. */
export async function syncCodeforces() {
  return syncPlatformNow("CODEFORCES");
}

/** Background sync on app visits, throttled per profile (see AUTO_SYNC_INTERVAL_MS). */
export async function autoSyncPlatforms(): Promise<{ imported: number; messages: string[] }> {
  const user = await requireUser();
  if (user.isDemo) return { imported: 0, messages: [] };
  const out = await syncAllPlatforms(user, { onlyIfStale: true });
  const imported = out.reduce((n, o) => n + o.problems + o.contests + o.linked, 0);
  if (imported > 0) refresh();
  return { imported, messages: out.filter((o) => o.ok && !o.skipped && o.problems + o.contests + o.linked > 0).map(describeOutcome) };
}
