# Implementation Plan — OAuth Integration Readiness Guide MVP

**Status:** Proposed (Stage 4 planning) — awaiting approval before implementation
**Date:** 2026-12-05
**Source of truth:** `CLAUDE.md`, `docs/prd.md`, `docs/MVP_SCOPE.md`, `docs/TECHNICAL_DESIGN.md`

---

## 1. Principles

- One complete, working end-to-end journey before polish.
- Small tasks, each verified before the next begins.
- Mock mode validates the full experience **before** any paid API is connected.
- No paid API call is possible until rate limiting and verification are in place.
- No features, dependencies or abstractions beyond the approved scope and design.
- After each phase: checkpoint review with the owner; commit only with owner approval (per `CLAUDE.md`).

## 2. Changes from the Suggested Sequence

| Change | Reason |
|---|---|
| Source verification moved before the paid APIs (Phase 3) | Pure logic, fully testable with fixtures; mock output runs through the same code |
| Rate limiting moved before the paid APIs (Phase 3) | No Tavily/OpenAI call can ever run without the limits; mock mode tests them for free |
| Loading, error and retry states built with the mock flow (Phase 3) | `mock-empty` / `mock-fail` exercise them at zero cost; Phase 5 only polishes |
| Curated content split: Slack pilot (T3), then Google Drive and HubSpot (T4) | One real guide unblocks UI work; research-heavy content runs in parallel with UI |
| Optional early deploy after Checkpoint A (T9) | Surfaces build/hosting issues (Fluid compute, Node runtime) before the riskiest work |

## 3. Phase Overview

| Phase | Tasks | Checkpoint |
|---|---|---|
| 0. Setup | T1 | App and tests run locally |
| 1. Foundations | T2–T4 | All curated JSON validates against the schema |
| 2. Curated journey | T5–T9 | **A** — Journey A works locally (and on Vercel if T9 done) |
| 3. Generation core (no paid APIs) | T10–T15 | **B** — Full journey in mock mode; $0 API spend |
| 4. Live research | T16–T18 | **C** — Budgeted live generations succeed |
| 5. Hardening & delivery | T19–T24 | **D** — Definition of Done met on deployed app |

---

## Phase 0 — Setup

### T1. Scaffold the application
- **Task:** Create the Next.js App Router project with TypeScript, Tailwind and ESLint (npm). Initialise git. Add `.gitignore` (including `.env*.local`), `.env.example` (names only), Vitest config and an `npm test` script. Install runtime deps: `zod`, `openai`, `@supabase/supabase-js`, `server-only`; dev: `vitest`.
- **Purpose:** A runnable baseline with the approved toolchain only.
- **Files:** `package.json`, `package-lock.json`, `tsconfig.json`, `next.config.*`, `postcss.config.*`, `eslint.config.*`, `vitest.config.ts`, `app/layout.tsx`, `app/page.tsx` (placeholder), `app/globals.css`, `.gitignore`, `.env.example`.
- **Dependencies:** None.
- **Acceptance criteria:** `npm run dev` serves a placeholder page; `npm run build`, `npm run lint` and `npm test` (one trivial test) pass; no dependencies beyond the approved list.
- **Verification:** Run all four commands; open the page in the browser; inspect `package.json`; confirm the `openai` SDK's Zod helper supports the installed Zod major version; confirm Next.js builds on local Node 26 (fall back to Node LTS if not).

---

## Phase 1 — Foundations

### T2. Guide schemas and types
- **Task:** Define Zod schemas: `Claim`, stored `Guide` (per `TECHNICAL_DESIGN.md` §5.1), the `LlmGuideOutput` subset (strict-mode compatible: all fields required, nullable instead of optional, enums), and the API request body. Export inferred TS types. Define the fixed testing statement constant.
- **Purpose:** Single source of truth for UI, curated data, LLM output and API input.
- **Files:** `lib/guide-schema.ts`, `tests/guide-schema.test.ts`.
- **Dependencies:** T1.
- **Acceptance criteria:** Valid fixture parses; fixtures missing a section, with an invalid confidence value, or with a wrong testing statement fail; `LlmGuideOutput` converts to a JSON schema accepted by OpenAI strict mode (no optional fields, `additionalProperties: false`).
- **Verification:** Unit tests; inspect the generated JSON schema output.

### T3. Curated loader + Slack pilot guide
- **Task:** Write `slack.json` from official Slack documentation (all 10 sections, claim-level labels, source URLs, `officialDomains`, `lastReviewedAt`, aliases). Implement the curated loader (load, validate, list, get by slug) and curated matching (name, alias, slug, official domain).
- **Purpose:** One real guide to drive UI development; matching is needed by the generate flow.
- **Files:** `content/guides/slack.json`, `lib/curated.ts`, `tests/curated.test.ts`.
- **Dependencies:** T2.
- **Acceptance criteria:** Slack guide validates; every Verified claim cites an official `slack.com`/`api.slack.com` source; matching returns `slack` for "Slack", "slack", "slack.com", "https://api.slack.com"; non-matches return null.
- **Verification:** Unit tests; manual spot-check of Slack claims against cited docs.

### T4. Google Drive and HubSpot curated guides
- **Task:** Write the remaining two guides from official documentation (Google: OAuth consent screen, scopes, test users, verification; HubSpot: developer app, scopes, authorisation).
- **Purpose:** Complete the 3-app curated library.
- **Files:** `content/guides/google-drive.json`, `content/guides/hubspot.json`.
- **Dependencies:** T3. (Can proceed in parallel with T5–T6.)
- **Acceptance criteria:** Both validate; all 10 sections populated; time estimates labelled documented vs inferred; approval requirements reflect official documentation (not assumed).
- **Verification:** Schema test covers all three files; manual source spot-check.

---

## Phase 2 — Curated Journey

### T5. UI primitives
- **Task:** Build small presentational components: `Badge` (difficulty / approval / guide kind), `ConfidenceBadge`, `Monogram`, `ClaimItem` (text + confidence + source links), `CopyLinkButton` (clipboard + "Copied" feedback + fallback), `MockBanner`. Base layout (header, container, responsive spacing) in `app/layout.tsx`.
- **Purpose:** Consistent, accessible building blocks for all guide views.
- **Files:** `components/*.tsx` (listed above), `app/layout.tsx`, `app/globals.css`.
- **Dependencies:** T2.
- **Acceptance criteria:** Confidence labels distinguishable by text, not colour alone; source links visually distinct from instructions and open in a new tab with `rel="noopener noreferrer"`; copy button shows confirmation.
- **Verification:** Render on a temporary page or the guide page (T6); keyboard focus check; mobile width check.

### T6. Guide view
- **Task:** `GuideView` rendering all 10 sections in the standard order, with `ReadinessSummary` at the top (difficulty, approval, active vs waiting time with basis labels, next action), numbered setup steps, scopes, blockers, Agent Assessment (counts, uncertainties, testing statement), Sources (official vs non-official), date line (last reviewed / generated).
- **Purpose:** One component for curated and generated guides.
- **Files:** `components/GuideView.tsx`, `components/ReadinessSummary.tsx`.
- **Dependencies:** T3, T5.
- **Acceptance criteria:** Readiness summary visible in the first viewport on desktop and mobile; all 10 sections present even when a section contains only Unknown claims.
- **Verification:** Render Slack guide; render a fixture with Unknown-only sections; check at 375px and desktop widths.

### T7. Directory page with search
- **Task:** Homepage listing curated apps (`AppCard`: monogram, name, description, "Curated" badge), client-side name search, and a no-match state linking to `/generate?q=<term>`; a persistent "Generate a guide" entry point.
- **Purpose:** Entry point for both journeys; no dead ends.
- **Files:** `app/page.tsx`, `components/AppCard.tsx`, `components/DirectorySearch.tsx`.
- **Dependencies:** T3, T5.
- **Acceptance criteria:** 3 apps shown; "slack" filters to Slack; "notion" shows the pre-filled generate option; empty search shows all apps.
- **Verification:** Browser walkthrough; mobile layout.

### T8. Curated guide page and 404
- **Task:** `/guides/[slug]` pre-rendered for the 3 slugs; `not-found.tsx` with a link back to the directory.
- **Purpose:** Stable public URLs for curated guides.
- **Files:** `app/guides/[slug]/page.tsx`, `app/not-found.tsx`.
- **Dependencies:** T4, T6, T7.
- **Acceptance criteria:** Each card opens its guide; unknown slug shows the 404 page; copy-link copies the guide URL; build output shows the 3 pages as static.
- **Verification:** Browser walkthrough; `npm run build` output.

### T9. Early deploy (optional, owner-dependent)
- **Task:** Push to GitHub; import into Vercel; confirm Fluid compute is enabled; deploy curated-only build (no env vars needed yet).
- **Purpose:** Catch hosting/build issues early.
- **Files:** None (repository and Vercel settings).
- **Dependencies:** T8; owner-created GitHub repo and Vercel project.
- **Acceptance criteria:** Deployed directory and curated guides work; Fluid compute confirmed.
- **Verification:** Open the deployed URL on desktop and mobile.

### ✅ Checkpoint A — Curated journey
Journey A (directory → search → curated guide → copy link) works locally (and on Vercel if T9 done). All tests pass. **Owner review; commit with approval.**

---

## Phase 3 — Generation Core (no paid APIs)

### T10. Supabase schema and server client
- **Task:** Write `supabase/schema.sql` (tables, indexes, RLS enabled with no policies, `try_record_generation_attempt` with advisory lock, `EXECUTE` revoked from `public`/`anon`/`authenticated` and granted to `service_role`). Implement `lib/env.ts` (Zod-validated server env; `OPENAI_MODEL` read only here; Tavily/OpenAI keys optional in mock mode) and `lib/services/supabase.ts` (server-only client using the secret key).
- **Purpose:** Persistence and atomic rate limiting.
- **Files:** `supabase/schema.sql`, `lib/env.ts`, `lib/services/supabase.ts`, `.env.example`.
- **Dependencies:** T1; **owner:** Supabase project created and `schema.sql` run in the SQL editor; `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `IP_HASH_SALT` in `.env.local`.
- **Acceptance criteria:** Server can insert/read a test guide row; the anon/publishable key cannot read either table or call the function; function returns `ok` / `ip_rate_limited` / `daily_cap_reached` correctly.
- **Verification:** In the SQL editor, call the function with small limits (e.g. `p_ip_limit = 2`, `p_global_limit = 3`) to verify each branch and the UTC-day boundary logic; one REST request with the anon key returns no data / permission denied; clean up test rows.

### T11. Input validation and curated matching in the request path
- **Task:** Input normalisation (trim, length 2–100, name vs URL detection, hostname extraction, rejection of obviously invalid input) and request-body validation.
- **Purpose:** Reject bad input before any cost; route curated matches.
- **Files:** `lib/utils.ts`, `tests/utils.test.ts`.
- **Dependencies:** T2, T3.
- **Acceptance criteria:** Empty, too-long, whitespace-only and malformed URLs rejected with specific messages; "notion.so" and "https://www.notion.so/x" normalise to base domain `notion.so` and name "notion".
- **Verification:** Unit tests.

### T12. Official-domain rules and claim verification
- **Task:** Implement `TECHNICAL_DESIGN.md` §5.2 (canonical domains from curated JSON, user website, or exact name-to-domain match on retrieved sources; base domain = last two labels; LLM-reported domains ignored) and §5.3 (ID-only citations mapped to retrieved sources; invalid IDs dropped; Verified kept only with an official source; otherwise Inferred; time basis adjusted; empty sections filled with Unknown; counts and cited-sources list computed; testing statement set).
- **Purpose:** Evidence quality independent of the LLM.
- **Files:** `lib/generation/official-domains.ts`, `lib/generation/verify.ts`, `tests/official-domains.test.ts`, `tests/verify.test.ts`.
- **Dependencies:** T2, T11.
- **Acceptance criteria:** Tests cover: `developers.hubspot.com` official for "HubSpot"; `hubspot.github.io`, `acme.readme.io`, `medium.com` not official; fabricated source ID dropped; Verified with only non-official source → Inferred; no official domains → no Verified claims; empty section → Unknown claim; counts correct.
- **Verification:** Unit tests only (pure functions).

### T13. Rate limiting
- **Task:** Limit constants (5/hour per IP, 50/UTC day global); client IP from `x-forwarded-for` only when running on Vercel (`VERCEL=1`); `"local"` in development; shared `"unknown"` bucket anywhere else or if the header is missing (see TECHNICAL_DESIGN §6.4); salted SHA-256 hash; RPC call mapping results to 429 error codes.
- **Purpose:** Cost and abuse control before any external call.
- **Files:** `lib/rate-limit.ts`, `tests/rate-limit.test.ts`.
- **Dependencies:** T10.
- **Acceptance criteria:** IP extraction and hashing tested; raw IP never logged or stored; RPC results map to `ip_rate_limited` / `daily_cap_reached`.
- **Verification:** Unit tests for extraction/hashing/mapping; integration check in T15.

### T14. Pipeline, API route and mock mode
- **Task:** `pipeline.ts` orchestrating validate → curated match (unless `force`) → rate limit → (mock | research + generate) → verify → persist. In this task the research/generate step is **mock only**: guard (`MOCK_GENERATION === "true"` and `NODE_ENV === "development"`; warning logged if set in production), sample guide fixture with mock sources, artificial delay, `mock-empty` → insufficient evidence, `mock-fail` → research failure. `POST /api/generate` route (`maxDuration = 90`) returning the response shapes in `TECHNICAL_DESIGN.md` §3.1 with fixed user-facing error messages. Live path returns a clear "not configured" error until Phase 4.
- **Purpose:** Complete server flow without spend.
- **Files:** `lib/generation/pipeline.ts`, `lib/generation/mock.ts`, `content/mock/sample-guide.json`, `app/api/generate/route.ts`, `tests/pipeline.test.ts`, `tests/mock.test.ts`.
- **Dependencies:** T10–T13.
- **Acceptance criteria:** With mock enabled: valid input returns `{type:"generated", id}` and a row exists; curated name returns `{type:"curated", slug}` without recording an attempt; `force: true` generates; `mock-empty` → 422 with nothing saved; `mock-fail` → 502; invalid input → 400 with no attempt recorded; mock guard is off when `NODE_ENV=production`. Responses contain no secrets or stack traces.
- **Verification:** Unit tests with stubbed services; `curl` requests against `npm run dev`; inspect Supabase rows.

### T15. Generate page and generated guide page
- **Task:** `/generate` page (pre-filled from `?q=`; curated-match notice with "View curated guide" and "Generate a fresh guide"; button disabled in flight; `ProgressSteps` with staged messages; `ErrorState` per error code with Retry for retryable errors). `/generated/[id]` page (select by id, Zod-validate, render `GuideView` with "AI-generated" badge, generation date, mock banner; invalid/unknown id → 404).
- **Purpose:** Completes the primary journey.
- **Files:** `app/generate/page.tsx`, `components/GenerateForm.tsx`, `components/ProgressSteps.tsx`, `components/ErrorState.tsx`, `app/generated/[id]/page.tsx`.
- **Dependencies:** T6, T14.
- **Acceptance criteria:** Directory → no-match → generate → staged progress → generated guide → copy link → opens in a private window; curated name shows the curated notice first; `mock-empty` and `mock-fail` show clear messages and Retry; 6th attempt within an hour shows the rate-limit message.
- **Verification:** Browser walkthrough in mock mode (desktop + mobile); rate limit exercised by repeated mock generations; Supabase rows inspected.

### ✅ Checkpoint B — Full journey in mock mode
Both journeys work end-to-end locally with persistence, sharing, rate limiting, verification and all error states — with **zero** Tavily/OpenAI calls. All tests pass. **Owner review; commit with approval.** Owner provides OpenAI and Tavily keys before Phase 4.

---

## Phase 4 — Live Research (paid APIs)

Live-testing budget: **≤15 live generations in total** (≈30 Tavily credits, ≈$0.50 OpenAI). Each live call is logged with its purpose.

### T16. Tavily integration
- **Task:** `fetch`-based search (`search_depth: "advanced"`, `max_results: 5`, `chunks_per_source: 3`, no raw content, no answer, 20s `AbortSignal.timeout`, `include_domains` when a website is given); map results to `S1`–`S5` sources with per-source excerpt trimming; error/timeout mapping.
- **Purpose:** One focused research call per generation.
- **Files:** `lib/services/tavily.ts`, `tests/tavily.test.ts` (stubbed `fetch`).
- **Dependencies:** Checkpoint B; owner `TAVILY_API_KEY`.
- **Acceptance criteria:** Request body matches the design; failures and timeouts map to `research_failed` / `timeout`; excerpts capped.
- **Verification:** Unit tests; **one** live call with `include_domains: ["hubspot.com"]` to confirm whether `developers.hubspot.com` results are returned (record outcome; switch to wildcard form if not).

### T17. OpenAI structured generation
- **Task:** Prompt (`TECHNICAL_DESIGN.md` §3.4 rules), source formatting, SDK client with `maxRetries: 0` and 60s timeout, Responses API with Zod structured output from `LlmGuideOutput`, `max_output_tokens` ≈ 6,000, handling of incomplete/refusal responses.
- **Purpose:** One structured generation call per guide.
- **Files:** `lib/generation/prompt.ts`, `lib/services/openai.ts`, `tests/openai.test.ts` (stubbed client).
- **Dependencies:** T2, T16; owner `OPENAI_API_KEY`; `OPENAI_MODEL` set (default GPT-5.4 mini).
- **Acceptance criteria:** Model read only via `lib/env.ts`; no automatic retries; incomplete/refusal → `generation_failed`; output parsed with Zod.
- **Verification:** Unit tests; token usage from a live call (T18) recorded against the cost estimate.

### T18. Live pipeline wiring
- **Task:** Replace the "not configured" live path with Tavily → evidence gate → OpenAI → verification → persist; log per-request token usage and call counts server-side (no secrets, no raw IP).
- **Purpose:** Real guide generation.
- **Files:** `lib/generation/pipeline.ts`, `tests/pipeline.test.ts`.
- **Dependencies:** T16, T17.
- **Acceptance criteria:** Exactly one Tavily and one OpenAI call per generation; zero Tavily results → 422 with no OpenAI call and nothing saved; guide passes verification and renders.
- **Verification:** Pipeline tests with stubs (call counts, evidence gate); live runs: (1) Notion with website, (2) Notion name-only, (3) an app unlikely to support OAuth, (4) a curated app with `force`. Inspect labels, sources and token usage for each.

### ✅ Checkpoint C — Live generation
Live guides are structurally complete, Verified claims cite only retrieved official sources, unknowns are explicit, and cost per guide is within the estimate. **Owner review of sample guides; commit with approval.**

---

## Phase 5 — Hardening & Delivery

### T19. Security pass
- **Task:** Confirm no `NEXT_PUBLIC_` variables; `server-only` on services and env; generic error messages; no raw IPs in logs; RLS and RPC grants.
- **Purpose:** PRD §7E — no secrets exposed.
- **Files:** Fixes only, where found.
- **Dependencies:** T18.
- **Acceptance criteria:** Production build client chunks contain no key values or key prefixes (`sk-`, `tvly-`, `sb_secret_`); API error bodies contain only fixed messages; anon key cannot access tables or the function.
- **Verification:** Search `.next/static` after `npm run build`; trigger each error code and inspect bodies; anon-key REST request.

### T20. UX polish and edge cases
- **Task:** Responsive review of all pages, keyboard focus, long names/URLs, very long guides, slow-network behaviour, double-submit prevention, back-button behaviour after generation, empty/loading/error/success states review.
- **Purpose:** PRD §5E quality bar.
- **Files:** Existing components/pages only.
- **Dependencies:** T15, T18.
- **Acceptance criteria:** No dead ends; no layout overflow at 375px; all states present.
- **Verification:** Browser walkthrough at mobile and desktop widths.

### T21. Production deployment
- **Task:** Configure Vercel env vars (no `MOCK_GENERATION`); confirm Fluid compute and `maxDuration = 90`; deploy; reset dev/test rows if a single Supabase project is shared (see §5, decision 2).
- **Purpose:** Deployed, working MVP.
- **Files:** None (Vercel/Supabase settings).
- **Dependencies:** T19, T20; owner Vercel/GitHub access.
- **Acceptance criteria:** Deployed app runs live generation; function logs show one Tavily and one OpenAI call per generation and duration under 90s.
- **Verification:** One live generation on the deployed app; Vercel function logs.

### T22. Validation report
- **Task:** Validate at least one curated guide (proposed: Google Drive — the most approval-heavy) line by line against official documentation; record verified, corrected and not-verified items; apply corrections to the JSON.
- **Purpose:** PRD Definition of Done.
- **Files:** `docs/VALIDATION.md`, corrected `content/guides/*.json`.
- **Dependencies:** T4 (can run any time after; scheduled here to reflect final content).
- **Acceptance criteria:** Every claim in the validated guide has a recorded outcome with source URL.
- **Verification:** Owner review of `docs/VALIDATION.md`.

### T23. README
- **Task:** Setup (Node, npm, Supabase SQL, env vars, mock mode), architecture summary, decisions, cost controls, trade-offs, known limitations (single search, base-domain rule, Supabase pausing, Tavily credits, Hobby eligibility), deployment steps.
- **Files:** `README.md`.
- **Dependencies:** T21.
- **Acceptance criteria:** A new developer can run the app in mock mode from the README alone.
- **Verification:** Follow the README steps from a clean clone.

### T24. Definition of Done walkthrough
- **Task:** Execute every item in `MVP_SCOPE.md` §14 on the deployed app (rate-limit checks via the SQL function with small limits or a controlled sequence, to avoid wasting live credits).
- **Files:** None (results summarised to the owner).
- **Dependencies:** T21–T23.
- **Acceptance criteria:** All 15 DoD items pass or are explicitly reported as outstanding.
- **Verification:** Checklist with evidence (URLs, screenshots, log excerpts).

### ✅ Checkpoint D — MVP complete
Deployed app, repository, README and validation report delivered. **Owner sign-off.**

---

## 4. Dependency Graph (summary)

```
T1 → T2 → T3 → T4 ─────────────┐
          │                    │
          ├→ T5 → T6 → T7 → T8 ┴→ (T9) ── Checkpoint A
          │
T1 → T10 → T13 ┐
T2,T3 → T11 → T12 ┼→ T14 → T15 ── Checkpoint B
                  │
Checkpoint B → T16 → T17 → T18 ── Checkpoint C
T18 → T19, T20 → T21 → T23 → T24 ── Checkpoint D
T4 → T22 (any time; finalised before T24)
```

## 5. Blockers and Decisions

| # | Item | Blocks | Proposed resolution |
|---|---|---|---|
| 1 | Supabase project + `schema.sql` run + `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `IP_HASH_SALT` | T10 onward | Owner action before Phase 3 |
| 2 | One vs two Supabase projects — sharing one project means mock/dev attempts count toward the production daily cap and mock guides sit beside real ones | T10, T21 | **Recommend two free projects (dev + prod)**; alternative: clear tables before T21 |
| 3 | OpenAI key + spend limit; Tavily key | T16–T18 | Owner action before Phase 4 |
| 4 | GitHub repo + Vercel project; Fluid compute confirmed; Hobby eligibility | T9, T21 | Owner action; T9 optional |
| 5 | Commit cadence | All | Propose one commit per checkpoint, with owner approval |
| 6 | Live-testing budget | Phase 4 | ≤15 live generations (≈30 credits, ≈$0.50) |
| 7 | Design details marked 🔶 in `TECHNICAL_DESIGN.md` §12 | T12, T14, T17 | Treated as approved by proceeding to Stage 4 unless the owner objects |
| 8 | Curated content accuracy | T3, T4, T22 | Authored from official docs; owner may review; Google Drive formally validated in T22 |
| 9 | Tavily `include_domains` subdomain behaviour | T16 | Resolved by one live test call |
| 10 | `openai` SDK Zod-helper compatibility with installed Zod; Next.js on Node 26 | T1 | Checked during T1 |
