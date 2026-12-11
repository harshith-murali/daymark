"use client";
import * as React from "react";
import Link from "next/link";
import { addDays, dayOfWeek, formatDay, MONTH_NAMES, type DateStr } from "@/lib/time";
import { cn } from "@/lib/utils";

export type HeatCell = { date: DateStr; value: number; label?: string };

/** Quantile-based intensity levels so one huge day doesn't wash out the rest. */
function levels(values: number[]) {
  const nz = values.filter((v) => v > 0).sort((a, b) => a - b);
  if (!nz.length) return [1, 1, 1];
  const q = (p: number) => nz[Math.min(nz.length - 1, Math.floor(p * nz.length))];
  return [q(0.25), q(0.5), q(0.75)];
}

const SHADES = [0, 0.28, 0.5, 0.74, 1];

/**
 * GitHub-style calendar heatmap. One hue, light→dark (sequential).
 * Future days render empty; days before the first record are neutral.
 */
export function Heatmap({
  cells,
  from,
  to,
  today,
  color = "var(--accent)",
  weekStartsOn = 1,
  linkPrefix = "/calendar?date=",
  unit = "activities",
  cellSize = 11,
  selected,
}: {
  cells: HeatCell[];
  from: DateStr;
  to: DateStr;
  today: DateStr;
  color?: string;
  weekStartsOn?: number;
  linkPrefix?: string | null;
  unit?: string;
  cellSize?: number;
  selected?: DateStr;
}) {
  const map = React.useMemo(() => new Map(cells.map((c) => [c.date, c])), [cells]);
  const th = React.useMemo(() => levels(cells.map((c) => c.value)), [cells]);
  const [hover, setHover] = React.useState<HeatCell | null>(null);

  const start = addDays(from, -((dayOfWeek(from) - weekStartsOn + 7) % 7));
  const weeks: DateStr[][] = [];
  for (let d = start; d <= to; d = addDays(d, 7)) weeks.push(Array.from({ length: 7 }, (_, i) => addDays(d, i)));

  const level = (v: number) => (v <= 0 ? 0 : v <= th[0] ? 1 : v <= th[1] ? 2 : v <= th[2] ? 3 : 4);
  const dayLabels = Array.from({ length: 7 }, (_, i) => ["S", "M", "T", "W", "T", "F", "S"][(i + weekStartsOn) % 7]);

  return (
    <div className="w-full">
      <div className="overflow-x-auto pb-1">
        <div className="inline-flex gap-[3px]" style={{ paddingLeft: 0 }}>
          <div className="mr-1 flex flex-col gap-[3px] pt-[18px] text-[9.5px] leading-none text-faint">
            {dayLabels.map((l, i) => (
              <span key={i} style={{ height: cellSize, lineHeight: `${cellSize}px` }} className={i % 2 ? "" : "invisible"}>
                {l}
              </span>
            ))}
          </div>
          {weeks.map((week, wi) => {
            const firstOfMonth = week.find((d) => d.endsWith("-01") && d >= from && d <= to);
            return (
              <div key={week[0]} className="flex flex-col gap-[3px]">
                <div className="h-[15px] text-[10px] leading-none text-faint" style={{ width: cellSize }}>
                  {(firstOfMonth || wi === 0) && <span className="whitespace-nowrap">{MONTH_NAMES[Number((firstOfMonth ?? week[0]).slice(5, 7)) - 1].slice(0, 3)}</span>}
                </div>
                {week.map((d) => {
                  const out = d < from || d > to;
                  const future = d > today;
                  const c = map.get(d);
                  const v = c?.value ?? 0;
                  const lv = level(v);
                  const style: React.CSSProperties = {
                    width: cellSize,
                    height: cellSize,
                    background: out ? "transparent" : future ? "transparent" : lv === 0 ? "var(--heat-0)" : `color-mix(in oklab, ${color} ${SHADES[lv] * 100}%, var(--heat-0))`,
                    outline: future && !out ? "1px dashed var(--border)" : undefined,
                    outlineOffset: -1,
                  };
                  const cell = (
                    <span
                      className={cn("block rounded-[3px] transition-transform hover:scale-125", selected === d && "ring-2 ring-fg ring-offset-1 ring-offset-bg")}
                      style={style}
                      onMouseEnter={() => !out && setHover({ date: d, value: v, label: c?.label })}
                      onMouseLeave={() => setHover(null)}
                      aria-label={out ? undefined : `${formatDay(d, { weekday: true, year: true })}: ${v} ${unit}`}
                    />
                  );
                  return out || future || !linkPrefix ? (
                    <span key={d}>{cell}</span>
                  ) : (
                    <Link key={d} href={`${linkPrefix}${d}`} prefetch={false}>
                      {cell}
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between gap-3 text-[11px] text-faint">
        <span className="min-h-[16px] truncate">
          {hover ? (
            <>
              <span className="text-fg">{formatDay(hover.date, { weekday: true, year: true })}</span> · {hover.label ?? `${hover.value} ${unit}`}
            </>
          ) : (
            "Hover a day for details · click to open it"
          )}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          Less
          {SHADES.map((s, i) => (
            <span key={i} className="rounded-[2px]" style={{ width: 9, height: 9, background: i === 0 ? "var(--heat-0)" : `color-mix(in oklab, ${color} ${s * 100}%, var(--heat-0))` }} />
          ))}
          More
        </span>
      </div>
    </div>
  );
}
