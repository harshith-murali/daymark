import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { toLocalDate } from "@/lib/time";
import { SESSION_COOKIE, SESSION_TTL_SECONDS, signSession, verifySession } from "./session";

export type CurrentUser = {
  id: string;
  email: string;
  name: string;
  timezone: string;
  isDemo: boolean;
  /** Local date the account was created (scores/consistency never count days before it). */
  createdDate: string;
  settings: {
    theme: string;
    weekStartsOn: number;
    aiProvider: string;
    aiModel: string | null;
    aiIncludeJournal: boolean;
    customMeals: string[];
  };
};

/** Returns the signed-in user, or null. Validates the session version so password changes revoke old sessions. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const jar = await cookies();
  const session = await verifySession(jar.get(SESSION_COOKIE)?.value);
  if (!session) return null;
  const user = await db.user.findUnique({ where: { id: session.sub }, include: { settings: true } });
  if (!user || user.sessionVersion !== session.v) return null;
  const s = user.settings;
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    timezone: user.timezone,
    isDemo: user.isDemo,
    createdDate: toLocalDate(user.createdAt, user.timezone),
    settings: {
      theme: s?.theme ?? "dark",
      weekStartsOn: s?.weekStartsOn ?? 1,
      aiProvider: s?.aiProvider ?? "ollama",
      aiModel: s?.aiModel ?? null,
      aiIncludeJournal: s?.aiIncludeJournal ?? true,
      customMeals: Array.isArray(s?.customMeals) ? (s!.customMeals as string[]) : [],
    },
  };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function startSession(userId: string, version: number) {
  const token = await signSession({ sub: userId, v: version });
  const h = await headers();
  const proto = h.get("x-forwarded-proto") ?? "http";
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: proto === "https",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function endSession() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

// Very small in-memory limiter to slow down password guessing on a single-user local app.
const attempts = new Map<string, { count: number; resetAt: number }>();
export function rateLimit(key: string, max = 8, windowMs = 10 * 60 * 1000) {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || entry.resetAt < now) {
    attempts.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  entry.count += 1;
  return entry.count <= max;
}
export function clearRateLimit(key: string) {
  attempts.delete(key);
}
