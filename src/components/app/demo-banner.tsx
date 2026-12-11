import { FlaskConical } from "lucide-react";

export function DemoBanner() {
  return (
    <div className="mb-4 flex items-center gap-2 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-[12.5px] text-warning">
      <FlaskConical className="size-4 shrink-0" />
      <span>
        You are signed in to the <b>demo account</b>. All records here are generated test data, separate from real accounts.
      </span>
    </div>
  );
}
