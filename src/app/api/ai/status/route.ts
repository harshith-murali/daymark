import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { resolveModel } from "@/lib/ai";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { status } = await resolveModel(user);
  return NextResponse.json(status, { headers: { "cache-control": "no-store" } });
}
