"use client";
import * as React from "react";
import Link from "next/link";
import { RefreshCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/misc";
import { useAiStatus } from "./ai-status";

/** Daily AI observation built only from today's computed records (see /api/ai/insight). */
export function AiInsight({ date }: { date: string }) {
  const { status, loading: statusLoading } = useAiStatus();
  const [fetched, setState] = React.useState<{ content?: string; model?: string; error?: string; loading: boolean }>({ loading: true });
  type Result = { content?: string; model?: string; error?: string; loading: boolean };
  const request = React.useCallback(
    async (force: boolean): Promise<Result> => {
      try {
        const r = await fetch("/api/ai/insight", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ date, force }) });
        const d = await r.json();
        return r.ok ? { loading: false, content: d.content, model: d.model } : { loading: false, error: d.error ?? "Unavailable" };
      } catch {
        return { loading: false, error: "Couldn't reach the server" };
      }
    },
    [date],
  );
  const load = async (force: boolean) => {
    setState((s) => ({ ...s, loading: true, error: undefined }));
    setState(await request(force));
  };
  const available = !!status?.available && !!status.selectedModel;
  React.useEffect(() => {
    if (statusLoading || !available) return;
    let alive = true;
    request(false).then((r) => alive && setState(r));
    return () => {
      alive = false;
    };
  }, [available, statusLoading, request]);
  const state: typeof fetched = statusLoading ? { loading: true } : !available ? { loading: false, error: status?.error ?? "Local AI is offline" } : fetched;

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center gap-2">
        <Sparkles className="size-3.5 text-accent" />
        <span className="text-[12px] font-medium">AI observation</span>
        {state.model && <span className="truncate font-mono text-[10.5px] text-faint">{state.model}</span>}
        {available && (
          <Button variant="ghost" size="icon-sm" className="ml-auto" onClick={() => load(true)} disabled={state.loading} aria-label="Regenerate">
            <RefreshCw className={state.loading ? "animate-spin" : ""} />
          </Button>
        )}
      </div>
      {state.loading ? (
        <div className="flex flex-col gap-1.5">
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-4/5" />
        </div>
      ) : state.error ? (
        <p className="text-[12.5px] leading-relaxed text-muted">
          {state.error}.{" "}
          <Link href="/settings/ai" className="text-accent hover:underline">
            Check AI settings
          </Link>
          . Everything else in Daymark works without it.
        </p>
      ) : (
        <p className="text-[13px] leading-relaxed text-fg/90">{state.content}</p>
      )}
    </div>
  );
}
