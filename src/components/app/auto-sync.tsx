"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { autoSyncPlatforms } from "@/lib/actions/dsa";

const KEY = "daymark:auto-sync-at";
const CLIENT_GAP_MS = 5 * 60 * 1000;

/** Quietly syncs Codeforces/LeetCode in the background when you open Daymark (server throttles to every 30 min). */
export function AutoSync() {
  const router = useRouter();
  React.useEffect(() => {
    let cancelled = false;
    const run = () => {
      try {
        const last = Number(sessionStorage.getItem(KEY) ?? 0);
        if (Date.now() - last < CLIENT_GAP_MS) return;
        sessionStorage.setItem(KEY, String(Date.now()));
      } catch {
        /* storage unavailable: rely on the server throttle */
      }
      autoSyncPlatforms()
        .then((r) => {
          if (cancelled || r.imported === 0) return;
          r.messages.forEach((m) => toast.success(`Synced — ${m}`));
          router.refresh();
        })
        .catch(() => {});
    };
    run();
    const onVisible = () => document.visibilityState === "visible" && run();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [router]);
  return null;
}
