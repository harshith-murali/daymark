"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { QuickAddForm, type QuickAddKey } from "./command-palette";
import type { Lookups } from "@/lib/actions/lookups";

/** A module's own logging form, embedded in its page. Refreshes the page data after saving. */
export function InlineLog({ k, lookups, preset, onCancel }: { k: QuickAddKey; lookups: Lookups; preset?: Record<string, string>; onCancel?: () => void }) {
  const router = useRouter();
  const [nonce, setNonce] = React.useState(0);
  return (
    <QuickAddForm
      key={nonce}
      k={k}
      lookups={lookups}
      preset={preset}
      source="MANUAL"
      compact
      onCancel={onCancel}
      onDone={() => {
        setNonce((n) => n + 1);
        router.refresh();
      }}
    />
  );
}

/** Card with a toggleable inline logging form. */
export function LogCard({ title, k, lookups, preset, defaultOpen = false, icon }: { title: string; k: QuickAddKey; lookups: Lookups; preset?: Record<string, string>; defaultOpen?: boolean; icon?: React.ReactNode }) {
  const [open, setOpen] = React.useState(defaultOpen);
  return (
    <div className="rounded-xl border border-border bg-panel shadow-card">
      <button className="flex w-full items-center gap-2 px-4 py-3 text-left text-[13px] font-medium" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        {icon}
        {title}
        <span className="ml-auto text-[12px] font-normal text-faint">{open ? "Hide" : "Show form"}</span>
      </button>
      {open && (
        <div className="border-t border-border p-4">
          <InlineLog key={JSON.stringify(preset ?? {})} k={k} lookups={lookups} preset={preset} />
        </div>
      )}
    </div>
  );
}
