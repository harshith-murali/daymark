"use client";
import * as React from "react";
import { Controller } from "react-hook-form";
import { Eye, Pencil } from "lucide-react";
import { journalEntrySchema } from "@/lib/validation";
import { saveJournalEntry } from "@/lib/actions/journal";
import { JOURNAL_KINDS } from "@/lib/constants";
import { useAction } from "@/components/app/use-action";
import { useNow } from "@/components/app/user-context";
import { Field, Input, Select, TagInput, Textarea } from "@/components/ui/form";
import { Markdown } from "@/components/app/markdown";
import { FormActions, MoreDetails, WhenFields, errorOf, grid2, useZodForm } from "./common";
import { cn } from "@/lib/utils";

export type JournalEntryInitial = {
  id?: string;
  date?: string;
  time?: string;
  title?: string | null;
  content?: string;
  kind?: string;
  tags?: string[];
  linkActivityIds?: string[];
};

const DRAFT_KEY = (date: string, id?: string) => `daymark:journal-draft:${id ?? "new"}:${date}`;

export function JournalEntryForm({
  initial,
  compact,
  onDone,
  onCancel,
  recent = [],
  tagSuggestions = [],
  source = "MANUAL",
}: {
  initial?: JournalEntryInitial;
  compact?: boolean;
  onDone?: () => void;
  onCancel?: () => void;
  recent?: { id: string; title: string; localDate: string }[];
  tagSuggestions?: string[];
  source?: "MANUAL" | "QUICK_ADD";
}) {
  const now = useNow()();
  const date = initial?.date ?? now.date;
  const form = useZodForm(journalEntrySchema, {
    date,
    time: initial?.time ?? now.time,
    title: initial?.title ?? "",
    content: initial?.content ?? "",
    kind: initial?.kind ?? "general",
    tags: initial?.tags ?? [],
    linkActivityIds: initial?.linkActivityIds ?? [],
  });
  const { pending, run } = useAction();
  const [preview, setPreview] = React.useState(false);
  const key = DRAFT_KEY(date, initial?.id);

  // Automatic draft saving (local, survives reloads until saved).
  React.useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw && !initial?.content) {
        const d = JSON.parse(raw) as { title?: string; content?: string };
        if (d.content) {
          form.setValue("content", d.content);
          if (d.title) form.setValue("title", d.title);
        }
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const content = form.watch("content") as string;
  const title = form.watch("title") as string;
  const [draftSaved, setDraftSaved] = React.useState(false);
  React.useEffect(() => {
    if (!content) return;
    const t = setTimeout(() => {
      try {
        localStorage.setItem(key, JSON.stringify({ title, content }));
        setDraftSaved(true);
      } catch {}
    }, 600);
    return () => clearTimeout(t);
  }, [content, title, key]);

  const onSubmit = form.handleSubmit((values) =>
    run(() => saveJournalEntry(initial?.id ?? null, values, source), {
      setError: form.setError as never,
      onSuccess: () => {
        try {
          localStorage.removeItem(key);
        } catch {}
        if (!initial?.id) form.reset({ ...form.getValues(), title: "", content: "", tags: [], linkActivityIds: [] });
        setDraftSaved(false);
        onDone?.();
      },
    }),
  );

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
      {!compact && (
        <div className={grid2}>
          <Field label="Title (optional)">
            <Input placeholder="A short headline" {...form.register("title")} />
          </Field>
          <Field label="Type">
            <Select {...form.register("kind")}>
              {JOURNAL_KINDS.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      )}
      <Field
        label={
          <span className="flex items-center justify-between">
            <span>Entry · markdown supported</span>
            <button type="button" onClick={() => setPreview((p) => !p)} className="inline-flex items-center gap-1 text-[11px] text-faint hover:text-fg">
              {preview ? <Pencil className="size-3" /> : <Eye className="size-3" />}
              {preview ? "Edit" : "Preview"}
            </button>
          </span>
        }
        error={errorOf(form, "content")}
        hint={draftSaved ? "Draft saved locally" : undefined}
      >
        {preview ? (
          <div className="min-h-[140px] rounded-md border border-border bg-subtle/40 px-3 py-2">
            <Markdown>{content || "_Nothing to preview_"}</Markdown>
          </div>
        ) : (
          <Textarea
            autoFocus
            rows={compact ? 5 : 9}
            placeholder="What did you do, learn, accomplish or struggle with today?"
            className={cn("font-[450]", !compact && "min-h-[180px]")}
            {...form.register("content")}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") onSubmit();
            }}
          />
        )}
      </Field>
      <Controller
        control={form.control}
        name="tags"
        render={({ field }) => (
          <Field label="Tags">
            <TagInput value={(field.value as string[]) ?? []} onChange={field.onChange} placeholder="Add tags…" suggestions={tagSuggestions} />
          </Field>
        )}
      />
      <MoreDetails label="Date, time & linked activities" defaultOpen={!compact && !!initial?.linkActivityIds?.length}>
        <WhenFields form={form} />
        {recent.length > 0 && (
          <Controller
            control={form.control}
            name="linkActivityIds"
            render={({ field }) => {
              const val = (field.value as string[]) ?? [];
              return (
                <Field label="Attach to activities" hint="Link this entry to things you logged">
                  <div className="flex max-h-40 flex-col gap-0.5 overflow-y-auto rounded-md border border-border p-1">
                    {recent.map((a) => (
                      <label key={a.id} className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-[12.5px] hover:bg-hover">
                        <input type="checkbox" className="accent-[var(--accent)]" checked={val.includes(a.id)} onChange={(e) => field.onChange(e.target.checked ? [...val, a.id] : val.filter((x) => x !== a.id))} />
                        <span className="truncate">{a.title}</span>
                        <span className="ml-auto shrink-0 text-[11px] text-faint">{a.localDate}</span>
                      </label>
                    ))}
                  </div>
                </Field>
              );
            }}
          />
        )}
      </MoreDetails>
      <FormActions pending={pending} onCancel={onCancel} submitLabel={initial?.id ? "Save changes" : "Save entry"} extra={<span className="text-[11px] text-faint">⌘↵ to save</span>} />
    </form>
  );
}
