# Technical Design — OAuth Integration Readiness Guide

**Status:** Approved architecture (Stage 3), with refinements incorporated
**Date:** 2026-12-05
**Inputs:** `CLAUDE.md`, `docs/prd.md`, `docs/MVP_SCOPE.md`
**Next stage:** Stage 4 — Implementation (not started; requires approval)

Legend: ✅ approved decision · 🔶 design detail introduced in this document (open to review) · ⚠️ verify during implementation

---

## 1. Codebase Reconnaissance (as of 2026-12-05)

| Item | Finding |
|---|---|
| Files | `CLAUDE.md`, `docs/prd.md`, `docs/MVP_SCOPE.md`, `docs/TECHNICAL_DESIGN.md` |
| Framework / dependencies | None — no `package.json`, `tsconfig`, configs or `.env` |
| Git | Not initialised |
| Local toolchain | Node v26.10.0, npm 11.19.1, git 2.50, GitHub CLI 2.101 (no pnpm, Vercel CLI or Supabase CLI — none required) |

Greenfield project. Implementation begins with scaffolding and `git init`.

## 2. Tech Stack

| Layer | Choice | Status |
|---|---|---|
| Framework | Next.js (App Router), single application for UI and API | ✅ |
| Language | TypeScript | ✅ |
| Styling | Tailwind CSS + small hand-written components (no component library) | ✅ |
| API | One route handler: `POST /api/generate`; pages read data in server components | ✅ |
| Validation & types | Zod — single source of truth for guide schema, LLM output format, curated JSON and API input | ✅ |
| Database | Supabase Free (PostgreSQL), accessed server-side via `@supabase/supabase-js` | ✅ |
| LLM | OpenAI official SDK (`openai`), Responses API with Zod structured output | ✅ |
| Web research | Tavily Search API via plain `fetch` | ✅ |
| Tests | Vitest (unit tests) | ✅ |
| Hosting | Vercel Hobby, deployed from GitHub | ✅ subject to §9 |

### Dependencies

Runtime: `next`, `react`, `react-dom`, `zod`, `openai`, `@supabase/supabase-js`, `server-only`.
Dev: `typescript`, `tailwindcss` (+ its PostCSS plugin from the Next.js scaffold), `vitest`, `@types/*`, ESLint (scaffold default).

No other runtime dependencies. No Tavily SDK, ORM, component library, Redis, queue or monitoring service.

⚠️ Confirm at install time that the installed `openai` SDK's Zod helper supports the installed Zod major version.

## 3. Architecture

```
                     ┌───────────────────────── Vercel (one Next.js app, Fluid compute) ─────────────────────────┐
                     │                                                                                            │
Browser ─ GET / ─────┼─▶ Directory page (server) ◀── content/guides/*.json (static, bundled, Zod-validated)         │
  │                  │     └─ client-side search over 3 apps (no network)                                         │
  │                  │                                                                                            │
  ├─ GET /guides/[slug] ─▶ Curated guide page (pre-rendered at build; no DB, no external API)                     │
  │                  │                                                                                            │
  ├─ GET /generate?q=… ─▶ Generate page (client): input → curated-match notice → staged progress → error/retry   │
  │                  │                                                                                            │
  ├─ POST /api/generate {input, force} ─▶ Route handler (server-only, maxDuration = 90)                           │
  │                  │   1. Validate input (Zod)                                                                  │
  │                  │   2. Curated match → {type:"curated", slug} unless force=true                              │
  │                  │   3. Derive client IP (trusted only on Vercel, §6.4) → salted SHA-256 hash                  │
  │                  │   4. RPC try_record_generation_attempt(ip_hash) ── atomic check + insert ──┐              │
  │                  │   5. MOCK? (dev only) → sample guide, skip 6–8                              │              │
  │                  │   6. Tavily search (advanced, ≤5 results, chunks only) ────▶ Tavily API     │              │
  │                  │   7. Evidence gate: no usable sources → 422, stop                           │              │
  │                  │   8. OpenAI structured output (1 call, maxRetries 0) ──────▶ OpenAI API     │              │
  │                  │   9. Server-side verification (official domains, citations, Unknown fill)  │              │
  │                  │  10. Insert guide ─────────────────────────────────────────────────────────┤              │
  │  ◀── {type:"generated", id} ──────────────────────────────────────────────────────────────────│              │
  │                  │                                                                             ▼              │
  └─ GET /generated/[id] ─▶ Generated guide page (server) ── select by id ──▶ Supabase Postgres                  │
                     │                                                          guides, generation_attempts,      │
                     │  Secrets: Vercel env vars (server only)                  try_record_generation_attempt()   │
                     └────────────────────────────────────────────────────────────────────────────────────────────┘
```

### 3.1 Frontend ↔ backend communication

- Pages are server components; they read curated JSON or Supabase directly — no internal API calls.
- The only browser-initiated API call is `POST /api/generate` with JSON `{ input: string, force?: boolean }`.
- Responses:

| Outcome | HTTP | Body |
|---|---|---|
| Guide generated | 200 | `{ type: "generated", id }` |
| Curated match (no `force`) | 200 | `{ type: "curated", slug }` |
| Invalid input | 400 | `{ error: { code: "invalid_input", message } }` |
| Insufficient evidence | 422 | `{ error: { code: "insufficient_evidence", message } }` |
| Per-IP limit | 429 | `{ error: { code: "ip_rate_limited", message } }` |
| Global daily cap | 429 | `{ error: { code: "daily_cap_reached", message } }` |
| Research / LLM / output failure | 502 | `{ error: { code: "research_failed" \| "generation_failed", message } }` |
| Timeout | 504 | `{ error: { code: "timeout", message } }` |

- Error messages are fixed, user-facing strings. Raw upstream errors, stack traces and request details are logged server-side only and never returned.
- On success the client navigates to `/generated/{id}`; the page re-reads the guide from the database, which also proves persistence.
- Staged loading is a fixed client-side message sequence on a timer while the request is pending. The Generate button is disabled while a request is in flight.

### 3.2 Generation workflow

| Step | Action | External cost |
|---|---|---|
| 1 | Validate and normalise input (trim, length 2–100, name or URL; URL → hostname) | — |
| 2 | Curated match by name, alias, slug or official domain; return curated slug unless `force` | — |
| 3 | Derive IP hash (§6.4) | — |
| 4 | Atomic rate-limit RPC (§4.3); reject with 429 if either limit reached | 1 DB call |
| 5 | If mock mode (§7): return sample guide after short delay, then go to step 10 | — |
| 6 | One Tavily search (§3.3) with 20s timeout | 2 Tavily credits |
| 7 | Evidence gate: zero results with usable content → 422, no OpenAI call, nothing saved | — |
| 8 | One OpenAI call (§3.4) with 60s timeout, `maxRetries: 0` | ~1 mini-model call |
| 9 | Server-side verification (§5) | — |
| 10 | Insert guide; return id | 1 DB call |

Time budget: ≤20s research + ≤60s generation + DB calls < 90s route `maxDuration`.

No step is retried automatically. A user-triggered Retry is a new request and counts as a new attempt.

### 3.3 Tavily request

- `search_depth: "advanced"` (2 credits) — set explicitly.
- `max_results: 5`.
- `chunks_per_source: 3` (relevant excerpts only); `include_raw_content: false`; `include_answer: false`.
- Query (🔶): `"<app name> OAuth app setup developer documentation scopes app review verification"`.
- If the user supplied a website, `include_domains` is set to that base domain.
- Each excerpt is trimmed to a per-source character cap before prompting, keeping total prompt input ≈10–12k tokens.

**Resolved by a live test (Phase 4):** `include_domains: ["hubspot.com"]` returned `developers.hubspot.com` pages, so the base domain is enough. Original note: Tavily documentation is inconsistent on whether `include_domains` matches subdomains (e.g. `developers.hubspot.com` for `hubspot.com`) and whether it is a hard filter. Verify with one test call during implementation; if subdomains are excluded, use the documented wildcard form (`*.example.com`) alongside the base domain.

### 3.4 OpenAI request

- Model from `OPENAI_MODEL` (read in one place, `lib/env.ts`; never hardcoded elsewhere).
- Responses API with strict JSON-schema structured output generated from the Zod LLM-output schema.
- `max_output_tokens` ≈ 6,000. No reasoning parameter is sent by default, so the call works across models (GPT-5.4 mini defaults to reasoning effort `none`, the fastest and cheapest setting).
- `maxRetries: 0` on the client (the SDK retries twice by default — this must be overridden).
- Prompt rules: use only the supplied sources; cite sources by their short IDs (`S1`–`S5`), never by URL; label every claim; mark anything not supported as Unknown; never invent scopes, timelines or approval rules.
- Responses with `status: "incomplete"` (token cap) or a refusal are treated as `generation_failed`. Output is re-parsed with Zod before verification.

### 3.5 Secrets

- Stored only in Vercel project environment variables and in a gitignored `.env.local` for local development.
- No variable uses the `NEXT_PUBLIC_` prefix, so none can be inlined into client bundles.
- `lib/services/*` and `lib/env.ts` import `server-only`; importing them from a client component fails the build.
- `.env.example` lists variable names only.

### 3.6 Persistence, retrieval and public URLs

| Guide type | URL | Source |
|---|---|---|
| Curated | `/guides/slack`, `/guides/google-drive`, `/guides/hubspot` | Static JSON, pre-rendered |
| Generated | `/generated/<uuid>` | `guides` table, one `select` by id |

- UUID v4 generated by Postgres (`gen_random_uuid()`), unguessable.
- Generated guide pages validate the stored JSON with Zod before rendering; unknown or invalid ids render the 404 page with a link back to the directory.
- No authentication on any page. Copy-link copies `window.location.href`.

## 4. Database Design (Supabase Free)

### 4.1 Tables

```sql
create table guides (
  id          uuid        primary key default gen_random_uuid(),
  app_input   text        not null,               -- what the user typed (name or URL)
  guide       jsonb       not null,               -- full verified guide document (§5.1)
  created_at  timestamptz not null default now()
);

create table generation_attempts (
  id          bigint      generated always as identity primary key,
  ip_hash     text        not null,               -- salted SHA-256 of client IP; never the raw IP
  created_at  timestamptz not null default now()
);

create index generation_attempts_ip_created_idx on generation_attempts (ip_hash, created_at);
create index generation_attempts_created_idx    on generation_attempts (created_at);
```

- No relationships between tables by design: attempts are only for rate limiting.
- The full guide is stored as one `jsonb` document; no normalised claim or source tables.
- Expected size ≈10–20 KB per guide — negligible against the 500 MB free-tier database.

### 4.2 Security

- Row Level Security enabled on both tables with **no policies**: the publishable/anon key has no access.
- The server uses the Supabase secret key (bypasses RLS). The browser never talks to Supabase.
- `EXECUTE` on the rate-limit function is revoked from `public`, `anon` and `authenticated`, and granted only to `service_role`. (Postgres grants `EXECUTE` to `PUBLIC` by default, and Supabase exposes functions over its Data API — the revoke is required.)

### 4.3 Atomic rate limiting

One PostgreSQL function, called via `supabase.rpc`:

`try_record_generation_attempt(p_ip_hash text, p_ip_limit int, p_global_limit int) returns text`

Logic, executed in a single transaction:
1. Acquire a transaction-scoped advisory lock (`pg_advisory_xact_lock` on a fixed key). This serialises concurrent attempts so two simultaneous requests cannot both pass a limit. Serialisation cost is irrelevant at ≤50 attempts/day.
2. Count all attempts since the start of the current **UTC day**. If `≥ p_global_limit` → return `'daily_cap_reached'`.
3. Count attempts for `p_ip_hash` in the last **rolling hour**. If `≥ p_ip_limit` → return `'ip_rate_limited'`.
4. Insert the attempt and return `'ok'`.

- Limits (5 and 50) are constants in TypeScript (`lib/rate-limit.ts`) passed as parameters — one place to read them.
- Rejected requests are not recorded; only attempts that proceed to research are counted (including attempts that later fail, and user-triggered retries).
- Old rows need no cleanup job; queries filter by time window via the indexes.
- The table and function are created by a single `supabase/schema.sql` run manually once in the Supabase SQL editor.

## 5. Guide Schema and Source Verification

### 5.1 Guide document (stored and curated)

```
Guide
  schemaVersion: 1
  kind: "curated" | "generated"
  app: { name, description, website | null, officialDomains: string[] }
  oauthSupport: "supported" | "not_established"
  readiness: { difficulty: "Easy" | "Medium" | "Hard", rationale: Claim }
  timeEstimate:
    activeSetup:      { range, basis: "documented" | "inferred", claim: Claim }
    externalWaiting:  { range, basis: "documented" | "inferred", claim: Claim }
  prerequisites: Claim[]
  setupSteps: { order, title, detail: Claim }[]
  scopes: { scope, purpose: Claim }[]
  approval: { required: "yes" | "no" | "conditional" | "unknown", summary: Claim, triggers: Claim[] }
  blockers: Claim[]
  nextAction: Claim
  agentAssessment:
    researched: string[]
    counts: { verified, inferred, unknown }          -- computed server-side after verification
    uncertainties: string[]
    testingStatement: "Documentation only — not tested in provider portal."
  sources: { id, url, title, isOfficial }[]          -- filled server-side from Tavily results
  meta: { generatedAt | lastReviewedAt, model | null, mock: boolean }

Claim: { text, confidence: "verified" | "inferred" | "unknown", sourceIds: string[] }
```

- The **LLM output schema** is a subset (no `sources`, `isOfficial`, `counts`, `testingStatement` or `meta`); the server adds those fields.
- Designed for OpenAI strict mode: every field required, `nullable` instead of optional, enums for fixed values.
- Curated JSON files are validated against the same Zod schema in a unit test and at build time.

### 5.2 Official-domain rules (the LLM never decides)

The set of canonical official domains `D` is determined only from trusted inputs:

| Case | Source of `D` |
|---|---|
| Curated app | Static `officialDomains` list in the curated JSON |
| User supplied a website | Base domain of that URL (the user's explicit statement of the provider) |
| Name only | Base domains of Tavily result URLs whose first label **exactly equals** the normalised first word of the app name, or the full name with spaces removed (e.g. "HubSpot" → `hubspot.com`; "Google Drive" → `google.com`) |

- **Base domain** = last two hostname labels (simple rule, no Public Suffix List dependency). This is deliberately conservative: platform subdomains such as `hubspot.github.io` or `acme.readme.io` reduce to `github.io` / `readme.io` and are **not** treated as official; multi-part TLDs (e.g. `.co.uk`) also fail to match. Both failures downgrade claims (safe direction) rather than over-verify.
- A source is official only if its URL hostname equals a domain in `D` or is a subdomain of one.
- Any domain reported by the LLM is ignored.
- If `D` is empty (name-only input with no matching result), all claims are at most Inferred and the guide states that official documentation could not be established; the UI suggests entering the provider's website for stronger verification.

### 5.3 Claim verification

1. The prompt lists sources as `S1`–`S5`; the LLM cites only IDs. The server maps IDs to the actual Tavily URLs, so fabricated URLs are impossible. IDs not in the retrieved set are dropped.
2. A claim keeps **Verified** only if at least one remaining cited ID maps to an official source (§5.2).
3. A claim labelled Verified that fails rule 2 is downgraded to **Inferred**.
4. Claims labelled Unknown remain Unknown; Inferred claims remain Inferred.
5. Time-estimate `basis` becomes `"inferred"` unless its claim is Verified.
6. Empty sections are filled with an explicit Unknown claim (e.g. "No official documentation found for approval requirements").
7. `counts` and `sources` are computed from the verified result. Only sources cited at least once are listed, each tagged official or non-official.

(P1-2, excerpt-in-source matching, would add a further check at step 2 if time permits.)

## 6. Hosting and Platform

### 6.1 Vercel Hobby — verified limits

Verified against current Vercel documentation on 2026-12-05:
- Vercel Functions run on Fluid compute, enabled by default for new projects.
- Hobby on Fluid compute: default and maximum duration are both **300 seconds**; the extended-duration option is not available on Hobby.
- A `maxDuration` exported from the route file takes precedence over project defaults.

Design: `export const maxDuration = 90` on `app/api/generate/route.ts` — within the 300s plan limit.

⚠️ Older Vercel announcements cite a 60-second Hobby maximum (pre-Fluid). During setup, confirm Fluid compute is enabled on the project; if it is not, the 90s value would exceed the legacy limit.

### 6.2 Plan eligibility

Vercel's Terms of Service restrict Hobby to personal or non-commercial use. A non-monetised take-home demo appears to fit, but eligibility is the account owner's judgement. ⚠️ Owner to confirm.

### 6.3 Environment variables

| Variable | Secret | Scope | Purpose |
|---|---|---|---|
| `OPENAI_API_KEY` | Yes | Server | OpenAI authentication |
| `OPENAI_MODEL` | No | Server | Model id (default documented in `.env.example`) |
| `TAVILY_API_KEY` | Yes | Server | Tavily authentication |
| `SUPABASE_URL` | No | Server | Supabase project URL (not public — browser never calls Supabase) |
| `SUPABASE_SECRET_KEY` | Yes | Server | Supabase secret key (`sb_secret_…`, or legacy service-role key) |
| `IP_HASH_SALT` | Yes | Server | Salt for IP hashing (prevents reversing IPv4 hashes) |
| `MOCK_GENERATION` | No | Server, development only | `true` enables mock generation in `next dev` (§7) |

There are **no public (`NEXT_PUBLIC_`) variables**. `lib/env.ts` validates required variables with Zod at first use and fails with a clear server-side error if any are missing. In mock mode, OpenAI and Tavily keys are not required.

### 6.4 Client IP

Revised after Phase 3 review: `x-forwarded-for` is client-controlled anywhere that is not behind a trusted proxy, so it is no longer trusted unconditionally.

- **On Vercel only** (`VERCEL=1`, a system environment variable Vercel sets), the client IP is the first valid IP in `x-forwarded-for`. Vercel's documentation says it overwrites this header and does not forward external values, to prevent spoofing.
- **Everywhere else** (`next start` on a laptop, a self-hosted server, any other proxy) the header is ignored and all callers share one `"unknown"` bucket. The limit becomes stricter, never weaker.
- No other header is read (`x-real-ip`, `x-vercel-forwarded-for`, `forwarded` are ignored).
- A missing or malformed value on Vercel also goes to the shared `"unknown"` bucket.
- In `next dev` all requests share one `"local"` bucket.
- The IP is hashed with SHA-256 and `IP_HASH_SALT` before any database call; the raw IP is never stored or logged.
- Required production configuration: deploy directly on Vercel with no CDN or proxy in front, and keep **Enable access to System Environment Variables** ticked in the Vercel project (Settings > Environment Variables). If it is off, `VERCEL` is not set, every caller falls into the shared bucket and the app allows only 5 generations per hour in total: safe but very restrictive.

## 7. Mock Development Mode

- **Enabled only when** `MOCK_GENERATION === "true"` **and** `NODE_ENV === "development"` (i.e. `next dev`). Vercel builds and `next start` always run with `NODE_ENV=production`, so mock mode is impossible in any deployment regardless of the flag. If the flag is set in production, it is ignored and a server-side warning is logged.
- Mock mode replaces **only** Tavily and OpenAI. Input validation, curated matching, rate limiting, server-side verification, persistence and shareable URLs run normally, so the complete journey is tested without API spend.
- Returns a realistic sample guide (`content/mock/sample-guide.json`) after a short artificial delay so staged loading is visible. It passes through the same verification code with mock sources.
- Mock guides carry `meta.mock = true` and display a visible "Sample data — mock mode" banner.
- Dev-only test inputs trigger failure paths without cost: an input of `mock-empty` returns insufficient evidence; `mock-fail` returns a research failure.
- Supabase is still required in mock mode (free tier), because persistence and rate limiting are part of the journey being tested.

## 8. Model Selection and Cost Assumptions

| Model | Input / 1M tokens | Output / 1M tokens | Notes |
|---|---|---|---|
| **GPT-5.4 mini (recommended default)** | $0.75 | $4.50 | Current mini model; structured outputs supported; reasoning effort defaults to `none` |
| GPT-5 mini | $0.25 | $2.00 | Cheaper, but marked deprecated in OpenAI docs — not recommended for a new build |

Pricing from OpenAI model documentation as of 2026-12-05. The model is selected only through `OPENAI_MODEL`.

**Estimated cost per generation (GPT-5.4 mini, Tavily Advanced):**

| Driver | Estimate |
|---|---|
| Tavily | 2 credits → ≈500 generations/month on the 1,000-credit free tier |
| OpenAI input | ~10–12k tokens ≈ $0.008–0.009 |
| OpenAI output | ~3–6k tokens ≈ $0.014–0.027 |
| **OpenAI total** | **≈ $0.02–0.04 per guide** |
| Worst case at global cap (50/day) | ≈ $1–2/day OpenAI; 100 Tavily credits/day (free credits exhausted in ~10 days) |

This is slightly above the Stage 2 estimate ($0.01–0.03), because the current mini model costs more per token than older mini models. Recommended: set a monthly spend limit in the OpenAI dashboard (owner action, no code).

## 9. Project Structure

```
/
├─ app/
│  ├─ layout.tsx, globals.css, not-found.tsx
│  ├─ page.tsx                      # Directory: search + generate entry
│  ├─ generate/page.tsx             # Generate flow: input, curated-match notice, staged progress, errors, retry
│  ├─ guides/[slug]/page.tsx        # Curated guide (static)
│  ├─ generated/[id]/page.tsx       # Generated guide (Supabase read)
│  └─ api/generate/route.ts         # The only API endpoint (maxDuration = 90)
├─ components/                      # GuideView, ReadinessSummary, ClaimItem, ConfidenceBadge, AppCard,
│                                   # DirectorySearch, GenerateForm, ProgressSteps, ErrorState,
│                                   # CopyLinkButton, Monogram, MockBanner
├─ content/
│  ├─ guides/                       # slack.json, google-drive.json, hubspot.json
│  └─ mock/sample-guide.json        # Mock-mode fixture
├─ lib/
│  ├─ guide-schema.ts               # Zod schemas (stored guide, LLM output, API input) + TS types
│  ├─ curated.ts                    # Load/validate curated guides; name/alias/domain matching
│  ├─ env.ts                        # Server env validation; OPENAI_MODEL read here only (server-only)
│  ├─ rate-limit.ts                 # Limit constants, IP extraction + hashing, RPC call
│  ├─ generation/
│  │  ├─ pipeline.ts                # Orchestrates steps 1–10
│  │  ├─ prompt.ts                  # System prompt, source formatting and trimming
│  │  ├─ official-domains.ts        # §5.2 rules
│  │  ├─ verify.ts                  # §5.3 rules
│  │  └─ mock.ts                    # Mock-mode guard and fixture loading
│  ├─ services/                     # server-only external integrations
│  │  ├─ tavily.ts                  # fetch-based search
│  │  ├─ openai.ts                  # SDK client (maxRetries 0) + structured call
│  │  └─ supabase.ts                # Server client (secret key)
│  └─ utils.ts                      # Input normalisation, URL/domain helpers
├─ tests/                           # Vitest unit tests
├─ supabase/schema.sql              # Tables, indexes, RLS, rate-limit function, grants
├─ docs/                            # prd.md, MVP_SCOPE.md, TECHNICAL_DESIGN.md, VALIDATION.md
├─ .env.example
└─ README.md
```

## 10. Testing Strategy

**Unit tests (Vitest, no network):**
- Curated JSON files validate against the guide schema and contain all 10 sections plus the testing statement.
- Input validation and normalisation; curated matching (name, alias, domain).
- Official-domain rules: curated domains, user website, name-only matching, platform subdomains (`*.github.io`, `*.readme.io`) rejected, LLM-reported domains ignored.
- Claim verification: fabricated IDs dropped; Verified without official support downgraded; empty sections filled with Unknown; counts correct.
- Pipeline with stubbed services: evidence gate skips OpenAI; exactly one Tavily and one OpenAI call; no retries on failure; timeouts and errors map to the correct codes; responses contain no secrets or raw upstream errors.
- Mock guard: inactive when `NODE_ENV=production` even with the flag set.
- IP extraction and hashing; missing-header fallback.

**Manual / integration checks:**
- Rate-limit function against Supabase: 6th attempt per IP and 51st global attempt rejected; parallel requests do not exceed limits.
- End-to-end journey in the browser (mock mode, then live keys).
- Client bundle searched for key prefixes; Vercel function logs confirm one Tavily and one OpenAI call per generation.

## 11. Technical Risks and Mitigations

| Risk | Mitigation |
|---|---|
| Function duration for 20–60s generation | Vercel Hobby Fluid limit 300s (verified); `maxDuration = 90`; confirm Fluid compute is enabled; per-call timeouts keep the total under budget |
| Hobby plan eligibility | Owner confirms non-commercial use |
| Supabase Free pauses after ~7 days of inactivity | Documented in README; open the app before demos; curated guides unaffected |
| Tavily credits exhausted (~500 advanced searches/month) | Surfaced as research failure; curated and saved guides unaffected; documented |
| Tavily/OpenAI failure or timeout | `AbortSignal.timeout`; `maxRetries: 0`; mapped error codes; user-triggered Retry counted as an attempt |
| Structured output truncated, refused or low quality | Strict schema; `max_output_tokens` sized for the schema; incomplete/refusal → `generation_failed`; Zod re-parse; server-side Unknown filling |
| Over-verification of non-official sources | LLM never decides officialness; ID-only citations mapped to real Tavily URLs; conservative base-domain rule |
| Under-verification (official docs on multi-part TLDs or third-party doc hosts) | Accepted: claims downgrade to Inferred (safe direction); website input improves matching; documented limitation |
| Single-search research gaps | Focused query; domain restriction when website given; Advanced depth with 3 chunks per source; gaps shown as Unknown |
| Tavily `include_domains` semantics unclear | Verify with one test call; use wildcard form if needed |
| Rate-limit races | Atomic advisory-locked function |
| Distributed abuse beyond per-IP limit | Global cap of 50/day; OpenAI spend limit |
| Shared IPs (offices) hit the per-IP limit sooner | Accepted for MVP; clear message |
| Secret exposure | No `NEXT_PUBLIC_` vars; `server-only` imports; generic error messages; RLS with no policies; RPC grants restricted; `.env.local` gitignored |
| Mock mode leaking into production | Requires `NODE_ENV=development`; production ignores the flag |
| Local Node 26 vs Vercel runtime | Use Vercel's default Node LTS; no version-specific features relied upon |

## 12. Implementation Decisions Log

| # | Decision | Status |
|---|---|---|
| 1 | Single Next.js App Router app, TypeScript, Tailwind | ✅ |
| 2 | One `POST /api/generate` route; server components read data directly | ✅ |
| 3 | Zod shared schemas; OpenAI SDK; Tavily via `fetch`; Vitest | ✅ |
| 4 | Supabase with two tables, RLS on, no policies, secret key server-side only | ✅ |
| 5 | Vercel Hobby (300s Fluid limit verified); route `maxDuration = 90` | ✅ (eligibility ⚠️ owner) |
| 6 | Officialness determined only from curated domains, user-supplied website, or exact name-to-domain matching on Tavily results; never from LLM output | ✅ |
| 7 | Atomic rate limiting via one advisory-locked PostgreSQL function (5/IP/rolling hour, 50/UTC day) | ✅ |
| 8 | `MOCK_GENERATION` active only under `next dev` | ✅ |
| 9 | Client IP from `x-forwarded-for` only when running on Vercel (`VERCEL=1`); shared `unknown` bucket elsewhere; salted hash | ✅ (revised after Phase 3 review) |
| 10 | `OPENAI_MODEL` configurable; recommended default GPT-5.4 mini | ✅ recommendation |
| 11 | LLM cites source IDs, not URLs | 🔶 |
| 12 | Base-domain rule without Public Suffix List (conservative) | 🔶 |
| 13 | Verified-but-unsupported claims downgrade to Inferred; Unknown reserved for unsupported/missing information | 🔶 |
| 14 | Only cited sources listed in the Sources section | 🔶 |
| 15 | Dev-only `mock-empty` / `mock-fail` inputs for testing failure paths | 🔶 |
| 16 | No reasoning parameter sent by default (portable across models) | 🔶 |
| 17 | Rejected requests (invalid, curated match, rate-limited) are not recorded as attempts | ✅ (Stage 2 interpretation) |
| 18 | Tavily results are kept only if the page mentions the app name (relevance filter); with none left, the evidence gate returns 422 with no OpenAI call. Added after a live test showed a fabricated app name still returned five generic OAuth pages | ✅ (Phase 5) |
| 19 | `include_domains` with the base domain also returns subdomains (live test with `hubspot.com`); no wildcard form needed | ✅ (Phase 4) |
| 20 | Standard security headers on all routes (no CSP) and a 2 KB request-body cap; `<` and `>` replaced in page text sent to the model | ✅ (Phase 5) |

## 13. Owner Actions Before Live Generation

1. Create Supabase project; run `supabase/schema.sql` in the SQL editor.
2. Create OpenAI API key; set a monthly spend limit.
3. Create Tavily API key (free tier).
4. Create GitHub repository and Vercel project; confirm Fluid compute is enabled and Hobby eligibility.
5. Add environment variables in Vercel and `.env.local`.

Until then, development proceeds in mock mode (Supabase still required for persistence).

## 14. Estimated Implementation Complexity

Overall **Low–Medium, ≈7–8 hours**.

| Area | Complexity | Estimate |
|---|---|---|
| Scaffold, git, env, `schema.sql` | Low | 0.5h |
| Guide schemas (strict-mode compatible) | Low–Med | 0.5h |
| Curated guide content (3 guides, official docs) | Med | 1.5h |
| Directory, search, guide page UI | Low–Med | 1.5h |
| Generation pipeline, official-domain rules, verification, mock mode | Med–High | 2h |
| Persistence, rate-limit RPC, generated page | Low | 0.75h |
| States, retry, responsive polish | Low–Med | 0.75h |
| Tests, `VALIDATION.md`, README, deployment | Low–Med | 1h |

## 15. References (verified 2026-12-05)

- Vercel Fluid compute (Hobby duration limits): https://vercel.com/docs/fluid-compute
- Vercel function duration configuration: https://vercel.com/docs/functions/configuring-functions/duration
- Vercel limits: https://vercel.com/docs/limits
- Vercel Terms of Service (Hobby use): https://vercel.com/legal/terms
- Vercel request headers (`x-forwarded-for`): https://vercel.com/docs/headers/request-headers
- OpenAI GPT-5.4 mini: https://developers.openai.com/api/docs/models/gpt-5.4-mini
- OpenAI GPT-5 mini: https://developers.openai.com/api/docs/models/gpt-5-mini
- Tavily Search API: https://docs.tavily.com/documentation/api-reference/endpoint/search
- Tavily basic vs advanced search: https://help.tavily.com/articles/6938147944-basic-vs-advanced-search-what-s-the-difference
