# Final Lean UX Requirements: OAuth Integration Readiness Advisor

**Status:** implemented on 2026-12-05 (local only, not deployed). **Source of truth:** `docs/prd.md` (the take-home assignment). This document changes how a guide is *presented*. It does not change the guide data, the generation pipeline, evidence rules, rate limits or storage.

---

## 1. Product objective and core user problem

A developer building an AI agent needs to connect users' third-party apps through OAuth. Before investing engineering time they need to know what it will take. Today the answer is spread across provider docs, dashboards and review policies.

**Objective:** a developer searches for an app and, within 30–60 seconds, can answer:

1. Can I integrate it through OAuth?
2. How hard is the setup?
3. How much hands-on work is it for me?
4. How long might I wait on the provider (review, verification)?
5. Does the provider need to approve my app, and when?
6. What do I need before I start?
7. What exactly do I do next?
8. What could block my launch?
9. What did the research verify, and what is left to me?

We are building a **readiness advisor**, not a documentation reader. The page communicates decisions and actions first; the evidence sits one click away.

## 2. Target user and job to be done

**User:** an AI-agent developer or integration engineer evaluating a third-party app.

**Job:** "Before I commit to integrating App X, tell me whether it is feasible, what it will cost me in effort and waiting, what could stop me, and what to do first, and show me how sure you are."

## 3. Principles and non-goals

**Principles**

1. **Answer first, evidence second.** The top panel answers the nine questions. Everything else supports it.
2. **One idea per line.** Primary lists show one lead sentence per item. The full text and its sources open on demand, never truncated or deleted.
3. **Quiet when certain, loud when not.** Verified is a small tick. Inferred and Unknown are labelled words. Source links live with the full text.
4. **Never blend effort and waiting.** Hands-on time and provider waiting are separate values with separate evidence.
5. **Research gaps are not blockers.** A claim that says "the docs don't say" is an open question, shown with the evidence, never as a risk.
6. **The developer does the work.** The guide says plainly that nothing was registered, submitted or tested on their behalf.
7. **No invention.** No provider fact, time, source or completed action appears that is not in the guide data.

**Non-goals (unchanged from the PRD §6):** real OAuth registration, submissions, credential storage, accounts, editing, version history, analytics. Also not in this pass: new data fields produced by the model, per-step "expected outcome" text (the data does not hold it, so it would be invented), screenshots, changes to the prompt or research.

## 4. Information architecture

```
/                         Search + curated cards + "Generate a guide" path
/generate                 Name (+ optional website) form → progress → guide or error
/guides/<slug>            Curated guide
/generated/<id>           Generated guide (shareable, persisted)
```

**Guide page (one column, no side navigation):**

| # | Block | Visible by default | Purpose |
|---|---|---|---|
| 0 | Header | yes | App name, Curated/AI-generated, date, website, OAuth support, Copy link |
| 1 | Readiness panel | yes | The answers: difficulty, hands-on time, provider waiting, approval, approval verdict, next action, top 3 launch risks, what the agent did |
| 2 | Before you start | yes | Provider-specific prerequisites for getting it working |
| 3 | Action plan | yes (build steps); collapsed (public-launch steps) | Ordered checklist the developer performs |
| 4 | Launch risks | top 3 + "Show N more" | Real blockers, each tagged with when it applies |
| 5 | Reference | collapsed rows | Approval details, permissions and scopes, why this difficulty and time |
| 6 | Evidence | summary visible; lists collapsed | What was researched, verified, inferred, unknown, tested; open questions; sources |

All ten PRD sections remain on the page: Readiness Overview (1), Time Estimate (1, reasoning in 5), Prerequisites (2), Setup Steps (3), Permissions & Scopes (5), Approval Requirements (1 + 5), Potential Blockers (1 + 4), Next Action (1), Agent Assessment (1 + 6), Sources (6).

## 5. User journeys

**A. Existing guide (target: under 30 seconds to the answer)**
1. Land on `/`. The heading asks "Which app do you want to connect?" with the search box focused below it.
2. Type "sla". The card list filters in place to Slack.
3. Press Enter (single result) or click the card. `/guides/slack` opens.
4. Read the readiness panel: difficulty, hands-on time, provider waiting, approval verdict, next action, top risks. No scrolling at 1440×900 to reach the next action.
5. Optionally scan "Before you start" and the action plan; open any step for its full text and source.
6. Copy link to share.

**B. Unfamiliar app (target: one form, about 10–30 seconds of waiting)**
1. Type "Linear" on `/`. No curated match: the panel says "No guide for “Linear” yet" with **Generate a guide for “Linear”** (or "Did you mean …?" for near-misses).
2. `/generate?q=Linear` opens with the name filled in and an optional **Website** field ("Adding it limits research to that site and usually gives more Verified answers").
3. Submit. The button disables, a status shows "Researching Linear's documentation… 12s" with the honest note that one search and one writing step run on the server. No fake stage ticks.
4. Success: redirect to `/generated/<id>?new=1`, banner "Your guide is ready. Copy the link to come back; generated guides are not listed in the directory."
5. Failure: plain error with what happened and what to do (retry, add a website, wait for the rate limit), and a Retry button where retrying can help.

## 6. Screen-by-screen requirements

### 6.1 Homepage `/`

| Element | Content | Notes |
|---|---|---|
| H1 | **Which app do you want to connect?** | |
| Sub | "See how hard its OAuth setup is, how long you might wait on the provider, and what to do first." | One sentence. |
| Search | Label "Find an app"; placeholder "Search by name or website, e.g. Slack or drive.google.com" | Filters in the browser, no request. Enter opens a single match, a did-you-mean match, or the generate page. |
| Status line | "3 curated guides" / "1 of 3 apps match “sl”" / "No curated guide matches “x”" | `role=status`. |
| Cards | Monogram, name, 2-line description, "Medium effort", "30–60 minutes hands-on", "Reviewed 5 Dec 2026" | Whole card is a link. No "Curated" badge on each card (every card is curated; the section says so). |
| No match | "No guide for “X” yet" + one sentence + primary **Generate a guide for “X”** (or **Did you mean Slack?** + secondary generate link) | Never a dead end. |
| Footer link | "Not listed? Generate a guide" | |

**Removed:** the Verified/Inferred/Unknown legend above the search (moved to the guide's Evidence block, where it is needed).

### 6.2 Generate `/generate`

Unchanged behaviour (it already meets the bar): two fields, field-attributed errors, honest elapsed-time progress, curated-match redirect, retry. Heading "Generate a guide"; intro trimmed to one sentence: "For apps outside the library. We research public documentation and label every answer Verified, Inferred or Unknown."

### 6.3 Guide page

> **Superseded in part by §15** (path-first template, 2026-12-06): the readiness panel, action-plan steps, launch risks and evidence rows below are as amended there.

**Header**
- "← All guides"
- H1 app name with monogram; **Copy link** on the right (feedback "Link copied").
- Meta line: `Curated` or `AI-generated` · `Reviewed 5 Dec 2026` / `Generated 5 Dec 2026` · `slack.com ↗` · `OAuth supported` (plain text with no tick, because on generated guides it can rest on third-party pages)
- The app description is removed from the guide header (it is on the card and adds a paragraph before the answer).
- Banners, only when they apply: OAuth support not established; mock data; new guide; no official sources (trust banner).

**1. Readiness panel** (one bordered panel, `id=summary`)

| Row | Label | Value | Evidence |
|---|---|---|---|
| Facts (4 cells; 2×2 below 640px) | **Difficulty** | Easy / Medium / Hard badge | mark if not Verified; link "Why" → reference |
| | **Your hands-on time** | the range, short form ("30–60 minutes"); the bracketed scope below in small text ("Slack-side setup and a test install") | "Estimate" mark when inferred; "Unknown" when not documented |
| | **Waiting on the provider** | the range as written | mark; "Not documented" when Unknown |
| | **Provider approval** | Required / Not needed / Conditional / Unknown badge | mark if not Verified; no second mark when the value is itself Unknown |
| Verdict | — | Curated: the one-line verdict ("Own workspace or unlisted distribution: no review described · Marketplace listing …"). Generated: the approval summary's first sentence, max 2 lines. | link "Approval details →" |
| Next action | **Do this next** | full next-action text | confidence mark always; a quiet "Sources" toggle holds its source links |
| Risks | **Could block your launch** | up to 3 real risks, one sentence each (the curated watch-out line where one exists), each linking to its full text; "All N risks →" when there are more than 3. 0 risks + open questions: "No blockers found. N open questions →" (N = research-gap blockers + research-gap prerequisites). 0 of both: "No blockers found in the documentation reviewed." | mark if not Verified |
| Agent line | — | "Researched 12 pages (12 official) · Nothing was tested or registered for you · You do every step · How we know" | links to Evidence |

Source chips are not shown in the panel (except behind the next action's "Sources" toggle); every value's sources are one click away in Reference or Evidence. A time value with a bracketed scope shows the short range large and the bracket below it in small text, so nothing is dropped.

**2. Before you start** (`id=prerequisites`)
- Intro: none (the heading says it).
- One item per build-phase prerequisite that is a real requirement. If none remain, the section says "The documentation reviewed confirms no specific prerequisites" and links to "Not confirmed", so the section never disappears. Item = lead sentence + mark if not Verified + "Details" disclosure holding the rest of the text and its source links.
- Prerequisites that are research gaps (Unknown with no source) move to Evidence → "Not confirmed".
- Release-phase prerequisites move into the action plan's "Before public launch" group.

**3. Action plan** (`id=setup`)
- One line under the heading: "You do these steps in your own accounts. Nothing was done for you."
- **Get it working** (build steps, or all steps when the guide has no phases): numbered; each = title (bold) + lead sentence + mark if not Verified + "Details" disclosure (rest + sources). Optional steps keep their "Optional" badge.
- **Before public launch** (release steps and release prerequisites): one collapsed disclosure, summary "Before public launch · N steps", hint "Only if people outside your own or test accounts will install it." Numbering continues from the first group.

**4. Launch risks** (`id=blockers`)
- Real risks only (research gaps are excluded).
- Each item: warning icon, lead sentence (a curated item with a watch-out line leads with it; its full text is in Details), a tag for when it applies ("Public launch" for release, "While building" for build, none when untagged), mark if not Verified, "Details" disclosure with the rest + sources.
- First 3 visible; "Show N more" for the rest.
- With no risks: "No blockers found in the documentation reviewed."

**5. Reference** (`id=reference`, rows of collapsed disclosures)
- **Approval details** (`id=approval`): approval badge, full summary, "What triggers review" list.
- **Permissions and scopes (N)** (`id=scopes`): the scope table (first 5, "Show all"), with the "Example scopes" caption when applicable.
- **Why this difficulty and time** (`id=readiness`, `id=time` inside): rationale, hands-on and waiting reasoning in full with sources.

**6. Evidence** (`id=evidence`, heading "How we know")
- Visible summary (3 facts): "**Researched** N pages, M official" · "**Claims** X Verified · Y Inferred · Z Unknown" · "**Tested** Nothing. Documentation only; you register, configure and submit everything yourself."
- **Not confirmed by the docs (N)** (`id=open-questions`, collapsed unless linked): research-gap blockers and prerequisites (N counts these, matching the summary link), then "Notes from the research" (the agent's listed uncertainties).
- **How this guide was made** (`id=assessment`, collapsed): label legend, what was researched, testing statement.
- **Sources (N · M official)** (`id=sources`, collapsed): numbered list, official/not-official tag, date line.

### 6.4 States

| State | Behaviour |
|---|---|
| Loading a guide | Route skeleton (existing `loading.tsx`). |
| Generating | Disabled button, `role=status` elapsed timer, honest copy; no stage ticks. |
| Curated match on generate | "Slack already has a curated guide" with open link and "Generate anyway". |
| Invalid input | Field-level message under the field, focus moves to it. |
| Insufficient evidence (422) | "We couldn't find enough documentation about X" + "Add its website and try again". Nothing saved. |
| Research or model failure (502/504) | Plain message + Retry. |
| Rate limited (429) | States the limit and when to retry. No retry button for the daily cap. |
| Not configured (503) | Says generation is unavailable; curated guides still work. |
| Unknown guide id | Real 404 page with link home. |
| OAuth not established | Warning note in header; guide still renders. |
| No official sources | Trust banner with "Add the official website and regenerate". |

## 7. Exact labels

| Old | New |
|---|---|
| Your setup time | Your hands-on time |
| Waiting on others | Waiting on the provider |
| Approval (row) | Provider approval (cell) + verdict line |
| Next action | Do this next |
| Watch out | Could block your launch |
| Setup steps | Action plan |
| 1 · Get it working / 2 · Let others install it | Get it working / Before public launch |
| Blockers and risks | Launch risks |
| Open questions | Not confirmed by the docs |
| Details & sources / How this guide was made | How we know (+ How this guide was made, Sources) |
| On this page (sidebar) | removed |
| Expand all | removed (each item has its own Details) |

## 8. Search and generation behaviour

Unchanged from the shipped implementation: client-side search over name, aliases and domains; Enter opens a single match; near-miss suggestion by edit distance; generate link carries the term (`/generate?q=`); website prefill when the term looks like a domain; POST `/api/generate` `{input, website?, force?}`; curated short-circuit; rate limit before any paid call; one Tavily + one OpenAI call; verification; persistence; redirect with `?new=1`.

## 9. Guide interaction behaviour

- Native `<details>` for every disclosure: keyboard operable, content stays in the DOM (searchable with Ctrl/Cmd+F after opening, readable by screen readers).
- In-page links (`#blocker-3`, `#approval`, `#open-questions`, `#evidence`) open every collapsed ancestor and scroll to the target, which flashes briefly (reduced-motion respected).
- Copy link copies the canonical URL and announces "Link copied".
- Layout: single column, max width ~48rem for reading; panel facts 4 across ≥640px, 2×2 below.

## 10. Evidence, confidence and transparency

- Every claim keeps its Verified / Inferred / Unknown label: Verified as a tick with the accessible name "Verified", Inferred and Unknown as words. Inferred time estimates read "Estimate".
- Every claim's sources stay reachable from that claim's Details (or from the Reference/Evidence rows for summary values) and in the full source list.
- Verified requires an official source (enforced by the schema and the pipeline; unchanged).
- The page always says nothing was tested or registered.
- Generated guides with no official source show the trust banner.
- Research gaps are shown under "Not confirmed by the docs", not as risks.

## 11. Error and edge cases

- Every list in the data is non-empty; an all-Unknown section still renders its items.
- A guide whose risks are all gaps shows "No blockers found. N open questions →".
- A time range of "Unknown" shows "Not documented".
- Long app names and unbroken strings wrap (`overflow-wrap:anywhere`).
- Steps titled "Optional: …" show an Optional badge.
- A guide without phases shows a single "Get it working" list and no "Before public launch" group.

## 12. Acceptance criteria

1. At 1440×900, the "Do this next" box is fully visible without scrolling on Slack, Google Drive and HubSpot.
2. At 390×844, the top of "Do this next" is visible without scrolling on Slack.
3. The four facts, approval verdict, next action and up to 3 risks appear in one panel; effort and waiting are separate cells.
4. No source chips appear in the readiness panel; every claim's sources are reachable in at most one click.
5. Every claim in the guide data appears in the page HTML (lead and rest), including all ten PRD categories.
6. Research gaps never appear under "Could block your launch" or "Launch risks".
7. Each blocker shows when it applies when the data says so.
8. The page states that nothing was tested or registered.
9. Homepage: heading "Which app do you want to connect?", search, 3 cards with effort and hands-on time; no legend.
10. Search with no match offers a generate action carrying the term.
11. Tests, typecheck, lint and production build pass.

## 13. What was removed, simplified or moved

| Item | Change | Why |
|---|---|---|
| "On this page" sidebar | Removed | Page is short; it repeated headings. |
| Expand all | Removed | Per-item Details is enough. |
| Source chips on every line | Moved into each item's Details | Visual noise; sources stay one click away. |
| App description on guide page | Removed (kept on cards) | Paragraph before the answer. |
| Homepage legend | Moved to Evidence | Not needed before choosing an app. |
| "Curated" badge per card | Removed | Every card is curated. |
| Research-gap prerequisites and blockers | Moved to "Not confirmed by the docs" | They are not requirements or risks. |
| Public-launch steps and prerequisites | Collapsed group | Not needed to get it working. |
| Approval and scopes sections | Collapsed reference rows | The verdict and badge answer the question in the panel. |
| Difficulty rationale, time reasoning | Reference row | Supporting detail. |
| Trust line repeating the testing statement and label legend | One agent line + Evidence block | Said once. |

Nothing was deleted from the data, and no claim is truncated: every lead/rest pair is on the page.

## 14. Assumptions and limitations

- **Who acts:** every step is the developer's; the agent only researched. The page says this once instead of tagging each step.
- **Expected outcome per step and "what you can do about it" per blocker** are not in the data. Where a claim already says it, it is shown; otherwise nothing is invented. Adding these fields to generation would need a prompt change (out of scope).
- **Phase tags** exist only on curated guides; generated guides show one list.
- **Benchmarks:** Nango (Google Drive page), WorkOS (Google OAuth), Auth0 (custom OAuth2 connection) were read on 2026-12-05; Nango's Slack page returned 404 and Pipedream returned 503. Patterns used: prerequisites before steps, one action per numbered step, gotchas and approval as separate callouts, optional/launch work after the core path, official docs linked from the step.

---

## 15. Path-first template (2026-12-06)

Supersedes the parts of §6.3 it names. Curated guides must meet every rule marked **[build]**; `curatedGuideIssues` in `lib/guide-schema.ts` fails the build otherwise. Generated guides are asked to meet them (`lib/generation/prompt.ts` rules 10–22) and are cleaned by the server, but a generated guide that misses one is still shown.

**Readiness panel**
- Four cells (2×2 under 640px). "Your hands-on time" has a defined meaning, shown on hover and in Reference: from zero to a first successful API call with a user-authorized token in a test account, including running a sample OAuth backend. The "Estimate" badge is gone; the confidence mark says it.
- "Waiting on the provider" may show one line above the range: "First: {threshold}" (e.g. installs needed before review). Only the waiting cell shows a threshold.
- **Choose your path** table (`id=paths`), replacing the verdict line: Who will install / Setting / Review / Steps, 2–3 rows, exactly one marked "Recommended start" **[build]**. Each review cell is a claim with its mark. An optional path note sits under the table. Rows stack under 640px.
- **Do this next**: mark and source chips inline.
- **Could block you**: up to 3 items with severity "blocker", those on the recommended path first, then agent notes marked blocker. Unknowns never appear here.

**Before you start**: inputs only (accounts, roles, a place to run the backend). An Unknown prerequisite shows inline as a dashed "Unknown · … · How to check: …" callout.

**Action plan**
- Each step: title, the full instruction (≤3 sentences), visible code (≤15 lines a block, ≤4 blocks, copy button, scrolls sideways), any Unknown callouts, then "Done when: {outcome}" **[build]** with a "Why and edge cases" toggle holding notes, details-only code and sources.
- A step that applies to some paths only carries a tag such as "Other workspaces only" **[build]**; its path ids must exist **[build]**.
- "Before public launch" stays collapsed.

**For AI agents** (`id=agents`): up to 3 notes for builders whose users act through an agent (token reach, scope behaviour, rate or quota limits).

**Launch risks**: one collapsed row "N risks · x while building · y at public launch". Every risk has a phase and a severity (blocker, delay, note) and is never Unknown **[build]**; severity "note" moves to Reference → "Other notes".

**Reference**: Approval details lead with a "Path → review" list. The scope table's third column is **Review impact** (none, sensitive review, enhanced review, restricted + assessment, tier-limited), required on every curated scope **[build]**.

**How we know**: "Not confirmed by the docs (N)" lists every Unknown with where it sits and **How to check** (required on curated Unknowns **[build]**; generated ones fall back to a default line). "How this guide was made" shows claim counts and a Researched / Tested grid; the "Notes from the research" and "What was researched" blocks are removed.

**Content rules (all guides)**: one home per fact (a threshold appears once in the panel, once in its own reference row at most); no generic OAuth teaching; where official sources disagree, an Inferred default plus a one-line alternative; no dangling dependencies (if a step needs a running backend, a step starts one).

## Worked example: Slack (actual guide data)

**Header:** Slack · Curated · Reviewed 5 Dec 2026 · slack.com

**Readiness panel**

| Cell | Shown | Evidence in data |
|---|---|---|
| Difficulty | **Medium** · Inferred | Author judgement citing S1, S2, S6, S8 |
| Your hands-on time | **30–60 minutes** · "Slack-side setup and a test install" · Estimate | Inferred from S2; excludes building your redirect handler |
| Waiting on the provider | **Marketplace listing only: up to 10 business days, then up to 10 weeks** · ✓ | Verified, S8 (review guide) |
| Provider approval | **Conditional** · ✓ | Verified summary, S6 and S12 |

Verdict: "Own workspace or unlisted distribution: no review described · Marketplace listing (expected for commercial apps): review, after 10 active workspaces".

Do this next (✓, S2, S6, S8): "Create a Slack app in app settings (api.slack.com/apps, Create New App, Pick features), add the bot scopes you need, and install it to a test workspace to get a token. Then decide whether you need a Marketplace listing: …"

Could block your launch:
1. Marketplace submission requires the app to be installed on 10 or more active workspaces, and tested on those workspaces. ✓
2. Sandbox workspaces don't count toward the 10 active workspaces. ✓
3. By default a new app can only be installed in its associated workspace. ✓

All 12 risks → (all 12 Slack blockers cite a source, so none is a research gap. The one Unknown blocker, about localhost redirect URLs, cites S1 and S11 and stays a risk).

Agent line: "Researched 12 pages (12 official) · Nothing was tested or registered for you · You do every step · How we know"

**Before you start (3):** a Slack workspace to develop in; an HTTPS server endpoint for the redirect; a secure place to keep the token. (The Marketplace prerequisite moves to "Before public launch"; "Business or identity verification: none of the Slack pages reviewed state…" is Unknown with no source, so it moves to "Not confirmed".)

**Action plan:** Get it working, steps 1–7 (create the app, add bot scopes, install to your workspace, configure an HTTPS redirect URL, send users to the authorize URL, exchange the code, store tokens). Before public launch · 2 steps (activate public distribution; optional Marketplace submission) plus the Marketplace prerequisite.

**Launch risks:** 12 items (3 shown, "Show 9 more"), each tagged "Public launch" or "While building" from the curated phase tags (the rate-limit tier item has no tag).

**Reference:** Approval details (summary + 5 triggers), Permissions and scopes (5 example scopes), Why this difficulty and time.

**How we know:** "12 pages, 12 official" · "36 Verified · 3 Inferred · 2 Unknown" · "Nothing. You register, configure and submit everything yourself." · Not confirmed by the docs (1: business verification) plus the agent's research notes · Sources (12 · 12 official).
