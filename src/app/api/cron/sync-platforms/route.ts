import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { syncAllPlatforms } from "@/lib/sync/platforms";
import { refresh } from "@/lib/actions/utils";

// Daily safety-net sync, called by Vercel Cron (see vercel.json). Vercel sends
// `Authorization: Bearer $CRON_SECRET`; anything else is rejected.
export const maxDuration = 300;
export const dynamic = "force-dynamic";

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

export async function GET(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const users = await db.user.findMany({
    where: { isDemo: false, platformProfiles: { some: { OR: [{ platform: "CODEFORCES", handle: { not: null } }, { platform: "LEETCODE", sourceRepo: { not: null } }] } } },
    select: { id: true, timezone: true },
  });
  let problems = 0;
  let contests = 0;
  let failures = 0;
  for (const u of users) {
    for (const o of await syncAllPlatforms(u)) {
      problems += o.problems + o.linked;
      contests += o.contests;
      if (o.error) failures++;
    }
  }
  if (problems + contests > 0) refresh();
  // Counts only — no personal data in the response.
  return NextResponse.json({ ok: failures === 0, users: users.length, problems, contests, failures });
}
