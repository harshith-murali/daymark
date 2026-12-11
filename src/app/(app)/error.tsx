"use client";
import * as React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/misc";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  React.useEffect(() => {
    console.error(error);
  }, [error]);
  const db = /ECONNREFUSED|connect|pool|database|Prisma/i.test(error.message);
  return (
    <Card className="mx-auto mt-10 max-w-lg p-6 text-center">
      <AlertTriangle className="mx-auto size-6 text-warning" />
      <h2 className="mt-3 text-[15px] font-semibold">Something went wrong</h2>
      <p className="mt-1 text-[12.5px] text-muted">{db ? "Daymark couldn't reach the database. Check DATABASE_URL (Supabase connection string) and that the Supabase project is not paused." : "This page hit an unexpected error. Your data is safe."}</p>
      {error.digest && <p className="mt-2 font-mono text-[11px] text-faint">ref {error.digest}</p>}
      <Button className="mt-4" size="sm" onClick={reset}>
        <RotateCcw /> Try again
      </Button>
    </Card>
  );
}
