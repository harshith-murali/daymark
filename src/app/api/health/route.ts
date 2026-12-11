import { NextResponse } from "next/server";
import { db } from "@/lib/db";

// Public liveness check: reports only whether the database answers, never any data or config.
export async function GET() {
  const started = Date.now();
  try {
    await db.$queryRawUnsafe("SELECT 1");
    return NextResponse.json({ ok: true, db: "ok", ms: Date.now() - started }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    console.error("[health] database check failed:", (e as Error).message);
    return NextResponse.json({ ok: false, db: "unreachable" }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
