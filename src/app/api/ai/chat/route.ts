import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { resolveModel, SYSTEM_PROMPT } from "@/lib/ai";
import { buildContext } from "@/lib/ai/context";
import type { ChatMessage } from "@/lib/ai/provider";

const body = z.object({ conversationId: z.string().max(40).nullable().optional(), message: z.string().trim().min(1).max(2000) });

// CPU-only model servers can take a while to answer; allow up to 5 minutes.
export const maxDuration = 300;

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const { message } = parsed.data;

  const { provider, status, model } = await resolveModel(user);
  if (!status.available || !model) {
    return NextResponse.json({ error: status.error ?? "No local model available. Pull one with `ollama pull llama3.2:3b`." }, { status: 503 });
  }

  let conversation = parsed.data.conversationId
    ? await db.aiConversation.findFirst({ where: { id: parsed.data.conversationId, userId: user.id }, include: { messages: { orderBy: { createdAt: "asc" }, take: 40 } } })
    : null;
  if (!conversation) {
    conversation = await db.aiConversation.create({ data: { userId: user.id, title: message.slice(0, 120) }, include: { messages: true } });
  }

  // 1) Retrieve real data with validated query functions, 2) pass only that structured context to the model.
  const ctx = await buildContext(user, message);
  const history: ChatMessage[] = conversation.messages.slice(-6).map((m) => ({ role: m.role as "user" | "assistant", content: m.content.slice(0, 1500) }));
  const messages: ChatMessage[] = [
    { role: "system", content: SYSTEM_PROMPT },
    ...history,
    {
      role: "user",
      content: `DATA (period: ${ctx.range.label}${ctx.compare ? `; compared with ${ctx.compare.label}` : ""}):\n${JSON.stringify(ctx.data)}\n\n${ctx.empty ? "NOTE: no activities were logged in this period.\n\n" : ""}QUESTION: ${message}`,
    },
  ];

  await db.aiMessage.create({ data: { conversationId: conversation.id, role: "user", content: message } });
  const convId = conversation.id;
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let full = "";
      try {
        for await (const chunk of provider.chatStream(model, messages, { signal: req.signal })) {
          full += chunk;
          controller.enqueue(encoder.encode(chunk));
        }
      } catch (e) {
        const msg = `\n\n_⚠️ The local model stopped responding: ${(e as Error).message}_`;
        full += msg;
        try {
          controller.enqueue(encoder.encode(msg));
        } catch {}
      } finally {
        if (full.trim()) {
          await db.aiMessage.create({ data: { conversationId: convId, role: "assistant", content: full, model, sources: { range: ctx.range, compare: ctx.compare ?? null, functions: ctx.sources } } });
          await db.aiConversation.update({ where: { id: convId }, data: { updatedAt: new Date() } });
        }
        try {
          controller.close();
        } catch {}
      }
    },
  });
  return new Response(stream, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
      "x-conversation-id": convId,
      "x-model": model,
      "x-context": encodeURIComponent(JSON.stringify({ range: ctx.range, compare: ctx.compare ?? null, sources: ctx.sources })),
    },
  });
}

export async function DELETE(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
  await db.aiConversation.deleteMany({ where: { id, userId: user.id } });
  return NextResponse.json({ ok: true });
}
