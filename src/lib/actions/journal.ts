"use server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { journalEntrySchema, reflectionSchema } from "@/lib/validation";
import { toLocalTime } from "@/lib/time";
import { activityCreateData, activityUpdateData, fail, ok, parse, refresh, safe, type ActionResult } from "./utils";

function entryTitle(title: string | undefined, content: string) {
  if (title) return `Journal: ${title}`;
  const first = content.replace(/[#*_>`-]/g, "").trim().split("\n")[0] ?? "";
  return `Journal: ${first.slice(0, 80) || "Entry"}`;
}

export async function saveJournalEntry(id: string | null, input: unknown, source: "MANUAL" | "QUICK_ADD" = "MANUAL"): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const p = parse(journalEntrySchema, input);
  if (!p.ok) return p.result;
  const d = p.data;
  return safe(async () => {
    const linkIds = d.linkActivityIds.length
      ? (await db.activity.findMany({ where: { id: { in: d.linkActivityIds }, userId: user.id }, select: { id: true } })).map((x) => x.id)
      : [];
    const journal = await db.dailyJournal.upsert({
      where: { userId_date: { userId: user.id, date: d.date } },
      create: { userId: user.id, date: d.date },
      update: {},
    });
    if (id) {
      const existing = await db.journalEntry.findFirst({ where: { id, userId: user.id } });
      if (!existing) return fail("Entry not found");
      await db.$transaction([
        db.activity.update({ where: { id: existing.activityId }, data: activityUpdateData(user, { date: d.date, time: d.time, title: entryTitle(d.title, d.content) }) }),
        db.journalEntry.update({ where: { id }, data: { journalId: journal.id, title: d.title ?? null, content: d.content, kind: d.kind, tags: d.tags } }),
        db.journalActivityLink.deleteMany({ where: { entryId: id } }),
        ...(linkIds.length ? [db.journalActivityLink.createMany({ data: linkIds.filter((x) => x !== existing.activityId).map((activityId) => ({ entryId: id, activityId })) })] : []),
      ]);
      refresh();
      return ok({ id }, "Saved");
    }
    const created = await db.$transaction(async (tx) => {
      const act = await tx.activity.create({ data: activityCreateData(user, { type: "JOURNAL", title: entryTitle(d.title, d.content), date: d.date, time: d.time, source }) });
      return tx.journalEntry.create({
        data: {
          userId: user.id,
          journalId: journal.id,
          activityId: act.id,
          title: d.title ?? null,
          content: d.content,
          kind: d.kind,
          tags: d.tags,
          links: linkIds.length ? { createMany: { data: linkIds.map((activityId) => ({ activityId })) } } : undefined,
        },
      });
    });
    refresh();
    return ok({ id: created.id }, "Entry saved");
  });
}

export async function deleteJournalEntry(id: string): Promise<ActionResult> {
  const user = await requireUser();
  return safe(async () => {
    const e = await db.journalEntry.findFirst({ where: { id, userId: user.id } });
    if (!e) return fail("Entry not found");
    await db.activity.delete({ where: { id: e.activityId } }); // cascades to the entry and its links
    refresh();
    return ok(undefined, "Entry deleted");
  });
}

export async function saveReflection(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const p = parse(reflectionSchema, input);
  if (!p.ok) return p.result;
  const { date, ...fields } = p.data;
  return safe(async () => {
    const data = {
      highlight: fields.highlight ?? null,
      wentWell: fields.wentWell ?? null,
      couldImprove: fields.couldImprove ?? null,
      biggestWin: fields.biggestWin ?? null,
      learned: fields.learned ?? null,
      tomorrowFocus: fields.tomorrowFocus ?? null,
      mood: fields.mood ?? null,
      energy: fields.energy ?? null,
    };
    const hasContent = [data.wentWell, data.couldImprove, data.biggestWin, data.learned, data.tomorrowFocus].some((v) => v && v.trim());
    const journal = await db.dailyJournal.upsert({
      where: { userId_date: { userId: user.id, date } },
      create: { userId: user.id, date, ...data },
      update: data,
    });
    // The reflection appears on the timeline exactly once, when it first has content.
    if (hasContent && !journal.activityId) {
      const now = new Date();
      const isToday = date === new Intl.DateTimeFormat("en-CA", { timeZone: user.timezone }).format(now);
      const act = await db.activity.create({
        data: activityCreateData(user, { type: "JOURNAL", title: "Daily reflection completed", date, time: isToday ? toLocalTime(now, user.timezone) : "22:00" }),
      });
      await db.dailyJournal.update({ where: { id: journal.id }, data: { activityId: act.id } });
    } else if (!hasContent && journal.activityId) {
      await db.activity.delete({ where: { id: journal.activityId } });
    }
    refresh();
    return ok(undefined, "Reflection saved");
  });
}
