"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Controller } from "react-hook-form";
import { Archive, ArchiveRestore, CheckCircle2, Cpu, Download, MoreHorizontal, Pencil, Plus, RefreshCw, Trash2, XCircle } from "lucide-react";
import { passwordSchema, preferencesSchema, profileSchema } from "@/lib/validation";
import { changePassword } from "@/lib/actions/auth";
import { archiveCategory, deleteCategory, deleteGoal, saveAiSettings, saveGoal, savePreferences, saveProfile } from "@/lib/actions/settings";
import { useAction } from "@/components/app/use-action";
import { DialogButton, EditDialog } from "@/components/app/bits";
import { ConfirmDelete } from "@/components/app/timeline";
import { useAiStatus } from "@/components/app/ai-status";
import { CategoryForm, GoalForm } from "@/components/forms/settings-forms";
import { FormActions, errorOf, useZodForm } from "@/components/forms/common";
import { Field, Input, Select, TagInput } from "@/components/ui/form";
import { Badge, Card, CardHeader, EmptyState } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Dropdown, DropdownContent, DropdownItem, DropdownSeparator, DropdownTrigger } from "@/components/ui/overlay";
import { Icon } from "@/components/icon";
import { GOAL_METRIC_META, type GoalMetricKey } from "@/lib/constants";
import { WEEKDAY_SHORT } from "@/lib/time";
import { cn } from "@/lib/utils";

// ── Profile ──
export function ProfileForms({ name, email, timezone }: { name: string; email: string; timezone: string }) {
  const form = useZodForm(profileSchema, { name, timezone });
  const { pending, run } = useAction();
  const zones = React.useMemo(() => {
    try {
      return (Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf("timeZone");
    } catch {
      return [timezone];
    }
  }, [timezone]);
  const pw = useZodForm(passwordSchema, { current: "", next: "" });
  const pwAction = useAction();
  return (
    <div className="flex flex-col gap-4">
      <Card className="p-5">
        <CardHeader title="Profile" className="mb-4 p-0" />
        <form className="flex max-w-md flex-col gap-3" onSubmit={form.handleSubmit((v) => run(() => saveProfile(v), { setError: form.setError as never }))} noValidate>
          <Field label="Name" error={errorOf(form, "name")}>
            <Input {...form.register("name")} />
          </Field>
          <Field label="Email" hint="Used to sign in. Contact-free: Daymark never sends email.">
            <Input value={email} disabled readOnly />
          </Field>
          <Field label="Timezone" error={errorOf(form, "timezone")} hint="Every record's calendar day, streak and score uses this timezone.">
            <Select {...form.register("timezone")}>
              {zones.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </Select>
          </Field>
          <FormActions pending={pending} submitLabel="Save profile" />
        </form>
      </Card>
      <Card className="p-5">
        <CardHeader title="Password" description="Changing it signs out every other session." className="mb-4 p-0" />
        <form
          className="flex max-w-md flex-col gap-3"
          onSubmit={pw.handleSubmit((v) => pwAction.run(() => changePassword(v), { setError: pw.setError as never, onSuccess: () => pw.reset({ current: "", next: "" }) }))}
          noValidate
        >
          <Field label="Current password" error={errorOf(pw, "current")}>
            <Input type="password" autoComplete="current-password" {...pw.register("current")} />
          </Field>
          <Field label="New password" error={errorOf(pw, "next")}>
            <Input type="password" autoComplete="new-password" {...pw.register("next")} />
          </Field>
          <FormActions pending={pwAction.pending} submitLabel="Change password" />
        </form>
      </Card>
    </div>
  );
}

// ── Goals ──
type Goal = { id: string; metric: GoalMetricKey; categoryId: string | null; label: string; target: number; period: "DAILY" | "WEEKLY"; mode: "AT_LEAST" | "AT_MOST" | "NEAR"; daysOfWeek: number[]; weight: number; enabled: boolean; category: string | null };

export function GoalsManager({ goals, categories }: { goals: Goal[]; categories: { id: string; name: string }[] }) {
  const [editing, setEditing] = React.useState<Goal | null>(null);
  const [deleting, setDeleting] = React.useState<Goal | null>(null);
  const router = useRouter();
  const { pending, run } = useAction();
  const toggle = useAction();
  const daily = goals.filter((g) => g.period === "DAILY");
  const weekly = goals.filter((g) => g.period === "WEEKLY");
  const totalWeight = daily.filter((g) => g.enabled).reduce((s, g) => s + g.weight, 0);
  const row = (g: Goal) => (
    <li key={g.id} className={cn("group flex items-center gap-3 py-2.5", !g.enabled && "opacity-50")}>
      <input type="checkbox" checked={g.enabled} className="accent-[var(--accent)]" onChange={() => toggle.run(() => saveGoal(g.id, { ...g, categoryId: g.categoryId ?? "", enabled: !g.enabled }), { silent: true })} aria-label={`Enable ${g.label}`} />
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-medium">{g.label}</div>
        <div className="text-[11.5px] text-faint">
          {g.mode === "AT_MOST" ? "at most" : g.mode === "NEAR" ? "about" : "at least"} {g.target} {GOAL_METRIC_META[g.metric].unit}
          {g.category ? ` of ${g.category}` : ""}
          {g.period === "WEEKLY" ? " per week" : g.daysOfWeek.length ? ` · ${g.daysOfWeek.map((d) => WEEKDAY_SHORT[d]).join(" ")}` : " · every day"}
        </div>
      </div>
      {g.period === "DAILY" && (
        <span className="text-[11.5px] tabular-nums text-muted" title="Weight in the daily score">
          {g.weight}× {g.enabled && totalWeight ? <span className="text-faint">({Math.round((g.weight / totalWeight) * 100)}%)</span> : null}
        </span>
      )}
      <Dropdown>
        <DropdownTrigger asChild>
          <Button variant="ghost" size="icon-sm" className="opacity-50 group-hover:opacity-100" aria-label="Goal actions">
            <MoreHorizontal />
          </Button>
        </DropdownTrigger>
        <DropdownContent>
          <DropdownItem onSelect={() => setEditing(g)}>
            <Pencil /> Edit
          </DropdownItem>
          <DropdownSeparator />
          <DropdownItem danger onSelect={() => setDeleting(g)}>
            <Trash2 /> Delete
          </DropdownItem>
        </DropdownContent>
      </Dropdown>
    </li>
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex">
        <DialogButton className="ml-auto" variant="primary" label={<><Plus /> Add goal</>} title="New goal" wide>
          {(close) => <GoalForm categories={categories} onDone={close} onCancel={close} />}
        </DialogButton>
      </div>
      <Card className="p-5">
        <CardHeader title="Daily goals" description="These make up your daily score. Percentages show each goal's share of a full day." className="mb-2 p-0" />
        {daily.length ? <ul className="divide-y divide-border/60">{daily.map(row)}</ul> : <EmptyState title="No daily goals" />}
      </Card>
      <Card className="p-5">
        <CardHeader title="Weekly goals" description="Tracked on the overview and weekly review; not part of the daily score." className="mb-2 p-0" />
        {weekly.length ? <ul className="divide-y divide-border/60">{weekly.map(row)}</ul> : <EmptyState title="No weekly goals" />}
      </Card>
      <EditDialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)} title="Edit goal" wide>
        {editing && <GoalForm initial={editing} categories={categories} onDone={() => { setEditing(null); router.refresh(); }} onCancel={() => setEditing(null)} />}
      </EditDialog>
      <ConfirmDelete open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)} title={`Delete goal “${deleting?.label}”?`} description="Past scores are recalculated without it." pending={pending} onConfirm={() => deleting && run(() => deleteGoal(deleting.id), { onSuccess: () => setDeleting(null) })} />
    </div>
  );
}

// ── Categories ──
type Category = { id: string; name: string; icon: string; color: string; productive: boolean; archived: boolean; fields: { key: string; label: string; type: "text" | "number" | "boolean" | "select"; unit?: string; options?: string[] }[]; count: number };

export function CategoriesManager({ categories }: { categories: Category[] }) {
  const [editing, setEditing] = React.useState<Category | null>(null);
  const [deleting, setDeleting] = React.useState<Category | null>(null);
  const router = useRouter();
  const { pending, run } = useAction();
  return (
    <div className="flex flex-col gap-4">
      <div className="flex">
        <DialogButton className="ml-auto" variant="primary" label={<><Plus /> New category</>} title="New category" wide>
          {(close) => <CategoryForm onDone={close} onCancel={close} />}
        </DialogButton>
      </div>
      <Card className="p-5">
        {categories.length ? (
          <ul className="divide-y divide-border/60">
            {categories.map((c) => (
              <li key={c.id} className={cn("group flex items-center gap-3 py-2.5", c.archived && "opacity-50")}>
                <span className="flex size-7 items-center justify-center rounded-md" style={{ background: `${c.color}1f`, color: c.color }}>
                  <Icon name={c.icon} className="size-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-[13px] font-medium">
                    {c.name}
                    {c.archived && <Badge>archived</Badge>}
                    {!c.productive && <Badge>not productive</Badge>}
                  </div>
                  <div className="truncate text-[11.5px] text-faint">
                    {c.count} activities{c.fields.length ? ` · fields: ${c.fields.map((f) => f.label).join(", ")}` : ""}
                  </div>
                </div>
                <Dropdown>
                  <DropdownTrigger asChild>
                    <Button variant="ghost" size="icon-sm" className="opacity-50 group-hover:opacity-100" aria-label="Category actions">
                      <MoreHorizontal />
                    </Button>
                  </DropdownTrigger>
                  <DropdownContent>
                    <DropdownItem onSelect={() => setEditing(c)}>
                      <Pencil /> Edit
                    </DropdownItem>
                    <DropdownItem onSelect={() => run(() => archiveCategory(c.id, !c.archived))}>
                      {c.archived ? <ArchiveRestore /> : <Archive />} {c.archived ? "Restore" : "Archive"}
                    </DropdownItem>
                    <DropdownSeparator />
                    <DropdownItem danger onSelect={() => setDeleting(c)}>
                      <Trash2 /> Delete
                    </DropdownItem>
                  </DropdownContent>
                </Dropdown>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No categories" description="Create categories like Reading, Guitar or Chess, optionally with custom fields." />
        )}
      </Card>
      <EditDialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)} title="Edit category" wide>
        {editing && <CategoryForm initial={editing} onDone={() => { setEditing(null); router.refresh(); }} onCancel={() => setEditing(null)} />}
      </EditDialog>
      <ConfirmDelete
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete “${deleting?.name}”?`}
        description={deleting?.count ? `Its ${deleting.count} activities stay on your timeline as uncategorized. Goals for this category are removed. Archive instead to keep everything.` : "Goals for this category are removed."}
        pending={pending}
        onConfirm={() => deleting && run(() => deleteCategory(deleting.id), { onSuccess: () => setDeleting(null) })}
      />
    </div>
  );
}

// ── AI ──
export function AiSettings({ provider, model, includeJournal }: { provider: "ollama" | "none"; model: string | null; includeJournal: boolean }) {
  const { status, loading, refresh } = useAiStatus();
  const [p, setP] = React.useState(provider);
  const [m, setM] = React.useState(model ?? "");
  const [j, setJ] = React.useState(includeJournal);
  const { pending, run } = useAction();
  const chatModels = status?.models.filter((x) => x.chat) ?? [];
  const other = status?.models.filter((x) => !x.chat) ?? [];
  const gb = (b: number) => `${(b / 1e9).toFixed(1)} GB`;
  return (
    <div className="flex flex-col gap-4">
      <Card className="p-5">
        <div className="flex items-center gap-3">
          <Cpu className="size-5 text-muted" />
          <div className="flex-1">
            <div className="text-[13.5px] font-medium">Ollama {status?.version ? <span className="font-mono text-[12px] text-faint">v{status.version}</span> : null}</div>
            <div className="font-mono text-[11.5px] text-faint">{status?.endpoint || "—"}</div>
          </div>
          {loading ? (
            <Badge>checking…</Badge>
          ) : status?.available ? (
            <Badge className="text-success">
              <CheckCircle2 className="size-3" /> Connected
            </Badge>
          ) : (
            <Badge className="text-danger">
              <XCircle className="size-3" /> {provider === "none" ? "Disabled" : "Unreachable"}
            </Badge>
          )}
          <Button variant="ghost" size="icon-sm" onClick={() => refresh()} aria-label="Refresh status">
            <RefreshCw />
          </Button>
        </div>
        {status?.error && <p className="mt-3 rounded-md bg-subtle p-2.5 text-[12px] text-muted">{status.error}</p>}
        <p className="mt-3 text-[11.5px] leading-relaxed text-faint">
          The endpoint comes from <code>OLLAMA_BASE_URL</code>. It must be on your machine or private network, or your own AI server over HTTPS with a secret token (<code>OLLAMA_API_KEY</code>) — Daymark refuses any other endpoint and never uses third-party AI services. Daymark never downloads models; use <code>ollama pull &lt;model&gt;</code> on the server yourself.
        </p>
      </Card>

      <Card className="p-5">
        <CardHeader title="Provider & model" className="mb-3 p-0" />
        <div className="flex flex-col gap-4">
          <Field label="AI provider">
            <Select className="max-w-xs" value={p} onChange={(e) => setP(e.target.value as "ollama" | "none")}>
              <option value="ollama">Ollama (local)</option>
              <option value="none">Off — disable all AI features</option>
            </Select>
          </Field>
          {p === "ollama" && (
            <Field label="Chat model" hint={status?.selectedModel ? `Currently used: ${status.selectedModel}${!m ? " (automatic)" : ""}` : undefined}>
              <div className="flex flex-col gap-1.5">
                <label className={cn("flex cursor-pointer items-center gap-3 rounded-lg border p-2.5 text-[12.5px]", !m ? "border-accent/50 bg-accent-soft" : "border-border hover:bg-hover")}>
                  <input type="radio" name="model" checked={!m} onChange={() => setM("")} className="accent-[var(--accent)]" />
                  <span className="flex-1">Automatic <span className="text-faint">— OLLAMA_DEFAULT_MODEL, else the smallest installed Llama</span></span>
                </label>
                {chatModels.map((x) => (
                  <label key={x.name} className={cn("flex cursor-pointer items-center gap-3 rounded-lg border p-2.5 text-[12.5px]", m === x.name ? "border-accent/50 bg-accent-soft" : "border-border hover:bg-hover")}>
                    <input type="radio" name="model" checked={m === x.name} onChange={() => setM(x.name)} className="accent-[var(--accent)]" />
                    <span className="flex-1 font-mono">{x.name}</span>
                    <span className="text-[11px] text-faint">
                      {[x.parameterSize, x.quantization, gb(x.sizeBytes)].filter(Boolean).join(" · ")}
                      {status?.loaded.includes(x.name) ? " · in memory" : ""}
                    </span>
                  </label>
                ))}
                {!loading && !chatModels.length && <p className="text-[12px] text-muted">No chat-capable models found{status?.available ? "" : " (Ollama unreachable)"}.</p>}
                {other.length > 0 && <p className="text-[11px] text-faint">Not usable for chat (embedding-only): {other.map((x) => x.name).join(", ")}</p>}
              </div>
            </Field>
          )}
          <label className="flex items-start gap-2.5 text-[12.5px]">
            <input type="checkbox" checked={j} onChange={(e) => setJ(e.target.checked)} className="mt-0.5 accent-[var(--accent)]" />
            <span>
              Let the local model read journal text
              <span className="block text-[11.5px] text-faint">When off, the assistant and weekly reviews only see counts and tags from your journal — never its contents. Either way, nothing leaves your machine.</span>
            </span>
          </label>
          <div>
            <Button variant="primary" size="sm" loading={pending} onClick={() => run(() => saveAiSettings({ aiProvider: p, aiModel: m, aiIncludeJournal: j }), { onSuccess: () => refresh() })}>
              Save AI settings
            </Button>
          </div>
        </div>
      </Card>

      <Card className="p-5 text-[12px] leading-relaxed text-muted">
        <CardHeader title="How the assistant uses your data" className="mb-2 p-0" />
        <ol className="list-decimal space-y-1 pl-4">
          <li>Your question is parsed for a date range (e.g. “this week”, “last 30 days”) and topics.</li>
          <li>Daymark runs fixed, validated query functions for your account only — the model never gets database access or writes SQL.</li>
          <li>Only the computed summary for those topics is sent to the local model, with instructions to use only those numbers and say when data is missing.</li>
          <li>Each answer shows which range and data functions it was based on.</li>
        </ol>
      </Card>
    </div>
  );
}

// ── Preferences ──
export function PreferencesForm({ theme, weekStartsOn, customMeals }: { theme: "dark" | "light" | "system"; weekStartsOn: number; customMeals: string[] }) {
  const form = useZodForm(preferencesSchema, { theme, weekStartsOn, customMeals });
  const { pending, run } = useAction();
  return (
    <Card className="p-5">
      <form
        className="flex max-w-md flex-col gap-4"
        onSubmit={form.handleSubmit((v) =>
          run(() => savePreferences(v), {
            setError: form.setError as never,
            onSuccess: () => {
              const dark = v.theme === "dark" || (v.theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
              document.documentElement.classList.toggle("dark", dark);
            },
          }),
        )}
        noValidate
      >
        <Field label="Theme">
          <Select {...form.register("theme")}>
            <option value="dark">Dark</option>
            <option value="light">Light</option>
            <option value="system">Match system</option>
          </Select>
        </Field>
        <Field label="Week starts on" hint="Affects weekly goals, reviews, calendar and heatmap layout.">
          <Select {...form.register("weekStartsOn")}>
            {WEEKDAY_SHORT.map((d, i) => (
              <option key={d} value={i}>
                {["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][i]}
              </option>
            ))}
          </Select>
        </Field>
        <Controller
          control={form.control}
          name="customMeals"
          render={({ field }) => (
            <Field label="Custom meal labels" hint="Extra meal names offered when logging food (e.g. Pre-workout, Late snack).">
              <TagInput value={(field.value as string[]) ?? []} onChange={field.onChange} placeholder="Add a label…" />
            </Field>
          )}
        />
        <FormActions pending={pending} submitLabel="Save preferences" />
      </form>
    </Card>
  );
}

// ── Export ──
export function ExportPanel({ tables, counts }: { tables: readonly string[]; counts: Record<string, number> }) {
  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-wrap items-center gap-3 p-5">
        <div className="flex-1">
          <div className="text-[13.5px] font-medium">Everything as JSON</div>
          <div className="text-[12px] text-faint">One file with all your records. Password hashes and internal user ids are never included.</div>
        </div>
        <Button variant="primary" size="sm" asChild>
          <a href="/api/export?format=json" download>
            <Download /> Download JSON
          </a>
        </Button>
      </Card>
      <Card className="p-5">
        <CardHeader title="CSV per table" description="Open in a spreadsheet." className="mb-3 p-0" />
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {tables.map((t) => (
            <a key={t} href={`/api/export?format=csv&table=${t}`} download className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-[12.5px] hover:bg-hover">
              <Download className="size-3.5 text-faint" />
              <span className="flex-1">{t}</span>
              <span className="text-[11px] tabular-nums text-faint">{counts[t] ?? 0}</span>
            </a>
          ))}
        </div>
      </Card>
    </div>
  );
}
