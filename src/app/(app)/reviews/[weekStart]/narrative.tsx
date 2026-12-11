"use client";
import * as React from "react";
import { Sparkles, Square } from "lucide-react";
import { Markdown } from "@/components/app/markdown";
import { useAiStatus } from "@/components/app/ai-status";
import { Button } from "@/components/ui/button";

export function ReviewNarrative({ weekStart, initial, model, generatedAt }: { weekStart: string; initial: string | null; model: string | null; generatedAt: string | null }) {
  const { status } = useAiStatus();
  const [text, setText] = React.useState(initial ?? "");
  const [meta, setMeta] = React.useState({ model, generatedAt });
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const ctrl = React.useRef<AbortController | null>(null);
  const available = !!status?.available && !!status.selectedModel;

  const generate = async () => {
    setBusy(true);
    setError(null);
    setText("");
    ctrl.current = new AbortController();
    try {
      const r = await fetch("/api/ai/review", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ weekStart }), signal: ctrl.current.signal });
      if (!r.ok || !r.body) {
        const d = await r.json().catch(() => ({}));
        throw new Error(d.error ?? "Generation failed");
      }
      const reader = r.body.getReader();
      const dec = new TextDecoder();
      let acc = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += dec.decode(value, { stream: true });
        setText(acc);
      }
      setMeta({ model: r.headers.get("x-model") ?? status?.selectedModel ?? null, generatedAt: new Date().toISOString() });
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <Sparkles className="size-4 text-accent" />
        <span className="text-[13px] font-medium">AI narrative</span>
        {meta.model && !busy && text && <span className="truncate font-mono text-[10.5px] text-faint">{meta.model}{meta.generatedAt ? ` · ${new Date(meta.generatedAt).toLocaleDateString()}` : ""}</span>}
        <div className="ml-auto">
          {busy ? (
            <Button size="sm" variant="ghost" onClick={() => ctrl.current?.abort()}>
              <Square /> Stop
            </Button>
          ) : (
            <Button size="sm" variant={text ? "ghost" : "primary"} onClick={generate} disabled={!available}>
              <Sparkles /> {text ? "Regenerate" : "Generate"}
            </Button>
          )}
        </div>
      </div>
      {text ? (
        <Markdown className="text-[13.5px]">{text}</Markdown>
      ) : busy ? (
        <p className="animate-pulse text-[12.5px] text-muted">Thinking with {status?.selectedModel}…</p>
      ) : (
        <p className="text-[12.5px] text-muted">
          {available
            ? "Generate a written review. The model only receives the computed numbers on this page" + " (plus your reflection wins/challenges if journal sharing is on in AI settings)."
            : `Local AI is unavailable${status?.error ? ` — ${status.error}` : ""}. The statistics on this page don't need it.`}
        </p>
      )}
      {error && <p className="mt-2 text-[12px] text-danger">{error}</p>}
    </div>
  );
}
