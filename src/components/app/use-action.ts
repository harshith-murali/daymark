"use client";
import * as React from "react";
import { toast } from "sonner";
import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import type { ActionResult } from "@/lib/actions/utils";

/** Runs a server action with pending state, toasts and field-error mapping. */
export function useAction() {
  const [pending, startTransition] = React.useTransition();
  const run = React.useCallback(
    <T,>(
      fn: () => Promise<ActionResult<T>>,
      opts: { onSuccess?: (data?: T) => void; setError?: UseFormSetError<FieldValues>; silent?: boolean; successMessage?: string } = {},
    ) =>
      new Promise<boolean>((resolve) => {
        startTransition(async () => {
          try {
            const res = await fn();
            if (res.ok) {
              if (!opts.silent) toast.success(opts.successMessage ?? res.message ?? "Saved");
              opts.onSuccess?.(res.data);
              resolve(true);
            } else {
              if (res.fieldErrors && opts.setError) {
                for (const [k, v] of Object.entries(res.fieldErrors)) opts.setError(k as Path<FieldValues>, { message: v });
              }
              toast.error(res.error);
              resolve(false);
            }
          } catch (e) {
            if ((e as Error)?.message?.includes("NEXT_REDIRECT")) throw e;
            toast.error("Couldn't reach the server. Please try again.");
            resolve(false);
          }
        });
      }),
    [],
  );
  return { pending, run };
}
