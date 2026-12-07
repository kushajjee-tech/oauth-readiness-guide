# OAuth Readiness Guide

Pick an app and, in under a minute, see how hard its OAuth integration is, how much hands-on work it takes, how long you may wait on the provider, whether the provider must approve your app, what could block your launch, and what to do next.

- **Live app:** https://oauth-readiness-guide-sigma.vercel.app
- **Repository:** https://github.com/kushajjee-tech/oauth-readiness-guide

## What it does

- **Three curated guides** (Slack, Google Drive, HubSpot), written from official documentation and stored as JSON.
- **Generated guides for any other app.** Type a name or, better, its website. The server runs one Tavily search and one OpenAI call, checks every claim, and saves the guide at one permanent URL per app (`/guides/<slug>`). The URL works as soon as generation starts and shows progress. Asking again for the same app opens the saved guide at no cost, and **Regenerate** writes a new version.
- **Evidence labels on every claim:**
  - **Tested**: an agent ran it and recorded the command and the provider's answer, which are shown under the claim.
  - **Documented**: an official page states it, and the page is linked.
  - **Inferred**: a reasonable reading of the sources, but not stated.
  - **Unknown**: not established; the claim says how to check.
- **Who does each step**: Agent, You or Provider, with the reason an agent can't do it. The summary says where an agent can take over.
- **Trust badges**: Curated, Generated, or "Unlisted · low confidence". A generated guide is listed only when it has an official source and Documented answers on difficulty, approval and requirements. Otherwise it is reachable only by its link and marked noindex.
- **Generate from anywhere.** The header's "Generate a guide" button opens a small dialog with its own box on any page, validates the input, and opens the new guide's progress page.
- **Browsing at scale.** Every guide has an AI-assigned category (one of 13, chosen during generation; older guides were categorised once with the same model). The home page lists guides A–Z by default, with category chips (with counts), sort (A–Z, Z–A, recently added, easiest first, grouped by category), and Difficulty and Approval filters, and "Show more" after 24. Filters live in the URL, so a filtered view can be shared.
- **Tours.** Two short walkthroughs start on a first visit, a two-step one on the home page (finding a guide, curated versus generated) and one on the first guide a visitor opens, which teaches how to read it (generated guides add a step on what "Generated" means). Repeat users can replay them from "Take the quick tour" on the home page and "How to read this guide" on each guide.
- **Download as PDF.** A download button next to Copy link saves the whole guide as a PDF through the browser's print dialog: collapsed sections are opened, site chrome and buttons are left out, and the page prints light. No PDF library.
- **Light and dark mode.** The site follows the system theme; the header toggle stores an explicit choice, applied before first paint so it never flashes.
- **No sign-in.** Every guide is public; Copy link shares it.

## Stack and architecture

Next.js 16 (App Router), React 19, TypeScript, Tailwind 4, Zod, Supabase (PostgreSQL), OpenAI SDK, Tavily over `fetch`, Vitest. Hosted on Vercel.

```
Browser ── POST /api/generate ─► validate ─► curated? ─► rate limit (PostgreSQL) ─► Tavily search
                                                                                     │
  /guides/<slug> ◄── Supabase ◄── save ◄── verify claims ◄── OpenAI structured output ◄┘
  (the row is created first, so the URL shows progress; research runs after the response)
```

## Key decisions

- **Don't trust the model.**
  - The model cites sources by short ids. The server maps those ids to the URLs Tavily actually returned and drops any it doesn't recognise.
  - A claim stays Documented only if it cites a retrieved page on an official domain. Otherwise it is downgraded to Inferred.
  - Pages that never mention the app are discarded. With no usable page, the OpenAI call is skipped and nothing is saved.
  - The model can't mark anything Tested.
- **One search and one model call per guide.** This keeps cost (2 Tavily credits plus about 1–2 cents of OpenAI usage per guide, estimated from token counts) and latency (about 20–25 s) low. The cost is depth: some documented facts are missed and shown as Unknown.
- **Curated guides for the three reference apps.** They are hand-checked, so they set the quality bar for generated guides.
- **Cost and abuse controls.**
  - Limits: 10 generations per IP per hour and 50 per day overall, enforced atomically in PostgreSQL. Failed attempts count.
  - Order of checks: validation, curated match, rate limit, research. Nothing paid runs before the limit accepts the request.
  - Size limits: 100-character input, 2 KB request body, ≤5 sources with excerpts only, no automatic retries.
- **Secrets stay on the server.** There are no `NEXT_PUBLIC_` variables, and every module that reads a key imports `server-only`.
- **Storage is one table.** A generated guide is one JSON document in the `guides` table, with a small library record (slug, status) inside it.

## Local setup

Requires Node.js 22+ and npm.

```bash
npm install
cp .env.example .env.local   # fill in values
npm run dev                  # http://localhost:3000
```

The home page and curated guides need no variables. Generating guides needs Supabase, plus either mock mode or both API keys. For Supabase, create a project and run `supabase/schema.sql` once in its SQL editor.

### Environment variables

Set these in `.env.local` (git-ignored) or in the Vercel project. `.env.example` lists the names only.

| Variable | Purpose |
|---|---|
| `SUPABASE_URL` | Project URL, `https://<ref>.supabase.co` |
| `SUPABASE_SECRET_KEY` | Server-side secret key (`sb_secret_…`), never the publishable key |
| `IP_HASH_SALT` | Random salt for hashing client IPs (`openssl rand -hex 32`) |
| `TAVILY_API_KEY` | Web research (live generation) |
| `OPENAI_API_KEY` | Guide writing (live generation) |
| `OPENAI_MODEL` | Optional; default `gpt-5.4-mini` |
| `MOCK_GENERATION` | Development only: `true` replaces Tavily and OpenAI with a labelled sample guide. Ignored in production |
| `DISABLE_RATE_LIMIT` | Development only: `true` skips the rate limit. Ignored in production |

### Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build`, `npm start` | Production build, then run it |
| `npm test` | Vitest suite; paid APIs and the database are stubbed |
| `npm run lint`, `npm run typecheck` | ESLint, TypeScript |

### Deploying

1. Import the repository into Vercel; it uses the Next.js preset.
2. Add the variables above for Production, leaving out the two development-only ones.
3. Keep "Automatically expose System Environment Variables" on. The rate limiter needs `VERCEL=1` to trust `x-forwarded-for`.

The generate route sets `maxDuration = 90`.

## Validation

[`docs/VALIDATION_NOTES.md`](docs/VALIDATION_NOTES.md) lists what was checked against official documentation, what an agent actually ran, what was corrected, and what remains uncertain.

## Limitations

- **Documentation, not portal testing.** Tested claims cover only what an agent could check from outside, such as calling token endpoints with made-up credentials. Nobody created an app in a provider's portal or went through a review.
- **One search per guide.** Generated guides can mark a documented fact Unknown when the right page wasn't retrieved. Calendly's token endpoint and token lifetime are an example.
- **Name-only input** often retrieves third-party pages, so those guides are mostly Inferred. Entering the website narrows research to the official domain.
- **"Official" means the provider's domain.** It includes community forums on that domain, and it is worked out without the Public Suffix List.
- **The relevance check is a name match**, so a page that only mentions the app passes.
- **Per-IP limits don't stop distributed abuse.** The daily cap and a spend limit on the OpenAI project do.
- **Free-tier services.** Supabase Free pauses inactive projects, which breaks generated-guide URLs until resumed. Tavily's free credits are finite.
- **Guides go out of date.** Curated guides show their review date; generated guides show their generation date.
- **No content-security-policy header**; other standard security headers are set.
