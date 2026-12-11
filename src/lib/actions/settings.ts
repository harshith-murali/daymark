"use server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { aiSettingsSchema, categorySchema, goalSchema, preferencesSchema, profileSchema, projectSchema } from "@/lib/validation";
import { isValidTimeZone } from "@/lib/time";
import { fail, ok, parse, refresh, safe, slugify, type ActionResult } from "./utils";

export async function saveProfile(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const p = parse(profileSchema, input);
  if (!p.ok) return p.result;
  if (!isValidTimeZone(p.data.timezone)) return fail("Unknown timezone", { timezone: "Use an IANA name like Asia/Kolkata" });
  return safe(async () => {
    await db.user.update({ where: { id: user.id }, data: p.data });
    refresh();
    return ok(undefined, "Profile saved");
  });
}

export async function savePreferences(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const p = parse(preferencesSchema, input);
  if (!p.ok) return p.result;
  return safe(async () => {
    await db.userSettings.upsert({ where: { userId: user.id }, create: { userId: user.id, ...p.data }, update: p.data });
    refresh();
    return ok(undefined, "Preferences saved");
  });
}

export async function setTheme(theme: "dark" | "light" | "system"): Promise<ActionResult> {
  const user = await requireUser();
  if (!["dark", "light", "system"].includes(theme)) return fail("Invalid theme");
  await db.userSettings.upsert({ where: { userId: user.id }, create: { userId: user.id, theme }, update: { theme } });
  refresh();
  return ok();
}

export async function saveAiSettings(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const p = parse(aiSettingsSchema, input);
  if (!p.ok) return p.result;
  const data = { ...p.data, aiModel: p.data.aiModel ?? null };
  return safe(async () => {
    await db.userSettings.upsert({ where: { userId: user.id }, create: { userId: user.id, ...data }, update: data });
    refresh();
    return ok(undefined, "AI settings saved");
  });
}

export async function saveGoal(id: string | null, input: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const p = parse(goalSchema, input);
  if (!p.ok) return p.result;
  const d = { ...p.data, categoryId: p.data.categoryId ?? null };
  if ((d.metric === "CATEGORY_MINUTES" || d.metric === "CATEGORY_COUNT") && !d.categoryId) return fail("Choose a category", { categoryId: "Required" });
  if (d.categoryId && !(await db.category.findFirst({ where: { id: d.categoryId, userId: user.id } }))) return fail("Unknown category");
  if (!(d.metric === "CATEGORY_MINUTES" || d.metric === "CATEGORY_COUNT")) d.categoryId = null;
  return safe(async () => {
    if (id) {
      const r = await db.goal.updateMany({ where: { id, userId: user.id }, data: d });
      if (!r.count) return fail("Goal not found");
      refresh();
      return ok({ id }, "Goal saved");
    }
    const count = await db.goal.count({ where: { userId: user.id } });
    const g = await db.goal.create({ data: { ...d, userId: user.id, sortOrder: count } });
    refresh();
    return ok({ id: g.id }, "Goal added");
  });
}

export async function deleteGoal(id: string): Promise<ActionResult> {
  const user = await requireUser();
  return safe(async () => {
    await db.goal.deleteMany({ where: { id, userId: user.id } });
    refresh();
    return ok(undefined, "Goal removed");
  });
}

export async function saveCategory(id: string | null, input: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const p = parse(categorySchema, input);
  if (!p.ok) return p.result;
  const d = p.data;
  const keys = d.fields.map((f) => f.key);
  if (new Set(keys).size !== keys.length) return fail("Field keys must be unique");
  return safe(async () => {
    if (id) {
      const r = await db.category.updateMany({ where: { id, userId: user.id }, data: { name: d.name, icon: d.icon, color: d.color, productive: d.productive, fields: d.fields } });
      if (!r.count) return fail("Category not found");
      refresh();
      return ok({ id }, "Category saved");
    }
    let slug = slugify(d.name);
    if (await db.category.findUnique({ where: { userId_slug: { userId: user.id, slug } } })) slug = `${slug}-${Date.now().toString(36)}`;
    const c = await db.category.create({ data: { userId: user.id, name: d.name, slug, icon: d.icon, color: d.color, productive: d.productive, fields: d.fields } });
    refresh();
    return ok({ id: c.id }, "Category created");
  });
}

export async function archiveCategory(id: string, archived: boolean): Promise<ActionResult> {
  const user = await requireUser();
  return safe(async () => {
    const r = await db.category.updateMany({ where: { id, userId: user.id }, data: { archived } });
    if (!r.count) return fail("Category not found");
    refresh();
    return ok(undefined, archived ? "Category archived" : "Category restored");
  });
}

export async function deleteCategory(id: string): Promise<ActionResult> {
  const user = await requireUser();
  return safe(async () => {
    const used = await db.activity.count({ where: { categoryId: id, userId: user.id } });
    if (used) return fail(`${used} activities use this category. Archive it instead, or delete those activities first.`);
    await db.category.deleteMany({ where: { id, userId: user.id } });
    refresh();
    return ok(undefined, "Category deleted");
  });
}

export async function saveProject(id: string | null, input: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const p = parse(projectSchema, input);
  if (!p.ok) return p.result;
  const d = { ...p.data, description: p.data.description ?? null, repoUrl: p.data.repoUrl ?? null };
  return safe(async () => {
    if (id) {
      const r = await db.project.updateMany({ where: { id, userId: user.id }, data: d });
      if (!r.count) return fail("Project not found");
      refresh();
      return ok({ id }, "Project saved");
    }
    const pr = await db.project.create({ data: { ...d, userId: user.id } });
    refresh();
    return ok({ id: pr.id }, "Project created");
  });
}

export async function deleteProject(id: string, deleteActivities: boolean): Promise<ActionResult> {
  const user = await requireUser();
  return safe(async () => {
    const pr = await db.project.findFirst({ where: { id, userId: user.id } });
    if (!pr) return fail("Project not found");
    await db.$transaction([
      ...(deleteActivities ? [db.activity.deleteMany({ where: { projectId: id, userId: user.id } })] : []),
      db.project.delete({ where: { id } }),
    ]);
    refresh();
    return ok(undefined, "Project deleted");
  });
}
