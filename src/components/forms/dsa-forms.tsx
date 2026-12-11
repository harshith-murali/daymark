"use client";
import * as React from "react";
import { Controller } from "react-hook-form";
import { contestSchema, platformProfileSchema, problemSchema, revisionSchema } from "@/lib/validation";
import { logRevision, saveContest, savePlatformProfile, saveProblem } from "@/lib/actions/dsa";
import { DSA_TOPICS, PLATFORMS, PLATFORM_LABEL } from "@/lib/constants";
import { useAction } from "@/components/app/use-action";
import { useNow } from "@/components/app/user-context";
import { Checkbox, Field, Input, Select, TagInput, Textarea } from "@/components/ui/form";
import { FormActions, MoreDetails, WhenFields, errorOf, grid2, grid3, useZodForm } from "./common";

type Platform = (typeof PLATFORMS)[number];
const n = (v: number | null | undefined) => (v === null || v === undefined ? ("" as unknown as number) : v);

export type ProblemInitial = Partial<{
  id: string;
  date: string;
  time: string;
  platform: Platform;
  name: string;
  url: string | null;
  externalId: string | null;
  problemIndex: string | null;
  topics: string[];
  difficulty: "EASY" | "MEDIUM" | "HARD" | null;
  rating: number | null;
  status: "SOLVED" | "ATTEMPTED" | "REVISIT";
  timeTakenMin: number | null;
  approach: string | null;
  notes: string | null;
  timeComplexity: string | null;
  spaceComplexity: string | null;
  revisionStatus: string;
}>;

export function ProblemForm({ initial, platform, lockPlatform, compact, onDone, onCancel, source = "MANUAL" }: { initial?: ProblemInitial; platform?: Platform; lockPlatform?: boolean; compact?: boolean; onDone?: () => void; onCancel?: () => void; source?: "MANUAL" | "QUICK_ADD" }) {
  const now = useNow()();
  const form = useZodForm(problemSchema, {
    date: initial?.date ?? now.date,
    time: initial?.time ?? now.time,
    platform: initial?.platform ?? platform ?? "LEETCODE",
    name: initial?.name ?? "",
    url: initial?.url ?? "",
    externalId: initial?.externalId ?? "",
    problemIndex: initial?.problemIndex ?? "",
    topics: initial?.topics ?? [],
    difficulty: initial?.difficulty ?? "",
    rating: n(initial?.rating),
    status: initial?.status ?? "SOLVED",
    timeTakenMin: n(initial?.timeTakenMin),
    approach: initial?.approach ?? "",
    notes: initial?.notes ?? "",
    timeComplexity: initial?.timeComplexity ?? "",
    spaceComplexity: initial?.spaceComplexity ?? "",
    scheduleRevision: initial?.revisionStatus ? initial.revisionStatus !== "NONE" : false,
  });
  const { pending, run } = useAction();
  const p = form.watch("platform") as Platform;
  const isCF = p === "CODEFORCES" || p === "ATCODER" || p === "CODECHEF";

  const onSubmit = form.handleSubmit((v) =>
    run(() => saveProblem(initial?.id ?? null, v, source), {
      setError: form.setError as never,
      onSuccess: () => {
        if (!initial?.id) form.reset({ ...form.getValues(), name: "", url: "", externalId: "", problemIndex: "", topics: [], approach: "", notes: "", timeTakenMin: "" as unknown as number, rating: "" as unknown as number });
        onDone?.();
      },
    }),
  );

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
      <div className={lockPlatform ? "" : grid2}>
        {!lockPlatform && (
          <Field label="Platform">
            <Select {...form.register("platform")}>
              {PLATFORMS.map((x) => (
                <option key={x} value={x}>
                  {PLATFORM_LABEL[x]}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Problem" error={errorOf(form, "name")}>
          <Input autoFocus placeholder={p === "CODEFORCES" ? "e.g. Two Arrays" : "e.g. Two Sum"} {...form.register("name")} />
        </Field>
      </div>
      <div className={grid3}>
        {isCF ? (
          <>
            <Field label="Contest + index" hint="e.g. 1850A">
              <Input {...form.register("externalId")} />
            </Field>
            <Field label="Rating" error={errorOf(form, "rating")}>
              <Input type="number" step={100} placeholder="1200" {...form.register("rating")} />
            </Field>
          </>
        ) : (
          <>
            <Field label="Difficulty">
              <Select {...form.register("difficulty")}>
                <option value="">—</option>
                <option value="EASY">Easy</option>
                <option value="MEDIUM">Medium</option>
                <option value="HARD">Hard</option>
              </Select>
            </Field>
            <Field label="Problem # / slug" hint={p === "LEETCODE" ? "Prevents duplicates" : undefined}>
              <Input placeholder={p === "LEETCODE" ? "1" : ""} {...form.register("externalId")} />
            </Field>
          </>
        )}
        <Field label="Status">
          <Select {...form.register("status")}>
            <option value="SOLVED">Solved</option>
            <option value="ATTEMPTED">Attempted</option>
            <option value="REVISIT">Needs revisit</option>
          </Select>
        </Field>
      </div>
      <Controller
        control={form.control}
        name="topics"
        render={({ field }) => (
          <Field label="Topics">
            <TagInput value={(field.value as string[]) ?? []} onChange={field.onChange} placeholder="Arrays, Two Pointers…" suggestions={DSA_TOPICS} />
          </Field>
        )}
      />
      <div className={grid2}>
        <Field label="Time taken (min)">
          <Input type="number" inputMode="numeric" {...form.register("timeTakenMin")} />
        </Field>
        <Field label="URL" error={errorOf(form, "url")}>
          <Input type="url" placeholder="https://" {...form.register("url")} />
        </Field>
      </div>
      <MoreDetails label="Approach, complexity, notes & date" defaultOpen={!compact && !!(initial?.approach || initial?.notes)}>
        <Field label="Approach">
          <Textarea rows={3} placeholder="Key insight, algorithm…" {...form.register("approach")} />
        </Field>
        <div className={grid2}>
          <Field label="Time complexity">
            <Input placeholder="O(n log n)" className="font-mono" {...form.register("timeComplexity")} />
          </Field>
          <Field label="Space complexity">
            <Input placeholder="O(n)" className="font-mono" {...form.register("spaceComplexity")} />
          </Field>
        </div>
        <Field label="Notes">
          <Textarea rows={2} {...form.register("notes")} />
        </Field>
        <WhenFields form={form} dateLabel="Date solved" />
      </MoreDetails>
      <FormActions pending={pending} onCancel={onCancel} submitLabel={initial?.id ? "Save changes" : "Log problem"} extra={<Checkbox label="Schedule revision" {...form.register("scheduleRevision")} />} />
    </form>
  );
}

export function RevisionForm({ problemId, problemName, onDone, onCancel }: { problemId: string; problemName: string; onDone?: () => void; onCancel?: () => void }) {
  const now = useNow()();
  const form = useZodForm(revisionSchema, { problemId, date: now.date, time: now.time, durationMin: "" as unknown as number, confidence: 3, notes: "" });
  const { pending, run } = useAction();
  const onSubmit = form.handleSubmit((v) => run(() => logRevision(v), { setError: form.setError as never, onSuccess: onDone }));
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
      <p className="text-[13px] text-muted">
        Revising <span className="font-medium text-fg">{problemName}</span>
      </p>
      <div className={grid2}>
        <Field label="Confidence" hint="5 on 3+ revisions marks it mastered">
          <Select {...form.register("confidence")}>
            <option value="1">1 · Couldn&apos;t solve</option>
            <option value="2">2 · Needed hints</option>
            <option value="3">3 · Solved slowly</option>
            <option value="4">4 · Solved cleanly</option>
            <option value="5">5 · Trivial now</option>
          </Select>
        </Field>
        <Field label="Time spent (min)">
          <Input type="number" {...form.register("durationMin")} />
        </Field>
      </div>
      <Field label="Notes">
        <Input {...form.register("notes")} />
      </Field>
      <WhenFields form={form} />
      <FormActions pending={pending} onCancel={onCancel} submitLabel="Log revision" />
    </form>
  );
}

export type ContestInitial = Partial<{
  id: string;
  date: string;
  time: string;
  platform: Platform;
  name: string;
  externalId: string | null;
  rank: number | null;
  totalParticipants: number | null;
  solved: number | null;
  totalProblems: number | null;
  oldRating: number | null;
  newRating: number | null;
  performance: number | null;
  durationMin: number | null;
  notes: string | null;
}>;

export function ContestForm({ initial, platform, lastRating, onDone, onCancel }: { initial?: ContestInitial; platform: Platform; lastRating?: number | null; onDone?: () => void; onCancel?: () => void }) {
  const now = useNow()();
  const form = useZodForm(contestSchema, {
    date: initial?.date ?? now.date,
    time: initial?.time ?? now.time,
    platform: initial?.platform ?? platform,
    name: initial?.name ?? "",
    externalId: initial?.externalId ?? "",
    rank: n(initial?.rank),
    totalParticipants: n(initial?.totalParticipants),
    solved: n(initial?.solved),
    totalProblems: n(initial?.totalProblems),
    oldRating: n(initial?.oldRating ?? lastRating),
    newRating: n(initial?.newRating),
    performance: n(initial?.performance),
    durationMin: n(initial?.durationMin ?? (platform === "LEETCODE" ? 90 : 120)),
    notes: initial?.notes ?? "",
  });
  const { pending, run } = useAction();
  const onSubmit = form.handleSubmit((v) => run(() => saveContest(initial?.id ?? null, v), { setError: form.setError as never, onSuccess: onDone }));
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
      <div className={grid2}>
        <Field label="Contest" error={errorOf(form, "name")}>
          <Input autoFocus placeholder={platform === "LEETCODE" ? "Weekly Contest 430" : "Codeforces Round 990 (Div. 2)"} {...form.register("name")} />
        </Field>
        <Field label="Contest id" hint="Optional, prevents duplicates">
          <Input {...form.register("externalId")} />
        </Field>
      </div>
      <div className={grid3}>
        <Field label="Rank">
          <Input type="number" {...form.register("rank")} />
        </Field>
        <Field label="Solved">
          <Input type="number" {...form.register("solved")} />
        </Field>
        <Field label="of problems">
          <Input type="number" {...form.register("totalProblems")} />
        </Field>
      </div>
      <div className={grid3}>
        <Field label="Rating before">
          <Input type="number" {...form.register("oldRating")} />
        </Field>
        <Field label="Rating after">
          <Input type="number" {...form.register("newRating")} />
        </Field>
        <Field label="Performance">
          <Input type="number" {...form.register("performance")} />
        </Field>
      </div>
      <MoreDetails label="Date, duration & notes" defaultOpen={!!initial?.id}>
        <WhenFields form={form} />
        <div className={grid2}>
          <Field label="Duration (min)">
            <Input type="number" {...form.register("durationMin")} />
          </Field>
          <Field label="Participants">
            <Input type="number" {...form.register("totalParticipants")} />
          </Field>
        </div>
        <Field label="Notes">
          <Textarea rows={2} {...form.register("notes")} />
        </Field>
      </MoreDetails>
      <FormActions pending={pending} onCancel={onCancel} submitLabel={initial?.id ? "Save changes" : "Log contest"} />
    </form>
  );
}

export function PlatformProfileForm({ platform, initial, onDone, onCancel }: { platform: Platform; initial?: Partial<{ handle: string | null; sourceRepo: string | null; baselineEasy: number; baselineMedium: number; baselineHard: number; baselineSolved: number; globalRanking: number | null }>; onDone?: () => void; onCancel?: () => void }) {
  const form = useZodForm(platformProfileSchema, {
    platform,
    handle: initial?.handle ?? "",
    sourceRepo: initial?.sourceRepo ?? "",
    baselineEasy: initial?.baselineEasy ?? 0,
    baselineMedium: initial?.baselineMedium ?? 0,
    baselineHard: initial?.baselineHard ?? 0,
    baselineSolved: initial?.baselineSolved ?? 0,
    globalRanking: n(initial?.globalRanking),
  });
  const { pending, run } = useAction();
  const onSubmit = form.handleSubmit((v) => run(() => savePlatformProfile(v), { setError: form.setError as never, onSuccess: onDone }));
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
      <div className={grid2}>
        <Field label="Handle">
          <Input {...form.register("handle")} />
        </Field>
        {platform === "LEETCODE" && (
          <Field label="Global ranking">
            <Input type="number" {...form.register("globalRanking")} />
          </Field>
        )}
      </div>
      {platform === "LEETCODE" ? (
        <Field label="LeetHub GitHub repo" error={form.formState.errors.sourceRepo?.message}>
          <Input placeholder="owner/leetcode-submissions" {...form.register("sourceRepo")} />
        </Field>
      ) : null}
      <p className="text-xs text-faint">
        {platform === "LEETCODE"
          ? "Daymark imports every accepted submission that LeetHub pushes to this repo (first-accepted time, difficulty, topics, language). Leave empty to track manually."
          : "Daymark imports your accepted submissions and rated contests from the official Codeforces API."}
      </p>
      <p className="text-xs text-faint">Baselines are problems you solved before using Daymark. They&apos;re added to totals and clearly labelled — they never create activity records.</p>
      {platform === "LEETCODE" ? (
        <div className={grid3}>
          <Field label="Easy before">
            <Input type="number" {...form.register("baselineEasy")} />
          </Field>
          <Field label="Medium before">
            <Input type="number" {...form.register("baselineMedium")} />
          </Field>
          <Field label="Hard before">
            <Input type="number" {...form.register("baselineHard")} />
          </Field>
        </div>
      ) : (
        <Field label="Problems solved before Daymark">
          <Input type="number" {...form.register("baselineSolved")} />
        </Field>
      )}
      <FormActions pending={pending} onCancel={onCancel} />
    </form>
  );
}
