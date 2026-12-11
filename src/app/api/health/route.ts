import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ollamaProvider } from "@/lib/ai/ollama";

// Public liveness check: reports only whether the database and AI server answer, never any data or config.
export async function GET() {
  const started = Date.now();
  try {
    await db.$queryRawUnsafe("SELECT 1");
    const ai = await ollamaProvider.status(null);
    return NextResponse.json({ ok: true, db: "ok", ai: ai.available ? "ok" : "unavailable", ms: Date.now() - started }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    console.error("[health] database check failed:", (e as Error).message);
    return NextResponse.json({ ok: false, db: "unreachable" }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
