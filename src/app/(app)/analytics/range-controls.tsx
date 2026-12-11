"use client";
import { Segmented, useSetParam } from "@/components/app/bits";
import { Input } from "@/components/ui/form";

export function RangeControls({ range, from, to }: { range: string; from: string; to: string }) {
  const set = useSetParam();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Segmented
        value={range}
        onChange={(v) => set(v === "custom" ? { range: null, from, to } : { range: v === "30" ? null : v, from: null, to: null })}
        options={[
          { value: "7", label: "7 days" },
          { value: "30", label: "30 days" },
          { value: "90", label: "90 days" },
          { value: "365", label: "1 year" },
          { value: "custom", label: "Custom" },
        ]}
      />
      {range === "custom" && (
        <div className="flex items-center gap-1 text-[12px] text-muted">
          <Input type="date" className="h-7 w-[136px]" value={from} max={to} onChange={(e) => e.target.value && set({ from: e.target.value, to })} aria-label="From" />
          –
          <Input type="date" className="h-7 w-[136px]" value={to} min={from} onChange={(e) => e.target.value && set({ to: e.target.value, from })} aria-label="To" />
        </div>
      )}
    </div>
  );
}
