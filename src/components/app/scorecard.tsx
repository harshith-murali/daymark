import Link from "next/link";
import { Check, Circle, CircleDashed, Clock, Info, Moon, X } from "lucide-react";
import type { DayScore, GoalResult } from "@/lib/engine/score";
import { Ring } from "@/components/ui/misc";
import { fmtNum } from "@/lib/utils";

const STATUS: Record<GoalResult["status"], { icon: typeof Check; label: string; cls: string }> = {
  met: { icon: Check, label: "Met", cls: "text-success" },
  partial: { icon: CircleDashed, label: "Partial", cls: "text-warning" },
  missed: { icon: X, label: "Missed", cls: "text-danger" },
  pending: { icon: Clock, label: "In progress", cls: "text-muted" },
  rest: { icon: Moon, label: "Rest day", cls: "text-faint" },
  na: { icon: Circle, label: "No data", cls: "text-faint" },
};

export function scoreColor(score: number | null) {
  if (score === null) return "var(--faint)";
  return score >= 80 ? "var(--success)" : score >= 50 ? "var(--warning)" : "var(--danger)";
}

export function ScoreRing({ score, size = 72 }: { score: number | null; size?: number }) {
  return (
    <Ring value={score === null ? 0 : score / 100} size={size} stroke={size > 60 ? 6 : 4} color={scoreColor(score)}>
      <span className="text-center leading-none">
        <span className={size > 60 ? "text-xl font-semibold tabular-nums" : "text-[13px] font-semibold tabular-nums"}>{score === null ? "—" : score}</span>
        {size > 60 && <span className="block text-[9.5px] uppercase tracking-wider text-faint">score</span>}
      </span>
    </Ring>
  );
}

function fmtVal(v: number | null, unit: string) {
  if (v === null) return "—";
  if (unit === "%") return `${Math.round(v)}%`;
  return `${fmtNum(v, v % 1 ? 1 : 0)}`;
}

/** Transparent daily scorecard: every goal, its actual value, weight and status. */
export function Scorecard({ day, compact = false }: { day: DayScore; compact?: boolean }) {
  const rows = day.results.filter((r) => !compact || r.status !== "rest");
  return (
    <div className="flex flex-col gap-3">
      {!rows.length ? (
        <p className="text-[12.5px] text-muted">
          No goals are scheduled for this day.{" "}
          <Link className="text-accent hover:underline" href="/settings/goals">
            Configure goals
          </Link>
        </p>
      ) : (
        <ul className="flex flex-col">
          {rows.map((r) => {
            const s = STATUS[r.status];
            return (
              <li key={r.goalId} className="flex items-center gap-2.5 border-b border-border/60 py-1.5 last:border-0">
                <s.icon className={`size-3.5 shrink-0 ${s.cls}`} aria-label={s.label} />
                <span className="min-w-0 flex-1 truncate text-[12.5px]">{r.label}</span>
                <span className="w-24 shrink-0">
                  <span className="block h-1 overflow-hidden rounded-full bg-subtle">
                    <span className="block h-full rounded-full" style={{ width: `${r.status === "rest" ? 0 : r.progress * 100}%`, background: r.status === "met" ? "var(--success)" : r.status === "missed" ? "var(--danger)" : "var(--warning)" }} />
                  </span>
                </span>
                <span className="w-[92px] shrink-0 text-right text-[11.5px] tabular-nums text-muted">
                  {r.status === "rest" ? (
                    "rest day"
                  ) : (
                    <>
                      {fmtVal(r.actual, r.unit)} <span className="text-faint">/ {r.mode === "AT_MOST" ? "≤" : r.mode === "NEAR" ? "≈" : ""}{fmtVal(r.target, r.unit)}{r.unit !== "%" ? ` ${r.unit}` : ""}</span>
                    </>
                  )}
                </span>
                {!compact && <span className="w-6 shrink-0 text-right text-[10.5px] text-faint">{r.weight}×</span>}
              </li>
            );
          })}
        </ul>
      )}
      {!compact && (
        <details className="group text-[11.5px] text-faint">
          <summary className="flex cursor-pointer list-none items-center gap-1 hover:text-muted">
            <Info className="size-3" /> How this score is calculated
          </summary>
          <div className="mt-2 space-y-1.5 rounded-lg bg-subtle/60 p-3 leading-relaxed">
            <p>Score = Σ(goal progress × weight) ÷ Σ(weight of goals scheduled today) × 100. Progress is capped at 100% per goal.</p>
            <p>“At least” goals count actual ÷ target. “About” goals are met within ±10%. “At most” goals lose credit as you go over.</p>
            <p>Goals not scheduled today are rest days and are excluded — they never lower your score. Nutrition goals get no credit until a meal is logged. Today&apos;s unmet goals show as in progress.</p>
            <p>Every value comes from records you logged; nothing is estimated.</p>
          </div>
        </details>
      )}
    </div>
  );
}
