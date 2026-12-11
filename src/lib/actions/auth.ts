"use server";
import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { clearRateLimit, endSession, rateLimit, requireUser, startSession } from "@/lib/auth";
import { loginSchema, passwordSchema, signupSchema } from "@/lib/validation";
import { isValidTimeZone } from "@/lib/time";
import { createDefaultsForUser } from "@/lib/defaults";
import { fail, ok, parse, safe, type ActionResult } from "./utils";

export async function signup(input: unknown): Promise<ActionResult> {
  const p = parse(signupSchema, input);
  if (!p.ok) return p.result;
  const { name, email, password } = p.data;
  const timezone = isValidTimeZone(p.data.timezone) ? p.data.timezone : "UTC";
  // On a public deployment, SIGNUP_ALLOWED_EMAILS limits who can create an account
  // (comma-separated; "none" closes sign-ups). Unset = open.
  const allow = process.env.SIGNUP_ALLOWED_EMAILS?.trim();
  if (allow && !allow.toLowerCase().split(",").map((x) => x.trim()).includes(email.toLowerCase())) {
    return fail("Sign-ups are closed on this Daymark instance.");
  }
  const existing = await db.user.findUnique({ where: { email } });
  if (existing) return fail("An account with this email already exists.", { email: "Email already registered" });
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await db.user.create({ data: { name, email, passwordHash, timezone, settings: { create: {} } } });
  await createDefaultsForUser(user.id);
  await startSession(user.id, user.sessionVersion);
  redirect("/");
}

export async function login(input: unknown, next?: string): Promise<ActionResult> {
  const p = parse(loginSchema, input);
  if (!p.ok) return p.result;
  const ip = (await headers()).get("x-forwarded-for") ?? "local";
  const key = `${p.data.email}|${ip}`;
  if (!rateLimit(key)) return fail("Too many attempts. Please wait a few minutes and try again.");
  const user = await db.user.findUnique({ where: { email: p.data.email } });
  // Always run bcrypt to keep timing similar for unknown emails.
  const valid = await bcrypt.compare(p.data.password, user?.passwordHash ?? "$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvali");
  if (!user || !valid) return fail("Incorrect email or password.");
  clearRateLimit(key);
  await startSession(user.id, user.sessionVersion);
  const dest = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
  redirect(dest);
}

export async function logout() {
  await endSession();
  redirect("/login");
}

export async function changePassword(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const p = parse(passwordSchema, input);
  if (!p.ok) return p.result;
  return safe(async () => {
    const record = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    if (!(await bcrypt.compare(p.data.current, record.passwordHash))) return fail("Current password is incorrect.", { current: "Incorrect password" });
    const updated = await db.user.update({
      where: { id: user.id },
      data: { passwordHash: await bcrypt.hash(p.data.next, 12), sessionVersion: { increment: 1 } },
    });
    // Other sessions are revoked by the version bump; keep this one signed in.
    await startSession(updated.id, updated.sessionVersion);
    return ok(undefined, "Password updated. Other sessions were signed out.");
  });
}
