import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Assistant } from "./assistant";

export const metadata: Metadata = { title: "AI Assistant" };

export default async function AssistantPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const conversations = await db.aiConversation.findMany({ where: { userId: user.id }, orderBy: { updatedAt: "desc" }, take: 50, select: { id: true, title: true, updatedAt: true } });
  const active = sp.c ? await db.aiConversation.findFirst({ where: { id: sp.c, userId: user.id }, include: { messages: { orderBy: { createdAt: "asc" } } } }) : null;
  return (
    <Assistant
      key={active?.id ?? "new"}
      conversations={conversations.map((c) => ({ id: c.id, title: c.title, updatedAt: c.updatedAt.toISOString() }))}
      active={active ? { id: active.id, messages: active.messages.map((m) => ({ id: m.id, role: m.role as "user" | "assistant", content: m.content, model: m.model, sources: m.sources as { range?: { label: string }; functions?: string[] } | null })) } : null}
      includeJournal={user.settings.aiIncludeJournal}
    />
  );
}
