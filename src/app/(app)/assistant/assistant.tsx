"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUp, Bot, Database, Lock, MessageSquarePlus, Square, Trash2, WifiOff } from "lucide-react";
import { Markdown } from "@/components/app/markdown";
import { useAiStatus } from "@/components/app/ai-status";
import { useUser } from "@/components/app/user-context";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/misc";
import { Tooltip } from "@/components/ui/overlay";
import { cn } from "@/lib/utils";

type Msg = { id: string; role: "user" | "assistant"; content: string; model?: string | null; sources?: { range?: { label: string }; functions?: string[] } | null };

const SUGGESTIONS = [
  "What did I accomplish this week?",
  "How consistent have I been with DSA this month?",
  "Did I meet my protein target this week?",
  "Which areas did I neglect recently?",
  "Compare this week with last week.",
  "Which topics should I revise next?",
  "How many hours did I spend on projects this month?",
  "Summarize my last 30 days.",
  "What patterns do you notice in my productivity?",
  "Create a realistic plan for tomorrow based on my recent progress.",
];

export function Assistant({ conversations, active, includeJournal }: { conversations: { id: string; title: string; updatedAt: string }[]; active: { id: string; messages: Msg[] } | null; includeJournal: boolean }) {
  const router = useRouter();
  const { status, loading } = useAiStatus();
  const { isDemo } = useUser();
  const [messages, setMessages] = React.useState<Msg[]>(active?.messages ?? []);
  const [convId, setConvId] = React.useState<string | null>(active?.id ?? null);
  const [input, setInput] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const ctrl = React.useRef<AbortController | null>(null);
  const endRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLTextAreaElement>(null);
  const available = !!status?.available && !!status.selectedModel;

  React.useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  const send = async (text: string) => {
    const q = text.trim();
    if (!q || busy || !available) return;
    setInput("");
    setBusy(true);
    const userMsg: Msg = { id: `u${Date.now()}`, role: "user", content: q };
    const aiMsg: Msg = { id: `a${Date.now()}`, role: "assistant", content: "", model: status?.selectedModel };
    setMessages((m) => [...m, userMsg, aiMsg]);
    ctrl.current = new AbortController();
    try {
      const r = await fetch("/api/ai/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ conversationId: convId, message: q }), signal: ctrl.current.signal });
      if (!r.ok || !r.body) {
        const d = await r.json().catch(() => ({}));
        throw new Error(d.error ?? `Request failed (${r.status})`);
      }
      const newId = r.headers.get("x-conversation-id");
      let sources: Msg["sources"] = null;
      try {
        const raw = r.headers.get("x-context");
        if (raw) {
          const c = JSON.parse(decodeURIComponent(raw));
          sources = { range: c.range, functions: c.sources };
        }
      } catch {}
      const model = r.headers.get("x-model");
      const reader = r.body.getReader();
      const dec = new TextDecoder();
      let acc = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += dec.decode(value, { stream: true });
        setMessages((m) => m.map((x) => (x.id === aiMsg.id ? { ...x, content: acc, model, sources } : x)));
      }
      if (newId && newId !== convId) {
        setConvId(newId);
        window.history.replaceState(null, "", `/assistant?c=${newId}`);
      }
      router.refresh();
    } catch (e) {
      const msg = (e as Error).name === "AbortError" ? "_Stopped._" : `_⚠️ ${(e as Error).message}_`;
      setMessages((m) => m.map((x) => (x.id === aiMsg.id ? { ...x, content: (x.content ? x.content + "\n\n" : "") + msg } : x)));
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  };

  const remove = async (id: string) => {
    await fetch(`/api/ai/chat?id=${id}`, { method: "DELETE" });
    if (id === convId) router.push("/assistant");
    else router.refresh();
  };

  return (
    <div className={cn("flex gap-4", isDemo ? "h-[calc(100dvh-160px)]" : "h-[calc(100dvh-96px)]")}>
      <aside className="hidden w-60 shrink-0 flex-col gap-2 lg:flex">
        <Button variant="secondary" size="sm" className="justify-start" asChild>
          <Link href="/assistant">
            <MessageSquarePlus /> New conversation
          </Link>
        </Button>
        <div className="mt-1 flex-1 overflow-y-auto">
          {conversations.map((c) => (
            <div key={c.id} className={cn("group flex items-center rounded-md hover:bg-hover", c.id === convId && "bg-hover")}>
              <Link href={`/assistant?c=${c.id}`} className="min-w-0 flex-1 truncate px-2 py-1.5 text-[12.5px] text-muted group-hover:text-fg">
                {c.title}
              </Link>
              <button onClick={() => remove(c.id)} className="mr-1 rounded p-1 text-faint opacity-0 hover:text-danger group-hover:opacity-100" aria-label="Delete conversation">
                <Trash2 className="size-3.5" />
              </button>
            </div>
          ))}
          {!conversations.length && <p className="px-2 text-[12px] text-faint">Conversations are stored locally in your database.</p>}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="mb-3 flex items-center gap-2">
          <Bot className="size-5 text-accent" />
          <h1 className="text-[17px] font-semibold tracking-tight">AI Assistant</h1>
          <span className={cn("ml-2 flex items-center gap-1.5 rounded-full border border-border px-2 py-0.5 font-mono text-[11px]", available ? "text-muted" : "text-danger")}>
            <span className={cn("size-1.5 rounded-full", loading ? "bg-faint" : available ? "bg-success" : "bg-danger")} />
            {loading ? "checking…" : available ? status!.selectedModel : "offline"}
          </span>
          <Tooltip content={`Runs on your machine via Ollama. Daymark queries your records with fixed, validated functions and sends the model only the computed summary${includeJournal ? " (journal text included — change in AI settings)" : " (journal text excluded)"}.`}>
            <span className="ml-auto flex items-center gap-1 text-[11.5px] text-faint">
              <Lock className="size-3" /> Local & private
            </span>
          </Tooltip>
        </div>

        <Card className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 overflow-y-auto px-4 py-4 md:px-6">
            {!available && !loading && (
              <div className="mx-auto mb-4 flex max-w-xl items-start gap-3 rounded-lg border border-danger/30 bg-danger/5 p-3 text-[12.5px]">
                <WifiOff className="mt-0.5 size-4 shrink-0 text-danger" />
                <div>
                  <div className="font-medium">Local AI is offline</div>
                  <p className="mt-0.5 text-muted">{status?.error ?? "Ollama isn't reachable."}. Check <Link className="text-accent hover:underline" href="/settings/ai">AI settings</Link>. Your dashboards, streaks and reviews keep working without it.</p>
                </div>
              </div>
            )}
            {messages.length === 0 ? (
              <div className="mx-auto flex max-w-2xl flex-col items-center pt-8 text-center">
                <div className="flex size-11 items-center justify-center rounded-xl bg-accent-soft text-accent">
                  <Bot className="size-5" />
                </div>
                <h2 className="mt-3 text-[15px] font-semibold">Ask about your progress</h2>
                <p className="mt-1 max-w-md text-[12.5px] text-muted">Answers are grounded in your logged records. If something isn&apos;t in your data, the assistant will say so instead of guessing.</p>
                <div className="mt-5 grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} disabled={!available} onClick={() => send(s)} className="rounded-lg border border-border px-3 py-2 text-left text-[12.5px] text-muted transition-colors hover:border-border-strong hover:text-fg disabled:opacity-50">
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mx-auto flex max-w-3xl flex-col gap-5">
                {messages.map((m) =>
                  m.role === "user" ? (
                    <div key={m.id} className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-hover px-3.5 py-2 text-[13.5px]">
                      {m.content}
                    </div>
                  ) : (
                    <div key={m.id} className="flex gap-3">
                      <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent">
                        <Bot className="size-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        {m.content ? <Markdown className="text-[13.5px]">{m.content}</Markdown> : <span className="inline-block h-4 w-2 animate-pulse bg-muted" />}
                        {(m.sources?.range || m.model) && m.content && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10.5px] text-faint">
                            <Database className="size-3" />
                            {m.sources?.range && <span>{m.sources.range.label}</span>}
                            {m.sources?.functions && <span>· {m.sources.functions.join(", ")}</span>}
                            {m.model && <span className="font-mono">· {m.model}</span>}
                          </div>
                        )}
                      </div>
                    </div>
                  ),
                )}
                <div ref={endRef} />
              </div>
            )}
          </div>
          <form
            className="border-t border-border p-3"
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
          >
            <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-xl border border-border bg-subtle/50 p-2 focus-within:border-border-strong">
              <textarea
                ref={inputRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    send(input);
                  }
                }}
                placeholder={available ? "Ask about your week, habits, DSA, nutrition…" : "AI is offline"}
                disabled={!available}
                className="max-h-40 min-h-[24px] flex-1 resize-none bg-transparent px-1.5 py-1 text-[13.5px] outline-none placeholder:text-faint"
                style={{ fieldSizing: "content" } as React.CSSProperties}
                maxLength={2000}
              />
              {busy ? (
                <Button type="button" size="icon-sm" variant="secondary" onClick={() => ctrl.current?.abort()} aria-label="Stop">
                  <Square />
                </Button>
              ) : (
                <Button type="submit" size="icon-sm" variant="primary" disabled={!input.trim() || !available} aria-label="Send">
                  <ArrowUp />
                </Button>
              )}
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
}
