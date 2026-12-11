// Automatic tracking for Codeforces (official API) and LeetCode (your LeetHub GitHub repo).
// Used by the manual "Sync" buttons, the on-visit background sync and the daily Vercel Cron job.
// Imports are idempotent: a problem/contest is matched by its platform id (or by URL/name against
// records you logged by hand) and never duplicated. Nothing is created that isn't in the source.
import "server-only";
import { db } from "@/lib/db";
import { toLocalDate, toLocalTime } from "@/lib/time";
import { codeforces, type ImportedContest, type ImportedProblem } from "@/lib/integrations";
import { fetchLeetHub, normalizeRepo } from "@/lib/integrations/leethub";
import { activityCreateData } from "@/lib/actions/utils";

export type SyncPlatform = "LEETCODE" | "CODEFORCES";
export type SyncUser = { id: string; timezone: string };
export type SyncOutcome = { platform: SyncPlatform; ok: boolean; problems: number; contests: number; linked: number; skipped?: string; error?: string };

/** Minimum gap between automatic syncs of one profile. */
export const AUTO_SYNC_INTERVAL_MS = 30 * 60 * 1000;

const LABEL: Record<SyncPlatform, string> = { LEETCODE: "LeetCode", CODEFORCES: "Codeforces" };

function slugOf(s: string) {
  return s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function isUniqueViolation(e: unknown) {
  return (e as { code?: string })?.code === "P2002";
}

/** Syncs one platform for one user. Never throws; failures are recorded on the profile. */
export async function syncPlatform(user: SyncUser, platform: SyncPlatform, opts: { onlyIfStale?: boolean } = {}): Promise<SyncOutcome> {
  const base: SyncOutcome = { platform, ok: false, problems: 0, contests: 0, linked: 0 };
  const profile = await db.platformProfile.findUnique({ where: { userId_platform: { userId: user.id, platform } } });
  const source = platform === "LEETCODE" ? normalizeRepo(profile?.sourceRepo) : profile?.handle?.trim();
  if (!profile || !source) return { ...base, skipped: platform === "LEETCODE" ? "Add your LeetHub GitHub repo in Profile first." : "Add your Codeforces handle first." };

  if (opts.onlyIfStale) {
    const last = profile.lastSyncAttemptAt?.getTime() ?? 0;
    if (Date.now() - last < AUTO_SYNC_INTERVAL_MS) return { ...base, ok: true, skipped: "recent" };
    // Claim this sync window so parallel tabs/requests don't all hit the source at once.
    const claimed = await db.platformProfile.updateMany({
      where: { id: profile.id, OR: [{ lastSyncAttemptAt: null }, { lastSyncAttemptAt: { lt: new Date(Date.now() - AUTO_SYNC_INTERVAL_MS) } }] },
      data: { lastSyncAttemptAt: new Date() },
    });
    if (claimed.count === 0) return { ...base, ok: true, skipped: "recent" };
  } else {
    await db.platformProfile.update({ where: { id: profile.id }, data: { lastSyncAttemptAt: new Date() } });
  }

  try {
    let problems: ImportedProblem[] = [];
    let contests: ImportedContest[] = [];
    if (platform === "CODEFORCES") {
      [contests, problems] = await Promise.all([codeforces.fetchContests!(source), codeforces.fetchSolvedProblems!(source)]);
    } else {
      problems = (await fetchLeetHub(source)).problems;
    }
    const res = await importRecords(user, platform, problems, contests);
    await db.platformProfile.update({ where: { id: profile.id }, data: { lastSyncedAt: new Date(), lastSyncError: null } });
    return { ...base, ok: true, ...res };
  } catch (e) {
    const error = `${LABEL[platform]} sync failed: ${(e as Error).message ?? e}`.slice(0, 300);
    console.error("[sync]", platform, user.id, (e as Error).message);
    await db.platformProfile.update({ where: { id: profile.id }, data: { lastSyncError: error } }).catch(() => {});
    return { ...base, error };
  }
}

/** Syncs every connected platform for a user. */
export async function syncAllPlatforms(user: SyncUser, opts: { onlyIfStale?: boolean } = {}) {
  const out: SyncOutcome[] = [];
  for (const p of ["CODEFORCES", "LEETCODE"] as const) out.push(await syncPlatform(user, p, opts));
  return out;
}

export async function importRecords(user: SyncUser, platform: SyncPlatform, problems: ImportedProblem[], contests: ImportedContest[]) {
  const [existingC, existingP] = await Promise.all([
    db.contest.findMany({ where: { userId: user.id, platform }, select: { externalId: true } }),
    db.problem.findMany({ where: { userId: user.id, platform }, select: { id: true, externalId: true, name: true, url: true } }),
  ]);
  const haveC = new Set(existingC.map((c) => c.externalId).filter(Boolean));
  const haveP = new Set(existingP.map((p) => p.externalId).filter(Boolean));
  // Hand-logged problems without a platform id: match them by URL or name so they aren't duplicated.
  const manual = existingP.filter((p) => !p.externalId);
  const manualByKey = new Map<string, string>();
  for (const p of manual) {
    if (p.url) manualByKey.set(p.url.toLowerCase().replace(/\/+$/, ""), p.id);
    manualByKey.set(`name:${slugOf(p.name)}`, p.id);
  }

  let nc = 0;
  let np = 0;
  let linked = 0;
  for (const c of contests) {
    if (haveC.has(c.externalId)) continue;
    try {
      await db.$transaction(async (tx) => {
        const act = await tx.activity.create({
          data: activityCreateData(user, { type: "CONTEST", title: `${LABEL[platform]} contest: ${c.name}`, date: toLocalDate(c.heldAt, user.timezone), time: toLocalTime(c.heldAt, user.timezone), durationMin: 120, source: "IMPORT" }),
        });
        await tx.contest.create({ data: { userId: user.id, activityId: act.id, platform, name: c.name, externalId: c.externalId, rank: c.rank, oldRating: c.oldRating, newRating: c.newRating } });
      });
      nc++;
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
    }
  }

  for (const pr of problems) {
    if (haveP.has(pr.externalId)) continue;
    const manualId = manualByKey.get(pr.url.toLowerCase().replace(/\/+$/, "")) ?? manualByKey.get(`name:${slugOf(pr.name)}`);
    if (manualId) {
      await db.problem.update({ where: { id: manualId }, data: { externalId: pr.externalId, url: pr.url } }).catch((e) => {
        if (!isUniqueViolation(e)) throw e;
      });
      manualByKey.forEach((v, k) => v === manualId && manualByKey.delete(k));
      linked++;
      continue;
    }
    const detail = [LABEL[platform], pr.difficulty ? pr.difficulty[0] + pr.difficulty.slice(1).toLowerCase() : pr.rating ? `rated ${pr.rating}` : null, pr.language].filter(Boolean).join(" · ");
    try {
      await db.$transaction(async (tx) => {
        const act = await tx.activity.create({
          data: activityCreateData(user, {
            type: "PROBLEM",
            title: `Solved: ${pr.name}`,
            description: `${detail} — first accepted submission, imported automatically.`,
            date: toLocalDate(pr.solvedAt, user.timezone),
            time: toLocalTime(pr.solvedAt, user.timezone),
            source: "IMPORT",
          }),
        });
        await tx.problem.create({
          data: {
            userId: user.id,
            activityId: act.id,
            platform,
            name: pr.name.slice(0, 200),
            url: pr.url,
            externalId: pr.externalId,
            problemIndex: pr.problemIndex?.slice(0, 10) ?? null,
            rating: pr.rating ?? null,
            difficulty: pr.difficulty ?? null,
            topics: pr.topics,
            status: "SOLVED",
          },
        });
      });
      np++;
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
    }
  }
  return { problems: np, contests: nc, linked };
}

export function describeOutcome(o: SyncOutcome) {
  if (o.error) return o.error;
  if (o.skipped && o.skipped !== "recent") return o.skipped;
  const parts = [`${o.problems} new problem${o.problems === 1 ? "" : "s"}`];
  if (o.platform === "CODEFORCES") parts.push(`${o.contests} new contest${o.contests === 1 ? "" : "s"}`);
  if (o.linked) parts.push(`${o.linked} matched to entries you logged`);
  return `${LABEL[o.platform]}: ${parts.join(", ")}`;
}
