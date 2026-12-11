"use client";
import * as React from "react";
import Link from "next/link";
import { Cpu } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/overlay";
import { cn } from "@/lib/utils";

export type AiStatus = {
  provider: string;
  available: boolean;
  endpoint: string;
  version?: string;
  models: { name: string; sizeBytes: number; parameterSize: string; quantization: string; chat: boolean; family: string; capabilities: string[] }[];
  loaded: string[];
  selectedModel: string | null;
  error?: string;
};

type Snapshot = { status: AiStatus | null; loaded: boolean };
const listeners = new Set<() => void>();
let snapshot: Snapshot = { status: null, loaded: false };
const SERVER_SNAPSHOT: Snapshot = { status: null, loaded: false };
let inflight: Promise<AiStatus | null> | null = null;

export async function refreshAiStatus(): Promise<AiStatus | null> {
  if (inflight) return inflight;
  inflight = fetch("/api/ai/status", { cache: "no-store" })
    .then((r) => (r.ok ? (r.json() as Promise<AiStatus>) : null))
    .catch(() => null)
    .then((s) => {
      snapshot = { status: s, loaded: true };
      listeners.forEach((l) => l());
      inflight = null;
      return s;
    });
  return inflight;
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Shared AI availability (polled every 60s while any consumer is mounted). */
export function useAiStatus() {
  const snap = React.useSyncExternalStore(subscribe, () => snapshot, () => SERVER_SNAPSHOT);
  React.useEffect(() => {
    refreshAiStatus();
    const t = setInterval(refreshAiStatus, 60_000);
    return () => clearInterval(t);
  }, []);
  return { status: snap.status, loading: !snap.loaded, refresh: refreshAiStatus };
}

export function AiStatusDot() {
  const { status, loading } = useAiStatus();
  const on = !!status?.available && !!status.selectedModel;
  const label = loading ? "Checking AI…" : on ? status!.selectedModel! : status?.provider === "none" ? "AI off" : "AI offline";
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button className="flex h-7 items-center gap-1.5 rounded-md px-2 text-[12px] text-muted hover:bg-hover hover:text-fg" aria-label="AI status">
          <span className={cn("size-1.5 rounded-full", loading ? "bg-faint animate-pulse" : on ? "bg-success shadow-[0_0_6px_var(--success)]" : "bg-danger")} />
          <span className="hidden max-w-[140px] truncate font-mono text-[11.5px] lg:inline">{label}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-72">
        <div className="flex items-center gap-2 text-[13px] font-medium">
          <Cpu className="size-4 text-muted" /> Local AI
          <span className={cn("ml-auto rounded px-1.5 py-0.5 text-[10.5px]", on ? "bg-success/15 text-success" : "bg-danger/15 text-danger")}>{on ? "Available" : "Unavailable"}</span>
        </div>
        <dl className="mt-3 grid grid-cols-[80px_1fr] gap-y-1.5 text-[12px]">
          <dt className="text-faint">Provider</dt>
          <dd>{status?.provider === "none" ? "Disabled" : `Ollama${status?.version ? ` ${status.version}` : ""}`}</dd>
          <dt className="text-faint">Model</dt>
          <dd className="font-mono text-[11.5px]">{status?.selectedModel ?? "—"}</dd>
          <dt className="text-faint">Endpoint</dt>
          <dd className="truncate font-mono text-[11.5px]">{status?.endpoint || "—"}</dd>
          {status?.loaded?.length ? (
            <>
              <dt className="text-faint">In memory</dt>
              <dd className="font-mono text-[11.5px]">{status.loaded.join(", ")}</dd>
            </>
          ) : null}
        </dl>
        {!on && status?.error && <p className="mt-3 rounded-md bg-subtle p-2 text-[11.5px] text-muted">{status.error}</p>}
        <p className="mt-3 text-[11px] text-faint">Runs on Ollama you control (your Mac or your own server). No third-party AI services.</p>
        <Link href="/settings/ai" className="mt-2 inline-block text-[12px] text-accent hover:underline">
          AI configuration →
        </Link>
      </PopoverContent>
    </Popover>
  );
}
