"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { RotateCcw } from "lucide-react";
import { RevisionForm } from "@/components/forms/dsa-forms";
import { EditDialog } from "@/components/app/bits";
import { Button } from "@/components/ui/button";
import { formatDay } from "@/lib/time";

export function RevisionQueue({ items, today }: { items: { id: string; name: string; next: string; count: number }[]; today: string }) {
  const [active, setActive] = React.useState<{ id: string; name: string } | null>(null);
  const router = useRouter();
  if (!items.length) return <p className="text-[12.5px] text-muted">Nothing due. Schedule revisions when logging a problem, or from its menu.</p>;
  return (
    <>
      <ul className="flex flex-col gap-1">
        {items.map((p) => (
          <li key={p.id} className="flex items-center gap-2 rounded-md px-1 py-1 text-[12.5px] hover:bg-hover/50">
            <span className="min-w-0 flex-1 truncate">{p.name}</span>
            <span className={`shrink-0 text-[11px] ${p.next < today ? "text-danger" : p.next === today ? "text-warning" : "text-faint"}`}>{p.next < today ? "overdue" : p.next === today ? "today" : formatDay(p.next)}</span>
            <Button variant="ghost" size="icon-sm" onClick={() => setActive(p)} aria-label={`Revise ${p.name}`}>
              <RotateCcw />
            </Button>
          </li>
        ))}
      </ul>
      <EditDialog open={!!active} onOpenChange={(o) => !o && setActive(null)} title="Log revision">
        {active && (
          <RevisionForm
            problemId={active.id}
            problemName={active.name}
            onDone={() => {
              setActive(null);
              router.refresh();
            }}
            onCancel={() => setActive(null)}
          />
        )}
      </EditDialog>
    </>
  );
}
