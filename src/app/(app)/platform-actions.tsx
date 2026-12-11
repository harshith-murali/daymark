"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus, RefreshCw, UserRound } from "lucide-react";
import { ContestForm, PlatformProfileForm } from "@/components/forms/dsa-forms";
import { syncPlatformNow } from "@/lib/actions/dsa";
import { useAction } from "@/components/app/use-action";
import { DialogButton } from "@/components/app/bits";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/overlay";

type Profile = { handle: string | null; baselineEasy: number; baselineMedium: number; baselineHard: number; baselineSolved: number; globalRanking: number | null; lastSyncedAt: string | null; sourceRepo: string | null };

export function PlatformActions({ platform, profile, lastRating }: { platform: "LEETCODE" | "CODEFORCES"; profile: Profile | null; lastRating: number | null }) {
  const { pending, run } = useAction();
  const router = useRouter();
  return (
    <>
      {(() => {
        const ready = platform === "CODEFORCES" ? !!profile?.handle : !!profile?.sourceRepo;
        const src = platform === "CODEFORCES" ? "codeforces.com (official API)" : `your LeetHub repo github.com/${profile?.sourceRepo ?? "…"}`;
        const tip = ready
          ? `Auto-syncs from ${src} when you open Daymark (every 30 min) and daily. Last sync: ${profile?.lastSyncedAt ? new Date(profile.lastSyncedAt).toLocaleString() : "never"}`
          : platform === "CODEFORCES"
            ? "Add your handle in Profile first"
            : "Add your LeetHub GitHub repo in Profile first";
        return (
          <Tooltip content={tip}>
            <Button size="sm" variant="secondary" loading={pending} disabled={!ready} onClick={() => run(() => syncPlatformNow(platform), { onSuccess: () => router.refresh() })}>
              <RefreshCw /> Sync now
            </Button>
          </Tooltip>
        );
      })()}
      <DialogButton label={<><UserRound /> Profile</>} title={`${platform === "LEETCODE" ? "LeetCode" : "Codeforces"} profile`} description="Baselines count problems solved before you started using Daymark.">
        {(close) => <PlatformProfileForm platform={platform} initial={profile ?? undefined} onDone={close} onCancel={close} />}
      </DialogButton>
      <DialogButton variant="primary" label={<><Plus /> Contest</>} title="Add contest" wide>
        {(close) => <ContestForm platform={platform} lastRating={lastRating} onDone={close} onCancel={close} />}
      </DialogButton>
    </>
  );
}
