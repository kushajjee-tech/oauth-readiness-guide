# MVP Scope — OAuth Integration Readiness Guide

**Status:** Approved (Stage 2)
**Approved on:** 2026-12-05
**Source documents:** `docs/prd.md`, `CLAUDE.md`
**Next stage:** Stage 3 — Implementation Plan (not started; requires approval)

---

## 1. MVP Objective

Demonstrate that a developer can understand, in minutes, **what it takes to make an OAuth integration production-ready** — effort, time, approval risk, and the immediate next action — for any application, with every claim labelled **Verified / Inferred / Unknown**, at a cost of roughly one Tavily search and one OpenAI call per generated guide.

Final product principle (PRD): a developer leaves with a clear next action, not a collection of documentation links.

## 2. Target User & Primary Journey

**User:** AI-agent developer / integration engineer who needs to know what an OAuth integration requires before investing engineering time.

**Primary journey (must work end-to-end):**
1. Land on the directory.
2. Search for an app that is not curated → see a pre-filled "Generate guide" option.
3. Submit an app name or website → see staged progress messages.
4. Land on a generated guide with all 10 sections, claim-level labels, sources and generation date.
5. Copy the link → open it in another browser and see the same guide.

**Secondary journey:** Directory → curated guide → copy link. Uses the same guide page; no database or external API calls.

## 3. Technology Decisions

| Area | Decision |
|---|---|
| Database | Supabase Free (PostgreSQL) |
| LLM | OpenAI API — current cost-efficient mini model with structured-output support, configured via environment variable (e.g. `OPENAI_MODEL`) |
| Web research | Tavily API, free tier (1,000 credits/month), **Advanced** search depth |
| Hosting | To be recommended in Stage 3 (free or low-cost; must support ~60s server functions) |
| Curated guides | Static JSON files in the project |
| Additional storage/services | None |

## 4. In-Scope Functionality

### P0 — Must Have

| # | Feature | Notes |
|---|---|---|
| P0-1 | Directory of 3 curated apps (Slack, Google Drive, HubSpot) with name, **monogram icon**, short description | Static data; no DB |
| P0-2 | Client-side search by name; no-match state shows a pre-filled generate option | No dead ends; no server call |
| P0-3 | Generate input accepting app name or website; client- and server-side validation | Invalid input rejected before any external call |
| P0-4 | "Curated" vs "AI-generated" badges | Distinguishes guide origin |
| P0-5 | Single reusable guide page with the 10 standard sections (see §5) | Used for curated and generated guides |
| P0-6 | Readiness summary at top: difficulty badge, approval badge, active vs waiting time, next action | Visible without excessive scrolling |
| P0-7 | Claim-level **Verified / Inferred / Unknown** labels on all guides (curated and generated); time estimates labelled documented vs inferred | Applies to curated guides too |
| P0-8 | 3 curated guides authored from official documentation as static JSON, each with a "last reviewed" date; at least one validated line-by-line, recorded in `docs/VALIDATION.md` | |
| P0-9 | Research workflow: 1 Tavily Advanced search (≤5 sources, relevant excerpts only) → 1 OpenAI structured-output call | See §6 |
| P0-10 | Server-side evidence checks (no API cost): a claim is **Verified only if it cites an official source actually retrieved by Tavily**; otherwise it is downgraded to Inferred; fabricated sources are removed | |
| P0-11 | Insufficient evidence: if no usable sources are found, **skip the OpenAI call and do not save a guide**; show a clear limitation message. Partial evidence → guide with explicit Unknown items. Non-OAuth app → clear "OAuth support could not be established" explanation | |
| P0-12 | Staged loading messages (client-side sequence; no live agent streaming); clear errors for invalid input, research failure, timeout, rate limit and daily cap; user-triggered Retry only | No automatic retries |
| P0-13 | Persist generated guides with a random unique ID; each generation creates a new URL | |
| P0-14 | Public guide URLs (curated guides have stable paths); no authentication | |
| P0-15 | Copy-link action with success confirmation | |
| P0-16 | Generation date shown on generated guides; "last reviewed" date on curated guides | |
| P0-17 | Rate limiting, enforced server-side: **5 generation attempts per IP per hour** and **50 generation attempts globally per day**; Generate button disabled while a request is in flight | See §7 |
| P0-18 | Curated-app match: if a curated app is entered for generation, show the existing curated guide first, with an explicit "Generate a fresh guide" action | No API call unless the user explicitly chooses to generate |
| P0-19 | Agent Assessment explicitly states: **"Documentation only — not tested in provider portal."** | All guides |
| P0-20 | All external API calls server-side; API keys only in server environment variables | |
| P0-21 | Loading, empty, error and success states; responsive layout (desktop and mobile); no secrets in the frontend | |
| P0-22 | Deliverables: README (setup, environment variables, architecture decisions, cost controls, trade-offs, known limitations), `docs/VALIDATION.md`, deployed app, source repository | |

### P1 — Only if time remains after P0 works end-to-end

| # | Feature | Rationale |
|---|---|---|
| P1-1 | Short "Agent limitations" note in Agent Assessment (public docs only, single search, no portal access) | Near-zero cost; reinforces "what can the agent do for me?" |
| P1-2 | Verify that a quoted evidence excerpt appears in the retrieved source text before keeping a claim Verified | Stronger evidence check at zero API cost |

## 5. Standard Guide Structure (all guides)

| Section | Content |
|---|---|
| Readiness Overview | Difficulty: Easy / Medium / Hard |
| Time Estimate | Active setup time and external approval/waiting time, separately; documented vs inferred |
| Prerequisites | Accounts, developer access, business verification, etc. |
| Setup Steps | Numbered, actionable instructions |
| Permissions & Scopes | Required OAuth scopes and considerations |
| Approval Requirements | Whether provider review is needed and what triggers it |
| Potential Blockers | Common rejection reasons, restrictions, dependencies |
| Next Action | The immediate action the developer should take |
| Agent Assessment | What was researched, verified, inferred and remains unknown; "Documentation only — not tested in provider portal." |
| Sources | Links to official documentation supporting the guidance |

Every section is always present. Where evidence is missing, the section contains explicit Unknown entries rather than invented content.

## 6. Generation Workflow (cost-optimised)

1. **Validate input** server-side. Reject invalid input with no external calls and no attempt recorded.
2. **Curated-app check.** If the input matches a curated app and the user has not explicitly chosen "Generate a fresh guide", return the curated guide. No attempt recorded.
3. **Enforce limits.** Check the per-IP hourly limit and the global daily cap. If either is exceeded, return a clear message. No external calls.
4. **Record the attempt** (counts toward both limits, including failed attempts and user-triggered retries).
5. **One Tavily search** — Advanced depth, `max_results = 5`, relevant content excerpts only (no raw full pages), per-source content cap. If the user supplied a website, restrict results to that domain. Each source is classified as official or non-official.
6. **Evidence gate.** If no usable sources are returned → limitation message, **no OpenAI call, no guide saved**.
7. **One OpenAI call** — configurable mini model, structured output matching the guide schema, instructions to use only the supplied sources and label every claim. Proposed limits: ~10–12k input tokens (enforced by trimming excerpts), ~4–6k output tokens, low reasoning effort where applicable.
8. **Server-side validation** — schema check; Verified downgraded to Inferred unless backed by a retrieved official source; fabricated sources removed; empty sections filled with explicit Unknown entries.
9. **Persist** the guide and return its unique URL.

**Failure handling:** timeouts on both external calls; any failure returns a clear error with a user-triggered Retry. No automatic retries of Tavily or OpenAI.

## 7. Database (Supabase Free)

Two tables only:

| Table | Fields | Purpose |
|---|---|---|
| `guides` | id (random), app input, guide JSON (sections, claims, sources), created_at | Shareable generated guides |
| `generation_attempts` | hashed IP, created_at | Per-IP hourly limit and global daily cap |

- Per generation: 2 count queries (per-IP last hour, global day) + 1 attempt insert + 1 guide insert on success.
- Per generated-guide view: 1 read by ID.
- Curated guides: zero DB queries.
- IP addresses are stored hashed, never in plain text.
- No cron jobs; stale attempt rows are simply excluded by time-window filters.

## 8. Cost & Abuse Controls

- 1 Tavily search and 1 OpenAI call per generation; no multi-agent workflows; no automatic retries.
- 5 attempts per IP per hour; 50 attempts globally per day; both server-side.
- Every attempt counts, including failures and retries.
- Evidence gate avoids paying for OpenAI when research returns nothing.
- Input and output token caps; per-source excerpt cap.
- Generate button disabled during in-flight requests.
- All keys server-side; never exposed to the frontend.
- Recommended (no code): set a monthly spend limit on the OpenAI project dashboard.

## 9. Estimated External API Cost per Generation

Figures are estimates based on pricing known as of mid-2026 and **must be confirmed against current OpenAI and Tavily pricing in Stage 3**.

| Driver | Per generation | Notes |
|---|---|---|
| Tavily Advanced search | **2 credits** | Free tier 1,000 credits/month ≈ **500 generations/month** |
| OpenAI input | ~10–12k tokens | Driven mainly by excerpt volume |
| OpenAI output | ~3–6k tokens | Claim-level JSON; includes reasoning tokens if applicable |
| OpenAI total | **≈ $0.01–0.03** | Mini-model pricing |
| Supabase | $0 | Free tier |
| Hosting | $0 expected | Confirmed in Stage 3 |

**Worst case at the global cap (50 attempts/day):**
- Tavily: up to 100 credits/day → the free 1,000 credits would be exhausted in ~10 days of sustained maximum usage.
- OpenAI: up to ~$0.50–1.50/day (~$15–45/month).

When Tavily credits are exhausted, generation fails gracefully as a research failure; curated guides and existing generated guides remain available.

## 10. Feature Simplifications

- Curated guides as static JSON; no DB reads.
- Monogram icons for curated apps; letter placeholder for generated apps; no logo fetching.
- Client-side search over 3 apps.
- Staged progress via a fixed client-side message sequence.
- Rate-limit state in Supabase (no Redis; in-memory is unreliable on serverless).
- Generated guide stored as a single JSON document; no normalised claim/source tables.
- One shared schema for curated JSON, LLM output and UI.
- One generic error component with per-type messages and Retry.
- Existing UI/styling library rather than a custom design system.

## 11. Out of Scope

All items in PRD §6, plus:

- More than one Tavily search per generation; Tavily Extract/crawl; full-page retrieval.
- More than one OpenAI call per generation; prompt chains, self-critique loops, multi-agent workflows.
- Automatic retries of external calls.
- Live agent streaming; background jobs or queues.
- Caching or de-duplication of generations.
- Listing generated guides in the directory or search.
- Copying guide content (copy-link only).
- Logo fetching for generated apps.
- Additional storage, cache or monitoring services (Redis/Upstash, Sentry, analytics).
- Paid tiers of any service.
- Provider portal interaction, app registration, or approval submission.

## 12. Technical Trade-offs

| Simplification | Trade-off | Mitigation |
|---|---|---|
| Single Tavily search | May miss approval/verification pages, especially for name-only input | Focused query; missing items shown as Unknown; documented in README |
| ≤5 sources, excerpts only | Details may fall outside excerpts | Advanced depth for better excerpts; gaps become Unknown |
| No domain filter for name-only input | Third-party content may outrank official docs | Only official sources can support Verified |
| Single OpenAI call, no self-review | Some mislabelled claims possible | Server-side Verified checks; P1-2 excerpt matching |
| Output token cap | Long guides could truncate and fail validation | Concise claim format; clear error with manual Retry |
| Mini model | Weaker synthesis of complex approval policies | Strict source-only prompting; model configurable by env var |
| No automatic retries | Transient errors surface to users | Clear message and one-click Retry |
| Per-IP rate limit | Does not stop distributed abuse; shared IPs may hit limits sooner | Global daily cap of 50; OpenAI spend limit |
| Global daily cap | Legitimate users may be blocked on busy days; cap alone does not keep Tavily within free credits | Clear "daily limit reached" message; credit exhaustion handled gracefully |
| New URL per generation | Repeat generations cost money and add rows | Rate limits; curated-app match shows existing guide first |
| Single request, no queue | Generation may take ~20–60s; requires a host supporting long function durations | Hosting requirement for Stage 3 |
| Supabase Free | Projects pause after ~1 week of inactivity, which can break demo URLs | Documented in README; keep project active before demos |

## 13. Decisions Log

### Approved (PRD)
- No authentication; guides publicly accessible.
- Curated guides as static seed data.
- Single research-and-synthesis workflow; no multi-agent architecture.
- Official provider documentation prioritised; missing information surfaced, not invented.
- Time estimates as ranges with labelled evidence basis.
- Readiness = provider app configured and remaining approval requirements understood.
- Guides not editable in V1; guides reflect findings at generation time.

### Approved (Stage 2)
1. Supabase Free; OpenAI with configurable mini model; Tavily free tier.
2. 1 Tavily search (≤5 sources, excerpts) and 1 OpenAI call per generation; token limits; no automatic retries.
3. Staged loading messages; no live agent streaming.
4. No usable evidence → skip OpenAI call, do not save a guide.
5. Every generation attempt counts toward rate limits, including failures and user-triggered retries.
6. Verified only when supported by an official source actually retrieved by Tavily.
7. Tavily Advanced search depth (2 credits per generation).
8. Rate limits: 5 attempts per IP per hour, and a global cap of 50 attempts per day; both server-side.
9. Curated app entered for generation → show existing curated guide first, allow explicit fresh generation.
10. Generated guides not listed in the directory or search.
11. Curated guides use Verified / Inferred / Unknown labels.
12. Agent Assessment states "Documentation only — not tested in provider portal."
13. Validation report stored in `docs/VALIDATION.md`.
14. Monogram icons for the three curated apps.
15. Claim-level confidence labels; partial guides with explicit Unknowns; unique URL per generation; generation date displayed.

### Working interpretations (to confirm in Stage 3 if needed)
- An "attempt" is recorded after input validation, curated-app check and limit checks pass — i.e. immediately before external API calls. Invalid inputs and requests rejected by a limit are not counted.
- "Per day" for the global cap means a UTC calendar day.

### Unresolved (Stage 3)
- Hosting platform (must support ~60s function duration).
- Exact OpenAI model, current pricing and final token limits.
- Availability of OpenAI, Tavily and Supabase credentials (user-created). If unavailable, development proceeds against mocked responses first.
- OpenAI project spend limit (user-configured).

## 14. Definition of Done

Verified on the **deployed** application:

1. The directory shows 3 curated apps with monogram icons; search filters by name; a no-match search offers a pre-filled generate option.
2. Each curated guide shows all 10 sections, the readiness summary near the top, Verified / Inferred / Unknown labels, a "last reviewed" date, "Documentation only — not tested in provider portal.", and working official source links.
3. Generating a guide for a non-curated app triggers **exactly one Tavily Advanced search and one OpenAI call** (confirmed via server logs) and returns the full 10-section structure with claim labels, sources and a generation date.
4. No claim is labelled Verified unless it cites an official source actually retrieved by Tavily.
5. When no usable evidence is found, a clear limitation message is shown, no OpenAI call is made, and no guide is saved. Partial evidence produces explicit Unknown items; non-OAuth apps receive a clear explanation.
6. Entering a curated app name for generation shows the existing curated guide first, with an explicit option to generate a fresh guide.
7. The **6th generation attempt from the same IP within one hour** is rejected server-side with a clear message, and no external API call is made.
8. The **51st generation attempt globally within one day** is rejected server-side with a clear message, and no external API call is made.
9. Failed attempts and user-triggered retries count toward both limits.
10. Invalid input, research failure and timeout each show an understandable message; Retry works only on explicit user action; no external call is ever retried automatically.
11. Copy-link shows confirmation; the copied URL opens the same guide in an incognito window after the original session ends.
12. No API keys appear in the client bundle or network responses; all external calls are server-side.
13. Layout works on desktop and mobile.
14. `docs/VALIDATION.md` documents at least one curated guide validated against official documentation, including what was verified, corrected and not verified.
15. README documents setup, environment variables (including `OPENAI_MODEL`), architecture decisions, cost controls, trade-offs and known limitations; the source repository is available.
