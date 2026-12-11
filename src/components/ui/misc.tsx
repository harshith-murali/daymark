import * as React from "react";
import { cn } from "@/lib/utils";

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-xl border border-border bg-panel shadow-card", className)} {...props} />;
}

export function CardHeader({ title, description, action, icon, className }: { title: React.ReactNode; description?: React.ReactNode; action?: React.ReactNode; icon?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-center justify-between gap-3 px-4 pt-3.5 pb-2", className)}>
      <div className="flex min-w-0 items-center gap-2">
        {icon}
        <div className="min-w-0">
          <h3 className="truncate text-[13px] font-semibold tracking-tight">{title}</h3>
          {description && <p className="truncate text-[11.5px] text-faint">{description}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

export function Badge({ className, color, children, ...props }: React.HTMLAttributes<HTMLSpanElement> & { color?: string }) {
  return (
    <span
      className={cn("inline-flex h-5 items-center gap-1 rounded-[5px] border border-border bg-subtle px-1.5 text-[11px] font-medium text-muted whitespace-nowrap", className)}
      style={color ? { color, borderColor: `${color}33`, background: `${color}14` } : undefined}
      {...props}
    >
      {children}
    </span>
  );
}

export function Progress({ value, color, className, height = 6 }: { value: number; color?: string; className?: string; height?: number }) {
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className={cn("w-full overflow-hidden rounded-full bg-subtle", className)} style={{ height }} role="progressbar" aria-valuenow={Math.round(v * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full transition-[width] duration-500 ease-out" style={{ width: `${v * 100}%`, background: color ?? "var(--accent)" }} />
    </div>
  );
}

export function Ring({ value, size = 56, stroke = 5, color = "var(--accent)", children }: { value: number | null; size?: number; stroke?: number; color?: string; children?: React.ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = value === null ? 0 : Math.max(0, Math.min(1, value));
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--subtle)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v)} style={{ transition: "stroke-dashoffset 700ms cubic-bezier(.2,.8,.2,1)" }} />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("relative overflow-hidden rounded-md bg-subtle before:absolute before:inset-0 before:-translate-x-full before:animate-[shimmer_1.4s_infinite] before:bg-gradient-to-r before:from-transparent before:via-hover before:to-transparent", className)} />;
}

export function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return <kbd className={cn("inline-flex h-[18px] min-w-[18px] items-center justify-center rounded border border-border bg-subtle px-1 font-mono text-[10px] text-faint", className)}>{children}</kbd>;
}

export function EmptyState({ icon, title, description, action, className }: { icon?: React.ReactNode; title: string; description?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-2 px-6 py-10 text-center", className)}>
      {icon && <div className="mb-1 flex size-10 items-center justify-center rounded-xl border border-border bg-subtle text-faint [&_svg]:size-4.5">{icon}</div>}
      <p className="text-[13px] font-medium">{title}</p>
      {description && <p className="max-w-sm text-xs leading-relaxed text-faint">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Stat({ label, value, sub, color, className }: { label: React.ReactNode; value: React.ReactNode; sub?: React.ReactNode; color?: string; className?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      <div className="flex items-center gap-1.5 text-[11.5px] text-faint">
        {color && <span className="size-1.5 rounded-full" style={{ background: color }} />}
        {label}
      </div>
      <div className="mt-0.5 truncate text-lg font-semibold tracking-tight tabular">{value}</div>
      {sub && <div className="truncate text-[11px] text-faint">{sub}</div>}
    </div>
  );
}

export function PageHeader({ title, description, actions, icon, children }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; icon?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {icon}
          <div className="min-w-0">
            <h1 className="text-[19px] font-semibold tracking-tight">{title}</h1>
            {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  );
}

export function ModuleIcon({ color, children, size = "md" }: { color: string; children: React.ReactNode; size?: "sm" | "md" | "lg" }) {
  const s = size === "sm" ? "size-6 [&_svg]:size-3.5 rounded-md" : size === "lg" ? "size-9 [&_svg]:size-4.5 rounded-lg" : "size-7 [&_svg]:size-3.5 rounded-md";
  return (
    <span className={cn("inline-flex shrink-0 items-center justify-center", s)} style={{ background: `${color}1f`, color, boxShadow: `inset 0 0 0 1px ${color}2e` }}>
      {children}
    </span>
  );
}

export function SectionLabel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("mb-2 text-[11px] font-medium uppercase tracking-[0.06em] text-faint", className)}>{children}</div>;
}
