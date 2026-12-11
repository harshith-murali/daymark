"use client";
import * as React from "react";
import { Area, Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { cn, fmtNum } from "@/lib/utils";

export type Series = {
  key: string;
  label: string;
  /** CSS color. For multi-series charts use var(--series-1..3) (validated order). */
  color: string;
  kind?: "bar" | "line" | "area";
  unit?: string;
  stack?: string;
};

type Row = Record<string, string | number | null>;

function ChartTooltip({ active, payload, label, series, labelKey }: { active?: boolean; payload?: { dataKey: string; value: number | null; color?: string }[]; label?: string; series: Series[]; labelKey?: string }) {
  if (!active || !payload?.length) return null;
  const row = (payload[0] as unknown as { payload: Row }).payload;
  return (
    <div className="min-w-[140px] rounded-lg border border-border bg-panel px-3 py-2 text-[12px] shadow-pop">
      <div className="mb-1 font-medium text-fg">{labelKey ? String(row[labelKey] ?? label) : label}</div>
      {series.map((s) => {
        const v = row[s.key];
        return (
          <div key={s.key} className="flex items-center gap-2 text-muted">
            <span className="size-2 rounded-sm" style={{ background: s.color }} />
            <span className="flex-1">{s.label}</span>
            <span className="font-medium tabular-nums text-fg">{v === null || v === undefined ? "—" : `${fmtNum(Number(v), Number(v) % 1 ? 1 : 0)}${s.unit ? ` ${s.unit}` : ""}`}</span>
          </div>
        );
      })}
    </div>
  );
}

/** Single-axis chart (bars, lines or areas). Hover shows a tooltip; legend appears for 2+ series. */
export function Chart({
  data,
  xKey,
  series,
  height = 220,
  target,
  targetLabel,
  tooltipLabelKey,
  className,
  yMax,
}: {
  data: Row[];
  xKey: string;
  series: Series[];
  height?: number;
  target?: number | null;
  targetLabel?: string;
  tooltipLabelKey?: string;
  className?: string;
  yMax?: number;
}) {
  const id = React.useId().replace(/:/g, "");
  const tickEvery = Math.max(0, Math.ceil(data.length / 10) - 1);
  return (
    <div className={cn("w-full", className)}>
      {series.length > 1 && (
        <div className="mb-2 flex flex-wrap gap-3 text-[11.5px] text-muted">
          {series.map((s) => (
            <span key={s.key} className="flex items-center gap-1.5">
              <span className={cn("rounded-sm", s.kind === "line" ? "h-0.5 w-3" : "size-2.5")} style={{ background: s.color }} />
              {s.label}
            </span>
          ))}
        </div>
      )}
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 6, right: 6, bottom: 0, left: -12 }} barCategoryGap="22%">
            <defs>
              {series
                .filter((s) => s.kind === "area")
                .map((s) => (
                  <linearGradient key={s.key} id={`g-${id}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={s.color} stopOpacity={0.28} />
                    <stop offset="100%" stopColor={s.color} stopOpacity={0} />
                  </linearGradient>
                ))}
            </defs>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis dataKey={xKey} tickLine={false} axisLine={false} interval={tickEvery} tickMargin={8} minTickGap={8} />
            <YAxis tickLine={false} axisLine={false} width={44} allowDecimals={false} domain={[0, yMax ?? "auto"]} tickFormatter={(v: number) => (v >= 10000 ? `${Math.round(v / 1000)}k` : String(v))} />
            <Tooltip content={<ChartTooltip series={series} labelKey={tooltipLabelKey} />} cursor={series.some((s) => s.kind !== "bar") ? { stroke: "var(--border-strong)", strokeWidth: 1 } : { fill: "var(--hover)" }} />
            {target ? <ReferenceLine y={target} stroke="var(--faint)" strokeDasharray="4 4" label={{ value: targetLabel ?? "Target", position: "insideTopRight", fill: "var(--faint)", fontSize: 10.5 }} /> : null}
            {series.map((s) =>
              s.kind === "line" ? (
                <Line key={s.key} dataKey={s.key} name={s.label} type="monotone" stroke={s.color} strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--panel)" }} connectNulls />
              ) : s.kind === "area" ? (
                <Area key={s.key} dataKey={s.key} name={s.label} type="monotone" stroke={s.color} strokeWidth={2} fill={`url(#g-${id}-${s.key})`} activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--panel)" }} connectNulls />
              ) : (
                <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} stackId={s.stack} radius={s.stack ? 0 : [4, 4, 0, 0]} maxBarSize={28} stroke={s.stack ? "var(--panel)" : undefined} strokeWidth={s.stack ? 1 : 0} />
              ),
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/** Labeled horizontal bars — identity carried by the label, not by color. */
export function BarList({ items, unit, color = "var(--series-1)", empty = "No data" }: { items: { label: string; value: number; color?: string; sub?: string }[]; unit?: string; color?: string; empty?: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  if (!items.length) return <p className="py-6 text-center text-[12.5px] text-faint">{empty}</p>;
  return (
    <ul className="flex flex-col gap-2">
      {items.map((i) => (
        <li key={i.label} className="group">
          <div className="mb-1 flex items-baseline justify-between gap-2 text-[12.5px]">
            <span className="flex min-w-0 items-center gap-1.5 truncate">
              {i.color && <span className="size-2 shrink-0 rounded-sm" style={{ background: i.color }} />}
              <span className="truncate">{i.label}</span>
              {i.sub && <span className="text-faint">{i.sub}</span>}
            </span>
            <span className="shrink-0 tabular-nums text-muted">
              {fmtNum(i.value, i.value % 1 ? 1 : 0)}
              {unit ? ` ${unit}` : ""}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-subtle">
            <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${(i.value / max) * 100}%`, background: i.color ?? color }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Tiny inline trend (no axes) for stat tiles. */
export function Sparkline({ values, color = "var(--accent)", height = 28 }: { values: (number | null)[]; color?: string; height?: number }) {
  const w = 100;
  const nums = values.map((v) => v ?? 0);
  const max = Math.max(1, ...nums);
  const pts = nums.map((v, i) => `${(i / Math.max(1, nums.length - 1)) * w},${height - 2 - (v / max) * (height - 4)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" className="w-full" style={{ height }} aria-hidden>
      <polyline points={pts} fill="none" stroke={color} strokeWidth={1.75} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
