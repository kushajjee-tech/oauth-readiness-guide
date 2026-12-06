# Validation Report

**Date of validation:** 2026-12-05 · **Application state:** local build, **not deployed**

This report separates three kinds of evidence. Nothing is claimed beyond the level shown.

| Level | Meaning |
|---|---|
| **A: Automated** | Vitest tests. Tavily, OpenAI and Supabase are stubbed or faked. They prove logic, not real services. |
| **L: Local live** | Run on a developer machine against the **real** Tavily, OpenAI and a **real** Supabase development project. The app was `next dev` or `next start` on localhost. |
| **D: Deployed** | Run on the deployed Vercel app. **None has been done: the app is not deployed.** |

## 1. Curated guide validation: Google Drive (L, documentation review)

**Scope.** All 44 claims in `content/guides/google-drive.json` were checked against the 8 official Google pages the guide cites (list at the end of this section). Slack and HubSpot were **not** validated line by line; they are covered only by schema and structure tests (A).

**Method.** The pages were fetched on 2026-12-05. Four model-assisted reviewers each judged a group of claims against only the cited pages, returning supported / partly / contradicted / not-on-page with a correction where needed. One page (the OAuth web-server flow) was too long for the reviewer's fetch tool, so its remaining text was read directly and the affected claims re-checked. This is a documentation read-through by a model, **not an independent human review**; the owner should spot-check it. None of the pages shows a publication date, so the result is only as current as the fetch date.

**Result.**

| Outcome | Claims |
|---|---|
| Verified as written | 33 (including 3 Unknown claims whose "not stated" was confirmed) |
| Corrected (JSON updated) | 9 |
| Author judgement, not verifiable | 2 (#1 difficulty rating, #44 next action) |
| Contradicted by a page | 0 |

Corrections applied:

| # | What was wrong | Correction |
|---|---|---|
| 8 | Said tokens need "secure" storage; the page says long-term storage | Reworded to long-term storage for refresh tokens |
| 11 | Attributed a rule to a "policy guide" | Attributed to the policy-compliance guide's statement of Google's OAuth policies |
| 13 | Said Google recommends `drive.file` specifically | Google recommends non-sensitive scopes; `drive.file` is its example |
| 16 | "Store both tokens securely" | "Keep the refresh token in long-term storage" |
| 27 | Cited a scope-table "basic app verification" for non-sensitive scopes that the cited pages do not contain | Sentence removed |
| 28 | Said sensitive scopes need verification "in addition to basic verification" | Reworded to what the Drive scopes page and sensitive-scope page state |
| 29 | Omitted the exception clause | Added "unless the app's use qualifies for an exception" |
| 35 | Said Google puts the burden on the developer to determine their category | Replaced with the three permitted categories and what follows from them |
| 36 | Said Google recommends mapping a shared domain to a subdomain | Now says Google recommends using your own domain, and that some providers offer subdomain mapping |

Per-claim outcomes (numbering follows the guide's order: readiness, time estimates, prerequisites, setup steps, scopes, approval, blockers, next action):

| # | Claim (short) | Outcome | Source |
|---|---|---|---|
| 1 | Difficulty rating Medium | Judgement; its inputs (scope categories, verification paths) are checked in #20–#30 | S1–S4 |
| 2 | Setup time is inferred | Verified: no page states a setup time | S1, S6, S7 |
| 3 | Up to 10 days / several weeks / 2–3 days brand verification | Verified | S3, S4 |
| 4 | Project with Drive API enabled | Verified | S7 |
| 5 | Consent screen required, cannot be removed | Verified | S1 |
| 6 | Web application OAuth client | Verified | S6 |
| 7 | Server endpoint; HTTPS in production; localhost for testing | Verified | S5, S8 |
| 8 | Token storage; losing refresh token means repeat consent | **Corrected** (wording) | S5 |
| 9 | Home page, same-domain privacy policy, Search Console | Verified (S3 for policy and Search Console; S8 for ownership) | S3, S8 |
| 10 | Billing need not established | Verified as Unknown: page says only "If prompted, enable billing" | S5 |
| 11 | Create project, enable Drive API; separate projects | Verified; **corrected** (attribution) | S7, S8 |
| 12 | Configure consent screen steps | Verified | S1 |
| 13 | Declare scopes; recommended scope | Verified in part; **corrected** (recommendation) | S1, S2 |
| 14 | Create Web client steps | Verified | S6 |
| 15 | Authorization endpoint and parameters | Verified | S5 |
| 16 | Token exchange | Verified in part (`expires_in` and refresh-token rules confirmed; `client_secret` is listed as optional); **corrected** (storage wording) | S5 |
| 17 | Use and refresh the token; first authorization only | Verified (page text and Drive example) | S5 |
| 18 | Testing status limits | Verified | S3 |
| 19 | Branding, then data-access verification, video, assessment | Verified | S3, S4 |
| 20–22 | `drive.file`, `drive.appdata`, `drive.install` non-sensitive | Verified | S2 |
| 23 | `drive.apps.readonly` sensitive | Verified | S2 |
| 24–26 | `drive.readonly`, `drive`, `drive.metadata.readonly` restricted | Verified | S2 |
| 27 | Whether review is needed, with exceptions | Verified in part; **corrected** (unsupported sentence removed) | S1, S3 |
| 28 | Sensitive scope trigger | **Corrected** | S2, S3 |
| 29 | Restricted scope trigger | **Corrected** (exception added) | S4 |
| 30 | Security assessment for server access | Verified | S4 |
| 31 | Permitted categories for restricted Drive scopes | Verified | S2 |
| 32 | Reverify and reassess every 12 months | Verified | S4 |
| 33 | Admins can restrict to trusted client IDs | Verified | S3 |
| 34 | CASA assessment and "several weeks" | Verified | S4 |
| 35 | Category restriction as a blocker | **Corrected** | S2, S4 |
| 36 | Home page, privacy policy, unownable domains | Verified in part; **corrected** (last sentence) | S3, S8 |
| 37 | Justification and demo video requirements | Verified | S3 |
| 38 | Testing limits as a blocker | Verified | S3 |
| 39 | User cap and token lifetime not quantified | Verified as Unknown: page gives no numbers | S3 |
| 40 | No team-only redirect URIs in production | Verified | S8 |
| 41 | `redirect_uri` must match exactly | Verified | S5 |
| 42 | Refresh-token limits | Verified word for word on the full page | S5 |
| 43 | Assessment cost and duration not stated | Verified as Unknown (the page gives only the overall "several weeks") | S4 |
| 44 | Next action | Judgement, built on #20 and #3 | S1, S2, S6, S7 |

**Not verified:** the difficulty rating and the next action (judgement); the real behaviour of the Google Cloud console (documentation only, nothing was tried in the console); whether the pages have changed since 2026-12-05. The guide's `lastReviewedAt` remains 2026-12-05.

Sources: S1 `developers.google.com/workspace/guides/configure-oauth-consent` · S2 `…/workspace/drive/api/guides/api-specific-auth` · S3 `…/identity/protocols/oauth2/production-readiness/sensitive-scope-verification` · S4 `…/restricted-scope-verification` · S5 `…/identity/protocols/oauth2/web-server` · S6 `…/workspace/guides/create-credentials` · S7 `…/workspace/guides/enable-apis` · S8 `…/production-readiness/policy-compliance`.

## 2. Live Tavily and OpenAI validation (L)

Model `gpt-5.4-mini`. Six real generations were saved; the 422 and rate-limited requests produced no guide. Each guide was read back from Supabase and checked by script: every Verified claim cites at least one official source, and every cited id exists in the guide's source list.

| Input | Result | Claims | Sources (official / other) | Notes |
|---|---|---|---|---|
| `notion.so` (website) | 200, 17.7 s | 21 Verified, 3 Unknown | 2 / 0 | Domain filter limited results to `notion.so` help pages |
| `Notion` | 200, 10.8 s (run twice) | 0 Verified, 18–20 Inferred, 3 Unknown | 0 / 5 | No official domain among results, so nothing could be Verified; guide says so |
| `Craigslist` | 200, 9.0 s | 8 Verified, 3 Inferred, 7 Unknown | 1 / 2 | Found an official bulk-posting API that is not OAuth, so `oauthSupport` is "not established" |
| `Slack` with `force` | 200, 10.5 s | 15 Verified, 4 Inferred, 4 Unknown | 2 / 2 | Fresh generation of a curated app |
| `Zqxwvkjh Plomtrab` (fabricated), before the relevance filter | 200, 8.8 s | 0 Verified, 5 Inferred, 9 Unknown | 0 / 3 | Generic Google OAuth pages passed. Led to the relevance filter below |
| `Zqxwvkjh Plomtrab`, after the filter | **422**, 1.2 s | none | n/a | Tavily returned 5 results, 0 usable; no OpenAI call; no guide saved |

- **Relevance filter** (added after the fabricated-name finding): a source counts only if its title, URL or text mentions the app name or its first significant word.
- **Tavily `include_domains`**: `["hubspot.com"]` returned `developers.hubspot.com` pages, so the base domain alone covers subdomains.
- **Exactly one Tavily and one OpenAI call** per generation, confirmed from server logs (the dev server for the first five, the production build `next start` for the last two), including the 422 case (one Tavily, zero OpenAI).
- **Honest weaknesses:** name-only searches often return third-party pages (see limitations); the model returned "Unknown" for external waiting time in most runs.

## 3. Evidence and confidence-label validation

- **A:** `verify`, `official-domains`, `live-pipeline` and `openai` tests cover: invented ids, URLs and domains dropped; Verified downgraded to Inferred with no source, an unknown id, or only a non-official source; a documented time basis downgraded when its claim is not Verified; empty sections filled with Unknown claims; markup in page text cannot break out of the prompt.
- **L:** the 6 saved guides above passed the script checks (0 Verified claims without an official source; 0 cited ids missing from the source list).
- **Not tested live:** a model that actively fabricates a source or over-claims Verified. The behaviour is covered only by stubbed model output (A).

## 4. Rate-limit and persistence validation

- **A:** limits, fail-closed behaviour, IP extraction (Vercel and non-Vercel), and "nothing paid before the limit" in `rate-limit`, `pipeline`, `generate-route`, `live-route` tests, against a faked database.
- **L, real Supabase (development project), via `docs/SUPABASE_VERIFICATION.md`:** schema; each branch of the rate-limit function; 5 per hour per IP; 50 per day globally; parallel callers receive exactly the allowed number of `ok` results; RLS and table permissions; function execute permissions; mock generation persisted and reloadable after an application restart; a 404 for an unknown id. All items passed. The raw output was not saved in the repository.
- **L, 2026-12-05 (this phase):** a sixth request from one IP bucket returned HTTP 429 in under 1 s with no Tavily or OpenAI call, and no attempt row was added. The 422 no-evidence request was recorded as an attempt (5 to 6). Six guides were persisted; three were fetched back at `/generated/<id>` (HTTP 200) and an unknown id returned a real 404.
- **Caveats:** the 50-per-day check calls the real database function with the app's real limits and distinct IPs; **51 real generations were not made**. No control test with the advisory lock removed was run. The table-permission check proves privileges are absent; RLS is confirmed on with zero policies.
- **Not tested:** persistence across a Supabase project pause; behaviour when Supabase is unreachable beyond the stubbed (A) fail-closed path.

## 5. Security checks

| Check | Level | Result |
|---|---|---|
| No API key, salt or key-shaped string (`sk-`, `tvly-`, `sb_secret_`, `sb_publishable_`) in the client bundle or anywhere in `.next` | L (production build) | None found (28 client files, 595 total) |
| Keys absent from API responses (8) and server logs; raw IP absent from logs | L | None found |
| Key variable names appear only in `lib/env.ts`; no `NEXT_PUBLIC_` variable; services are `server-only` | A (source scan) | Pass |
| Publishable (anon) key and no key against both tables and the function | L (real project) | Every read, write and function call refused (`42501` or 401); counts unchanged |
| Production ignores `MOCK_GENERATION=true` | A + L (`next start`, keys blank) | Answered `not_configured`; warning logged |
| Request validation: wrong content type, oversized body (2 KB), non-http schemes, IP addresses and localhost, credentials in URLs, control characters | A + L | Fixed 400 messages; nothing paid ran |
| Prompt injection through page text: `<` and `>` replaced so a page cannot close the source block | A | Pass. Effect on a real model not tested |
| Response headers (`nosniff`, frame deny, referrer policy, permissions policy, HSTS) | L (`next start`) | Present. No CSP |
| External links `rel="noopener noreferrer"`; no raw HTML rendering | A (source scan) | Pass |
| Error bodies are fixed messages; upstream errors keep only a status code in logs | A + L | Pass |

Fixes made in this phase: security headers, a request-size limit, prompt-delimiter escaping.

## 6. Interface checks (L, browser; mock mode with a fake database)

Desktop and 375 px. Directory, search, no-match offer, generate form, staged progress, success, research-failure with Retry, no-evidence, hourly-limit, 404, copy-link confirmation, and keyboard focus order. No horizontal overflow on the 6 pages measured (directory, three curated guides, a long-named generated guide, the 404 page). On the Google Drive guide every interactive element has an accessible name, there is one `h1` and heading levels do not skip. **Defect found and fixed:** a 100-character app name overflowed the guide header (regression test added). **Not tested:** screen reader use, real touch devices, browsers other than the in-app one, slow networks.

## 7. Automated suite (A)

639 tests in 24 files, plus typecheck, lint and production build, all passing at the end of this phase. The suite uses no paid API and no real database.

## 8. API usage and cost observed (L)

| Service | Calls | Usage |
|---|---|---|
| Tavily (Advanced, 2 credits each) | 10 | about 20 credits: 5 searches from the first five generations, 2 from final verification (the fabricated-name 422 and one Notion run), 2 for the `include_domains` test (one re-run after a script bug lost the first result), 1 extra search to inspect relevance scores |
| OpenAI `gpt-5.4-mini` | 6 | 18,813 input and 6,943 output tokens; about $0.045 at the design's prices ($0.75 and $4.50 per million tokens), or about $0.008 per guide |

Prices come from the design document; the actual provider dashboards were **not** checked. Estimated per-guide cost is below the design's $0.02–0.04.

## 9. MVP Definition of Done (`docs/MVP_SCOPE.md` §14)

The Definition of Done is written for the **deployed** app. Until deployment, nothing below is Done at level D.

| # | Item | A | L | D |
|---|---|---|---|---|
| 1 | Directory, monograms, search, pre-filled generate offer | Pass | Pass (browser) | Not done |
| 2 | Curated guides: 10 sections, summary, labels, review date, disclaimer, source links | Pass | Pass (browser) | Not done |
| 3 | One Tavily and one OpenAI call; full structure, date | Pass | Pass (logs, local) | Not done |
| 4 | No Verified without a retrieved official source | Pass | Pass (6 guides) | Not done |
| 5 | No evidence: message, no OpenAI, no save; partial evidence; non-OAuth app | Pass | Pass | Not done |
| 6 | Curated app shows the curated guide first; explicit fresh generation | Pass | Pass | Not done |
| 7 | 6th attempt from one IP rejected, no external call | Pass | Pass (local IP bucket) | Not done; needs Vercel IP handling |
| 8 | 51st attempt globally rejected, no external call | Pass | Partial: function with real limits, not 51 real generations | Not done |
| 9 | Failures and retries count toward limits | Pass | Pass (422 recorded) | Not done |
| 10 | Clear errors; Retry only on user action; no automatic retries | Pass | Pass (browser, local) | Not done |
| 11 | Copy-link confirmation; URL opens in a fresh session | Pass | Pass (confirmation; page loads without cookies) | Not done; incognito test pending |
| 12 | No keys in the client bundle or responses | Pass | Pass | Not done |
| 13 | Desktop and mobile layout | n/a | Pass (375 px and desktop) | Not done |
| 14 | `docs/VALIDATION.md` with one validated guide | n/a | This document | n/a |
| 15 | README with setup, variables, decisions, cost controls, trade-offs, limitations | n/a | Done | n/a |

## 10. Known limitations and untested assumptions

- **Not deployed.** Vercel behaviour is untested: `VERCEL=1` IP handling, `x-forwarded-for` overwriting, Fluid compute and the 90 s limit, cold starts, real function logs.
- **Name-only research** often misses official pages; website input is stronger but narrows research to one domain, which can exclude documentation hosted on another (e.g. `developers.notion.com` when the website is `notion.so`).
- **Relevance filter** is a text match, so a page that only mentions the app passes.
- **Six live guides** is a small sample for quality and cost.
- **Slack and HubSpot guides** have no line-by-line validation.
- **Google Drive validation** was model-assisted and limited to documentation (no console trial).
- **Provider dashboards** (OpenAI, Tavily) were not checked for billed usage.
- **Test data** remains in the development Supabase project: 6 generated guides and 7 attempt rows from live testing. Nothing was deleted.
- **Supabase Free** pauses inactive projects; Tavily free credits are finite.
- **No content-security-policy** header.

## 11. Lean UX pass (2026-12-05)

Presentation-only change described in `docs/FINAL_LEAN_UX_REQUIREMENTS.md`: guide data, generation pipeline, evidence rules, rate limits and storage are unchanged.

**Automated (A):** 743 tests in 25 files, typecheck, lint and production build all pass. Component tests now assert the new structure and still check that every claim's text (lead and remainder), every scope, every source URL, every research note and every section id is in the page; that research gaps never appear as launch risks; that effort and waiting are separate cells; and that no source chips appear in the readiness panel except behind the next action's Sources toggle. No `sk-`, `tvly-` or `sb_secret_` string was found in `.next/static` after the build.

**Browser (L).** Desktop in Chrome (Claude in Chrome); exact 1440×900 and 390×844 measurements in the Claude desktop app's browser pane, because Chrome's window could not be emulated at phone width.

| Check | Result |
|---|---|
| Homepage: heading, search, three cards with effort and hands-on time | Pass. Cards fit on two lines at desktop width and at 390px |
| Search "Dropbox" → no match → "Generate a guide for “Dropbox”" → Enter opens `/generate?q=Dropbox` | Pass |
| Live generation, name + website (`Dropbox`, `dropbox.com`), real Tavily and OpenAI | Pass, about 20 s; redirected to `/generated/e41d2769-…` with the "Your guide is ready" banner |
| Zero-risk guide (Dropbox) shows "No blockers found. 3 open questions →"; the link opens the collapsed "Not confirmed by the docs (3)" list | Pass (live) |
| Shareable URL opened in a separate browser session (the in-app pane, no shared cookies) | Pass, same guide |
| Invalid input ("a") | Pass, field error "Enter at least 2 characters.", no request |
| Insufficient evidence (fabricated "Zqxwvkjh Plomtrab") | Pass, "Not enough documentation found"; nothing saved |
| Unknown guide id | Pass, 404 page with link home |
| "Do this next" fully visible at 1440×900 | Pass: box ends at 682 px (Slack), 705 px (Google Drive), 726 px (HubSpot). The risk list below it ends at 924–1016 px, just under the fold |
| "Do this next" starts on the first screen at 390×844 | Pass: 646 px (Slack), 682 px (Google Drive), 676 px (HubSpot), 511 px (Dropbox); no horizontal scroll |
| Generated guides Linear and Notion | Pass; Notion shows the no-official-sources banner and Inferred marks throughout |
| Dev-overlay hydration warnings | Caused by browser extensions adding `bis_skin_checked` and Grammarly attributes, not app code |

**Fixed during testing:** the next action's sources were briefly unreachable (now behind a "Sources" toggle); "OAuth supported" had a green tick that could read as Verified on a guide built from third-party pages (now plain text); the approval cell showed "Unknown" twice; the open-question count in the summary (3) disagreed with the list title (7, which included the agent's free-text notes); the "Before you start" section disappeared when every prerequisite was a research gap.

**Not tested in this pass:** rate-limit and daily-cap screens (`DISABLE_RATE_LIMIT=true` was on locally; they are covered by tests and section 4), research-failure Retry with a real failure, screen readers, real touch devices, browsers other than Chrome and the in-app pane.

**Test data added:** one generated guide (Dropbox) and one 422 request with nothing saved. With `DISABLE_RATE_LIMIT=true` no attempt rows were written. Nothing was deleted.

## 12. Path-first template pass (2026-12-06)

Implements `docs/FINAL_LEAN_UX_REQUIREMENTS.md` §15. Schema fields are optional, so stored generated guides still render.

**Automated (A):** 781 tests in 25 files, typecheck, lint and production build pass. New tests: curated guides are rejected for a missing step outcome, a missing How to check, an Unknown or unclassified risk, two recommended paths, an unknown path id, no paths, and a code block over 15 lines; the server cleans paths, step fields and code limits from model output.

**Facts checked against official pages (L, by research agents reading the cited pages):**
- HubSpot: private → Marketplace switch without interruption; 25-install cap; AUP before non-test installs; quickstart repo uses `yarn install` / `yarn start` on port 3000 (callback path taken from the create-an-app page, which shows both http and https for localhost); test install and Standard install → Install now flow; token endpoint host is `api.hubspot.com` (the brief said `api.hubapi.com`), kept Inferred; 30-minute access tokens; genAI listing rule; 3 installs, 10 business days, 60 days after feedback; tokens carry the app's scopes, not the user's permissions. "New apps can only be created as CLI projects" was not found verbatim; it rests on the CLI-project and legacy-app pages.
- Google Drive: 100 test users; 7-day expiry in Testing; Internal apps skip verification but an admin may need to allow restricted scopes; Standard / Scaled billing from April 1, 2027; 100 refresh tokens per client per account; `prompt=consent` remedy (stated on the web-server page inside a DPoP note); drive.file wording; drive.readonly is restricted.
- Slack: 1 request per minute and 15 objects for history reads; internal-app limits unaffected; token rotation; `invalid_team`; 10 active workspaces in 28 days, 10 business days, 10 weeks (the sandbox exclusion is on the guidelines page, not the review guide); install without a code exchange; `xoxb` bot token. Whether `http://localhost` works as a redirect is not documented and stays Unknown.

**Generator (L):** live generation of Notion (`/generated/986cf1b3-…`) returned 200 and passes the stored schema: 3 paths, 5 steps with outcomes, 19 / 2 / 6 Verified / Inferred / Unknown. It would fail one strict curated rule (an Unknown in risks); the page keeps it out of the risk lists. The record also stores the hands-on definition as a hands-on "threshold"; the server now drops such thresholds and the page ignores the stored one.

**Browser (L, Claude desktop app's browser pane):**

| Check | Result |
|---|---|
| 375px, all three guides: no horizontal scroll; summary cells 2×2; path table 317px inside a 341px container with rows stacked; every code block scrolls sideways (4, 2, 3 scrolling) | Pass |
| Copy button on HubSpot step 1 at 375px | Pass: success icon shown, which only appears after a successful clipboard write (clipboard contents could not be read back in the pane) |
| "not tested" on the page | 1 per guide |
| "Unknown" in Launch risks | 0 per guide |
| Visible threshold mentions (HubSpot) | 1 visible, 2 in the DOM |

**Visible length at 1440px (article height / non-empty visible lines):** HubSpot 3682px / 143 → 4097px / 183; Slack 2997px / 122 → 3354px / 150; Google Drive 3689px / 138 → 3558px / 150. HubSpot and Slack are longer: the path table, visible commands, "Done when" lines, For AI agents and HubSpot's extra backend step were added; collapsing Launch risks and tightening rows did not offset them.

**Not tested in this pass:** screen readers, real touch devices, other browsers, rate-limit screens. Nothing was deleted; one generated guide (Notion) was added.

