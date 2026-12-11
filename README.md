# Daymark — personal life OS

A private, local-first app for logging and understanding your days: journal, nutrition, fitness, habits, DSA / LeetCode / Codeforces, college, projects and anything custom — with a unified timeline, calendar, heatmap, streaks, achievements, daily scorecard, weekly reviews and a local AI assistant.

Every number in the app is computed from records you logged. Nothing is estimated or invented. Your data is stored in your own Supabase database, and no AI service outside your Mac ever sees it.

## Where it runs

- **Data:** Supabase Postgres (project `daymark`, Mumbai). Daymark's tables live in a private `daymark` schema that Supabase's public Data API can't see. The app connects as a dedicated `daymark_app` role that can only read and write those tables.
- **Hosting:** Vercel project `daymark` → https://daymark-sand-sigma.vercel.app (functions in Mumbai, `bom1`). Every push to `main` on github.com/harshith-murali/daymark redeploys.
- **Secrets:** `DATABASE_URL` and `AUTH_SECRET` are set as encrypted environment variables in the Vercel project. They are not in the repo.
- **Sign-ups:** set `SIGNUP_ALLOWED_EMAILS` in Vercel to your email (or `none`) so nobody else can create an account on the public URL.

## Run it locally (optional — e.g. to use the AI assistant)

```bash
cd ~/Desktop/daymark
npm install                 # also generates the Prisma client
npm run setup               # creates .env with a random AUTH_SECRET
# set DATABASE_URL in .env (the same value as in Vercel; it's stored there as a hidden "sensitive" variable)
npm run dev                 # → http://localhost:3000 (same Supabase data as the hosted site)
```

### AI on the hosted site: your own Ollama server (Oracle Cloud Always Free)

The hosted site uses an Ollama server that **you** run — no third-party AI service ever sees your data. Daymark only accepts a remote model server over HTTPS with a secret token (`OLLAMA_API_KEY`); `scripts/oracle-ai-server.sh` sets one up on a free Oracle Cloud VM:

1. Sign up at https://cloud.oracle.com (Always Free; a card is needed for verification).
2. Create an instance: **Ubuntu 24.04**, shape **VM.Standard.A1.Flex (Ampere, ARM)** with the Always Free allowance (2 OCPUs / 12 GB on new free-tier accounts; 4 / 24 GB on pay-as-you-go accounts at no charge), assign a public IPv4, add your SSH key.
3. In the instance's subnet → Security List, add ingress rules for **TCP 80** and **TCP 443** from `0.0.0.0/0`.
4. From this folder on your Mac:
   ```bash
   ssh ubuntu@<VM_PUBLIC_IP> "DAYMARK_AI_TOKEN='$(cat .ai-server-token)' bash -s" < scripts/oracle-ai-server.sh
   ```
   It installs Ollama (loopback only), pulls `llama3.2:3b` and `llama3.2:1b`, and puts Caddy in front with automatic HTTPS at `https://<ip-with-dashes>.nip.io`. Requests without the token get 401, and only chat/model-listing endpoints are allowed.
5. Set `OLLAMA_BASE_URL=https://<ip-with-dashes>.nip.io` in Vercel (the token is already there) and redeploy. `/api/health` then shows `"ai":"ok"`.

It's CPU-only, so replies are slower than on your Mac (pick `llama3.2:1b` in Settings → AI for speed).

### Local AI (Ollama on your Mac)

When you run Daymark locally it uses the Ollama on your Mac and reads the same Supabase data. On this Mac Daymark found **Ollama 0.40.19** with `llama3.2:3b` (default) and `gemma3:4b` for chat; `bge-m3` and `nomic-embed-text` are embedding-only and are listed but not used for chat. No model was downloaded.

```bash
ollama serve                # if it isn't already running (the menu-bar app does this)
```

Choose the model in **Settings → AI Configuration**. The header shows a live indicator with the active model. If Ollama is down, everything except the assistant / AI narratives keeps working and the UI says so.

### Demo data (optional, for testing)

```bash
npm run db:seed             # creates demo@daymark.local / daymark-demo with ~120 days of data (in whatever database DATABASE_URL points to)
npm run db:seed:remove      # deletes the demo account and everything in it
```

The seed **only** touches that separate demo account (flagged `isDemo`, every activity `source = SEED`, with a banner in the UI and "test data" badges). It refuses to modify any other account. Your own account starts empty.

## Using it

| | |
|---|---|
| **⌘K / Ctrl K** | Quick Add (journal, meal, workout, problem, class, study, assignment, habit, project, custom) + search + navigation |
| **/** | Search everything |
| **g h / j / t / c / n / f / d / p / r / a** | Go to Overview, Journal, Timeline, Calendar, Nutrition, Fitness, DSA, Projects, Reviews, Assistant |
| **[** | Collapse sidebar |
| **⌘↵** | Save a journal entry |

## How it works

**One record, one activity.** Every module record (meal, workout, problem, class attended, habit check-in, journal entry…) owns exactly one `Activity` row carrying its local calendar date (in your timezone) and UTC timestamp. The timeline, calendar, heatmap, streaks, scorecard, analytics, reviews and AI context are all derived from those rows — so nothing appears twice and deleting a record removes it everywhere. Automatic habits (e.g. "Solve 2 DSA problems") read existing records rather than creating new ones.

**Daily score** = Σ(goal progress × weight) ÷ Σ(weights of goals scheduled that day) × 100. Goals have per-weekday schedules; unscheduled days are rest days and are excluded. "About" goals (e.g. calories) are met within ±10%. Nutrition goals get no credit without logged meals. Days before your account/first record are not scored. The full breakdown is shown on the overview, calendar day view and analytics.

**Streaks** count calendar days in your timezone. A scheduled day without activity breaks a streak; rest days are neutral; today never breaks a streak until it's over; future-dated records are ignored. Weekly habits count consecutive weeks meeting the target.

**Achievements** unlock on the date of the record that earned them and are revoked if those records are deleted.

**Weekly reviews** are generated for every completed week. All statistics are recomputed from records each time; the optional narrative is written by the local model from those numbers only.

### AI privacy design

- Inference runs only on Ollama at `OLLAMA_BASE_URL`. Daymark refuses any endpoint that isn't loopback or a private-network address. No external AI APIs are used.
- The model never gets database access. A question is parsed for a date range and topics; fixed, validated, per-user query functions compute summaries; only those summaries (for the relevant topics) are sent. Each answer shows which range and data functions it used.
- The system prompt forbids inventing numbers and requires saying when data is missing.
- Journal text is sent to the local model only if "Let the local model read journal text" is on (Settings → AI).

### Platforms

- **LeetCode:** auto-tracked through your **LeetHub** repo. The LeetHub browser extension pushes every accepted submission to GitHub; Daymark clones that public repo over the plain git protocol (no LeetCode scraping, no GitHub API quota) and imports each problem with its first-accepted time (the commit that first added its folder), difficulty, topics and language. Set the repo under LeetCode → Profile. LeetHub only knows what it saw after you installed it, so add older solves as baselines (Profile); baselines are added to totals but never create activity records. LeetCode contests aren't in LeetHub — log them by hand.
- **Codeforces:** auto-tracked with the official public API (`user.status`, `user.rating`) — only your handle is sent.
- **When syncing happens:** quietly in the background when you open Daymark (at most every 30 minutes per platform), every night via Vercel Cron (`/api/cron/sync-platforms`, 23:15 IST, protected by `CRON_SECRET`), and whenever you press **Sync now**. Imports are idempotent: problems/contests are matched by platform id, and problems you logged by hand are matched by URL or name and linked instead of duplicated. A failed sync is shown on the page and retried automatically.

## Project layout

```
prisma/schema.prisma        data model (Postgres) · prisma/migrations/ SQL migrations · prisma/seed.ts demo seed
src/proxy.ts                route protection (Next 16 "proxy", formerly middleware)
src/lib/engine/             pure, unit-tested logic: metrics, scorecard, streaks, achievements
src/lib/queries/            server-side read models (history, insights, timeline, reviews)
src/lib/actions/            server actions (all validated with Zod, all scoped to the signed-in user)
src/lib/ai/                 provider interface, Ollama provider, question parsing, context builder
src/app/(app)/              pages · src/app/api/ AI, search and export routes
src/components/             UI kit, forms, shell, command palette, charts, heatmap
```

## Changing the database schema

The initial migration (`prisma/migrations/0001_init`) is already applied in Supabase and recorded in `daymark._prisma_migrations`. For future schema changes, set `DIRECT_URL` in `.env` to Supabase's **session pooler** URL for the `postgres` user (Supabase dashboard → Connect), with `&schema=daymark`, then run `npx prisma migrate dev` (or `npm run db:deploy` to apply existing migrations). New tables are automatically readable/writable by `daymark_app`.

## Scripts

`npm run dev` · `build` · `start` · `lint` · `typecheck` · `test` (Vitest) · `db:migrate` · `db:deploy` · `db:seed` · `db:seed:remove` · `db:studio`

## Configuration reference (`.env`)

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Postgres connection string — Supabase transaction pooler (port 6543) with `?sslmode=require&schema=daymark` (required) |
| `DIRECT_URL` | Optional, for Prisma CLI migrations only (session pooler, a role that can run DDL) |
| `DATABASE_CA_CERT` | Optional Supabase CA certificate (PEM) to also verify the database's TLS certificate |
| `SIGNUP_ALLOWED_EMAILS` | Optional. Comma-separated emails allowed to sign up, or `none` to close sign-ups. Unset = open |
| `AUTH_SECRET` | Random string of at least 32 characters for signing session cookies (required; `npm run setup` generates one) |
| `OLLAMA_BASE_URL` | Ollama endpoint, default `http://127.0.0.1:11434`. A remote server must be `https://` and needs `OLLAMA_API_KEY` |
| `OLLAMA_API_KEY` | Bearer token for your remote AI server (checked by its Caddy proxy) |
| `OLLAMA_DEFAULT_MODEL` | Model used when Settings is on "Automatic", default `llama3.2:3b` |
| `CRON_SECRET` | Authenticates the daily platform-sync cron (Vercel sends it automatically) |
| `GITHUB_TOKEN` | Optional, only for a private LeetHub repo |

Security notes: passwords are hashed with bcrypt (12 rounds); sessions are signed, http-only, SameSite=Lax cookies (Secure behind HTTPS) that are revoked on password change; login is rate-limited; every query is scoped to the signed-in user; exports exclude password hashes and user ids. The hosted site is served over HTTPS by Vercel; the database connection uses TLS.

## Troubleshooting

- **"Daymark couldn't reach the database"** — check `DATABASE_URL`, and that the Supabase project isn't paused (free projects pause after a week without activity; restore it from the Supabase dashboard). `/api/health` shows whether the database answers.
- **AI shows "offline"** — run `ollama serve`, check `OLLAMA_BASE_URL`, and make sure a chat model is installed (`ollama list`).
- **Dates look off by a day** — set your timezone in Settings → Profile; every calendar day uses it.
