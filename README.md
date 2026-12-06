# OAuth Readiness Guide

Search for an app and, in under a minute, see whether its OAuth integration is feasible, how hard it is, how much hands-on work it takes, how long you may wait on the provider, whether the provider must approve your app, what could block your launch, and exactly what to do next. Every claim is labelled **Verified**, **Inferred** or **Unknown**.

**What a guide shows** (`docs/FINAL_LEAN_UX_REQUIREMENTS.md`):

1. **Readiness panel:** difficulty, your hands-on time (defined: zero to a first API call with a user-authorized token in a test account), waiting on the provider with the threshold that starts the wait, provider approval, a **Choose your path** table (who installs, setting, review, steps; one recommended start), **Do this next**, and up to three blockers.
2. **Before you start:** accounts, roles and a place to run the OAuth backend.
3. **Action plan:** numbered steps with copyable commands, a "Done when" check on each, and path tags; public-launch steps in a collapsed group.
4. **For AI agents:** up to three notes on token reach, scopes and limits.
5. **Launch risks** (collapsed): every risk tagged with when it applies and how severe it is.
6. **Reference** (collapsed): approval by path, scopes with their review impact, why this difficulty and time, other notes.
7. **How we know:** every unconfirmed point with how to check it, claim counts, what was tested (nothing), sources.

Unknowns appear where they matter (in the step or prerequisite) with a "How to check" line, never as launch risks.

- **Curated guides** for Slack, Google Drive and HubSpot, written from official documentation and stored as static JSON.
- **Generated guides** for any other app or website: one Tavily search and one OpenAI call, checked by the server, and kept in a library at one permanent URL per app (`/guides/<slug>`, slug from the official domain, e.g. `pendo.io` → `pendo`). The URL works as soon as generation starts and shows progress until the guide is ready. A second request for the same app opens the saved guide at no cost; **Regenerate** writes a new version (it counts toward the hourly limit). Every version stays at `/generated/<id>`.
- **One library, labelled by trust.** Curated and generated guides share one list and one box: typing filters the list, and the last result is always "Generate a guide for …". Badges say how far to trust each guide: **Curated** (hand-written from official docs), **Generated**, or **Unlisted · low confidence**. A generated guide is listed only if it has an official source and Verified answers on difficulty, approval and requirements (time estimates may be Inferred, since providers rarely document them); otherwise it stays reachable by its link. Sample (mock) guides are never listed.
- **No sign-in.** Guides are public; Copy link shares one.

> **Status:** MVP built and verified locally. It has **not been deployed yet**; see `docs/VALIDATION.md` for what was and was not tested.

## How it works

```
Browser ── POST /api/generate ──► validate ─► curated app? ─► rate limit (PostgreSQL) ─► Tavily search
                                                                                           │
   /guides/<slug> ◄─── Supabase ◄── save ◄── verify claims ◄── OpenAI structured output ◄─┘
   (row created first, so the URL shows progress; research runs after the response)
```

- **Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind 4, Zod, Supabase (PostgreSQL), OpenAI SDK, Tavily over `fetch`, Vitest.
- **One API route** (`app/api/generate`). Pages read curated JSON or one database row directly.
- **The model is never trusted.** It cites sources by short ids (`S1`–`S5`); the server maps them to the URLs Tavily actually returned and drops unknown ids. A claim stays **Verified** only if it cites a retrieved source on an official domain, which the server works out from the user's website, the curated list, or an exact name-to-domain match. Everything else is downgraded to **Inferred**. Sources that never mention the app are discarded, and with no usable source the OpenAI call is skipped and nothing is saved.
- **Secrets stay on the server.** No `NEXT_PUBLIC_` variables; every module that touches a key imports `server-only`.

### Cost and abuse controls

| Control | Value |
|---|---|
| Paid calls per generation | 1 Tavily Advanced search (2 credits), ≤5 sources, excerpts only + 1 OpenAI call, no automatic retries |
| Limits, enforced atomically in PostgreSQL | 5 attempts per IP per hour, 50 attempts per UTC day overall; failed attempts and retries count |
| Order of checks | input validation → curated match → rate limit → research. Nothing paid runs before the limit accepts the request |
| Input and output caps | 100-character input, 2 KB request body, 2,400 characters per source, 6,000 output tokens |
| Observed cost | about $0.008 of OpenAI per guide on `gpt-5.4-mini` (6 live guides) |

Recommended: set a monthly spend limit on your OpenAI project.

## Local setup

Requires Node.js 22+ and npm.

```bash
npm install
cp .env.example .env.local
npm run dev        # http://localhost:3000
```

The directory and the three curated guides need no environment variables. Generating guides needs Supabase, plus either mock mode or the two API keys.

### Environment variables

Set these in `.env.local` (git-ignored) or in Vercel. Names only; never commit values.

| Variable | Needed for | Purpose |
|---|---|---|
| `SUPABASE_URL` | generation, generated guides | Project base URL, e.g. `https://<ref>.supabase.co`, **without** `/rest/v1` |
| `SUPABASE_SECRET_KEY` | generation, generated guides | Server-side secret key (`sb_secret_…`). Never the publishable key |
| `IP_HASH_SALT` | generation | Random salt for hashing IPs (`openssl rand -hex 32`, at least 16 characters) |
| `TAVILY_API_KEY` | live generation | Web research |
| `OPENAI_API_KEY` | live generation | Guide writing |
| `OPENAI_MODEL` | optional | Model id; default `gpt-5.4-mini` |
| `MOCK_GENERATION` | development only | `true` swaps Tavily and OpenAI for sample data; ignored outside `npm run dev` |
| `DISABLE_RATE_LIMIT` | development only | `true` skips the rate limit for local testing; ignored outside `npm run dev`. In live mode each generation still costs real credits |

### Supabase setup

1. Create a Supabase project.
2. Open the SQL editor and run `supabase/schema.sql` once. It creates the `guides` and `generation_attempts` tables, turns row-level security on with no policies, revokes access from `anon` and `authenticated`, grants `service_role` access, and creates the rate-limit function `try_record_generation_attempt` (callable only by `service_role`).
3. Copy the project URL and a secret key into `.env.local`.
4. Optional: follow `docs/SUPABASE_VERIFICATION.md` to check permissions and the rate limit on your project.

### Mock mode and live mode

| | Mock mode | Live mode |
|---|---|---|
| Set | `MOCK_GENERATION=true`, `npm run dev` | `MOCK_GENERATION=false`, both API keys |
| Tavily / OpenAI | not called; labelled sample guide | called, one each per generation |
| Validation, rate limit, verification, Supabase | real | real |
| Works in production | **no**, ignored with a warning | yes |
| Failure demos | inputs `mock-empty`, `mock-fail` | n/a |

Without both keys (and outside mock mode) the API answers `not_configured` and spends nothing.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / run it |
| `npm test` | Unit and integration tests (Vitest). All paid APIs and the database are stubbed |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generate route types, then `tsc --noEmit` (works on a fresh clone) |

## Deploying to Vercel

Not yet done. Checklist for the first deployment:

**Supabase (production)**
- Use a dedicated project if you can. If you reuse the development project, remove its test rows first (see below).
- Run `supabase/schema.sql` in it. Do not skip the grants at the end.

**Vercel project**
1. Import the repository. Framework preset: Next.js. Node 22 or newer.
2. Add the environment variables above for **Production** (not `MOCK_GENERATION` or `DISABLE_RATE_LIMIT`). Use a fresh `IP_HASH_SALT`.
3. Settings → Environment Variables → keep **Automatically expose System Environment Variables** ticked. The rate limiter needs `VERCEL=1` to trust `x-forwarded-for`; without it every visitor shares one bucket of 5 generations per hour.
4. Confirm **Fluid compute** is enabled (the route sets `maxDuration = 90`). Vercel Hobby is for non-commercial use.
5. Deploy directly on Vercel with no CDN or proxy in front of it.

**After deploying**
- Open the home page and the three curated guides.
- Run one generation with a website (e.g. `notion.so`). In the function logs expect one `Tavily search done` line and one `OpenAI call done` line with token usage, and a duration under 90 s.
- Open the guide's URL in a private window.
- A sixth generation within an hour from one network should be refused with a rate-limit message.

**Clearing test data** (only if you reused a project; check what is there first)

```sql
select count(*) from public.guides;
select count(*) from public.generation_attempts;
-- if they are only test rows:
-- delete from public.guides;
-- delete from public.generation_attempts;
```

### Rate limiting and the client IP

The IP comes only from a header the host sets itself. On Vercel it is the first value of `x-forwarded-for` (Vercel overwrites client-sent values). Anywhere else the header is ignored and everyone shares one bucket, because a client could otherwise dodge the limit with fake headers. In `next dev` all requests share a `local` bucket. IPs are salted and hashed before storage; the raw IP is never stored or logged.

## Known limitations

- **One search per guide.** Approval or verification pages can be missed, especially for a name without a website. Gaps show as Unknown; adding the website restricts research to that domain and usually gives more Verified claims.
- **Name-only input** often retrieves third-party pages. Those guides are honest but mostly Inferred.
- **Official domains** are inferred without the Public Suffix List (base domain = last two labels, three under common country codes), so unusual domains may be treated conservatively.
- **Relevance check** is a name match: a page that merely mentions the app passes.
- **Documentation only.** Nothing is tested in a provider's portal; guides can be out of date.
- **Per-IP limits** do not stop distributed abuse; the 50/day global cap and your OpenAI spend limit do. Tavily's free tier (1,000 credits) lasts about 500 generations.
- **Supabase Free projects pause** after about a week of inactivity, which breaks generated-guide URLs until resumed.
- **Mixed evidence levels.** Curated guides were written from official pages; only the Google Drive guide has been checked line by line (see `docs/VALIDATION.md`).
- No content-security-policy header is set (it would need per-request nonces); other standard security headers are.

## Documentation

- `docs/prd.md`: product requirements · `docs/MVP_SCOPE.md`: approved scope and Definition of Done
- `docs/TECHNICAL_DESIGN.md`: architecture and decisions · `docs/IMPLEMENTATION_PLAN.md`: tasks
- `docs/VALIDATION.md`: what was tested, evidence, costs and limitations
- `docs/SUPABASE_VERIFICATION.md`: database verification checklist
