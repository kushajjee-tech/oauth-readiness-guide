# Task: Implement the generated-guide UX improvements for OAuth Readiness Guide

You are working in this repo (the Next.js app served at http://localhost:3000). A UX audit has been done already, and its full findings are in the appendix at the bottom of this file. Your job is to **implement** them, verify there are no regressions, and report back. Don't redo the audit.

**Working principle: make the product simpler to understand, not less capable.**

---

## Hard constraints (do not violate)

1. **Preserve all 10 information categories and all their data**: Readiness, Time estimate, Prerequisites, Setup steps, Permissions and scopes, Approval requirements, Blockers and risks, Next action, Agent assessment, Sources. Change their prominence, grouping and default expanded state only. Every claim, label and source must stay reachable on the page, either visible or one click/keypress away.
2. **Do not touch** the OAuth research, generation and prompting, source verification, the official/unofficial classification, or the confidence (Verified/Inferred/Unknown) logic. This is a presentation-layer change only.
3. **Do not invent data.** The data model (as far as the audit could tell) has no `required` flag on scopes, no `severity` on blockers and no `phase` on steps. Do **not** fabricate these by parsing prose or hardcoding per-provider lists. If a field already exists, use it. If it doesn't, leave it out and list it under "Recommended schema follow-ups" in your report.
4. No new features beyond what's listed below. No new runtime dependencies.
5. Keep responsive desktop and mobile layouts, keyboard navigation and accessibility. Use native `<details>/<summary>` or an equivalent accessible disclosure with `aria-expanded`. Confidence must never be conveyed by colour alone: keep the text, or screen-reader-only text where it's visually reduced to an icon.
6. Don't turn the page into a card-heavy dashboard. Prefer whitespace, hierarchy and progressive disclosure.
7. Collapsed content must still be findable: in-page anchors (the ToC and "Why this rating"-type links) must open the relevant disclosure and scroll to it. Ctrl/Cmd+F won't search closed `<details>` content in every browser, so make sure the ToC covers every collapsed section.

---

## Step 0: Orient (keep it short; don't over-explore)

- Find: the guide page route(s) for curated (`/guides/[slug]`) and generated (`/generated/[id]`) guides, the shared guide component(s), the guide data types/schema, the confidence label component, the search component on the homepage, and the generate form.
- Check whether the data model has: a per-source `official` flag, a scope `required`/`optional` field, a blocker severity, step phases, and how "Optional" steps are represented (title prefix only?).
- Check what the generate API accepts (one string, or separate name + website?).
- Write a **short plan** (one bullet per change below, each with the file(s) it touches) to the chat, then proceed straight to implementation without waiting for approval. Stop and ask only if a change below would require violating a hard constraint.

---

## Changes to implement (in priority order)

### P0-1: Trust banner for weakly-sourced generated guides
- Show a prominent but calm warning banner directly under the guide header when the guide is AI-generated **and** (`verified count === 0` **or** no source is marked official). Use the existing counts and source flags; don't recompute confidence.
- Copy (adapt to the actual numbers): "No official documentation found. All {n} claims are inferred from third-party pages. Check them against the provider's docs before you build."
- Primary action: **"Regenerate with the provider's website"**, which links to the generate page with the app name pre-filled and focus on the website input (see P1-8). This must not trigger generation automatically.
- Never show the banner on curated guides.
- Accept: the existing Notion guide (`/generated/286f23b9-2b1b-4c03-9a8a-eda5db86085e`, if it still exists in your store) shows the banner. Slack, Google Drive and HubSpot don't.

### P0-2: Answer "what can block me?" above the fold
- At the bottom of the summary card, add one "Watch out" line: "{u} unknowns to check · {b} blockers & risks →". It links to the blockers section. Derive it only from existing counts and the Unknown status. Omit the unknowns part when u = 0.
- In the **Blockers and risks** section: order Unknown items first (stable order otherwise), show the first 3, and put the rest behind an accessible "Show all {b}" control.
- Accept: from the top of the Slack guide, a reader can see within one screen that there are unknowns and how many blockers exist, and reach them in one click.

### P1-3: Exception-based confidence labels
- **Verified**: reduce to a small muted ✓ icon next to the source chips, with visually hidden text "Verified". It must not be a coloured pill.
- **Inferred**: a compact amber text label (keep the current wording).
- **Unknown**: the most prominent treatment, e.g. "Unknown: check this" with an outlined style. Keep "No source: not established" visible.
- **One label per claim.** Remove the double pills ("Inferred estimate" + "Inferred", "Documented" + "Verified") by keeping the more specific one, and fix the contradiction where a value of "Unknown" also shows an "Inferred estimate" pill. Do this in rendering only: if the value's confidence is Unknown, show only the Unknown label.
- Keep the "How to read the labels" legend reachable from the summary.

### P1-4: Scannable setup steps
- Each step shows its number, its title and the **first sentence** of its body. The full body, sources and confidence go under a "Details" disclosure, collapsed by default.
- Steps whose title starts with "Optional" (or that have an existing optional flag) get a visible "Optional" tag and muted styling. Strip the redundant "Optional:" prefix from the displayed title only if the tag replaces it.
- Remove the redundant "Step N:" text where the number is already shown visually, but keep it for screen readers.
- Sentence-splitting must be safe: don't break on "e.g.", "api.slack.com" or URLs. If it's unsure, show the whole body.

### P1-5: Permissions as a compact table
- Replace the per-scope cards with a table: Scope (monospace) · What it allows · Sources, with the confidence label only when it isn't Verified.
- Above the table, show a one-line caption from existing data if the content says these are examples (e.g. "Examples from the provider's docs, not a required list"). Don't invent required/optional.
- On mobile, the table must reflow (stacked rows) or scroll horizontally with a visible affordance. No clipped text.

### P1-6: Remove duplication
- **Next action**: show it once, in the summary card, with its sources added there. The "Next action" ToC entry anchors to the summary. Keep section 08's data in that hero location, so it isn't lost, just not repeated.
- **Agent assessment**: the counts stay only in the summary strip. Turn section 09 into a collapsed "How this guide was made", containing what was researched, uncertainties and assumptions, the label legend and the "Documentation only, not tested in provider portal" note.
- **Time estimate reasoning and Readiness rationale**: the values stay in the summary cells. The reasoning text goes in a collapsed "Details" within those sections, which stay in the ToC. "Why this rating" and "What triggers review" must open and scroll to them.
- **Sources**: collapsed by default with a summary line "{n} sources · {k} official". Inline source chips stay on every claim and still link out.

### P1-7: Typo-tolerant search
- When search returns no curated match, check the curated names and domains for a close match (case-insensitive, edit distance ≤ 2 or a prefix match). Write a tiny local function; no library.
- If found, show "Did you mean **Slack**?" as the primary option, and keep "Generate a guide for '{query}'" as the secondary option.
- Accept: "slak", "hubspt" and "gogle drive" each suggest the right guide.

### P1-8: Generate form makes the website obvious
- Split into "App name" (required) and "Official website (recommended)", with helper text in the label area: "Lets us check sources against the provider's own domain, which is needed for Verified claims."
- **Don't change the API contract.** If the API takes one string, combine the two inputs on the client exactly the way the current single field would be interpreted (inspect the existing parsing first). If that can't be done without changing server logic, keep a single field and just make the website guidance prominent (a label plus example) instead.
- Support `?q=` prefill (existing) plus focusing the website field when coming from the P0-1 banner.

### P2 (only if quick and low-risk; skip otherwise and list as remaining)
- Mobile: replace the sticky side ToC with a "Jump to section" control at the top of the article.
- The search → generate page auto-focuses the website field.

---

## Target layout (top to bottom)

```
← All guides
[Logo] App · Curated|AI-generated · Reviewed date · domain ↗        [Copy link]
Description

[Trust banner — generated + weak sourcing only]

SUMMARY CARD
  Difficulty | Approval | Your setup time | Waiting on others   (one label each, only if not Verified)
  NEXT ACTION (text + sources)                    [See setup steps ↓]
  ⚑ Watch out: {u} unknowns to check · {b} blockers & risks →
  This guide: X verified · Y inferred · Z unknown · How to read the labels

Before you start        (prerequisites, compact list)
Setup steps             (title + first sentence; ▸ Details)
Permissions and scopes  (table)
Approval requirements   (verdict visible; triggers: first 3 + Show all)
Blockers and risks      (Unknowns first; first 3 + Show all)
▸ Readiness rationale / ▸ Time estimate details   (collapsed, anchor-openable)
▸ How this guide was made (agent assessment)
▸ Sources ({n} · {k} official)
```

---

## Step 2: Regression verification (required before you report done)

1. Run the project's **tests, typecheck, lint and production build** (find the scripts in package.json). All must pass. Fix anything you broke. If something was already failing before your change, show that with `git stash`, or by checking the failure is in untouched files, and report it.
2. With the dev server running, check **Slack, Google Drive and HubSpot** guides plus **at least one generated guide** (the Notion one above, or generate a fresh one with a website, e.g. "Notion" + "notion.so"; this uses 1 of the 5/hour quota).
3. For each guide, confirm: every claim from each of the 10 categories is still reachable (count claims before and after, by rendering both versions or reading the data), the anchors open the collapsed sections, keyboard-only navigation works (Tab through the disclosures, Enter/Space toggles them), and there's no console error from the app (hydration warnings with `bis_skin_checked` come from a browser extension, so ignore them).
4. Check **mobile at 390px** and desktop at about 1280px. No horizontal overflow (`document.documentElement.scrollWidth <= innerWidth`).
5. Measure the Slack guide's page height before and after at the same viewport width (`document.documentElement.scrollHeight`) and report both numbers.
6. Capture screenshots, if you have a way to (Playwright, if already installed). Don't add it as a dependency just for this.

---

## Final report format

1. Plan vs what was implemented (per change: done / partial / skipped + why).
2. Files changed.
3. Before → after: page height, and visible label count on the Slack guide.
4. Verification results (tests, typecheck, lint, build; per-guide checks; mobile/desktop).
5. Remaining issues and limitations.
6. **Recommended schema follow-ups** (e.g. `scope.required`, `blocker.severity`, `step.phase`, `step.optional`) and **out-of-scope risks**, especially: the generated Notion guide cited other AI-generated guide sites (vercel.app) and missed developers.notion.com. The research pipeline needs a source quality fix (prefer the provider's own domain, and deny-list aggregator/AI-generated guide sites).

Don't commit unless I ask. Leave the changes as a working-tree diff for me to review.

---
---

# APPENDIX: Full UX audit (round 1, 5 Dec 2026)

Reviewed live at localhost:3000, as a first-time developer. Covered: homepage, search (hit, miss, typo), Slack curated guide (in depth), the Google Drive and HubSpot cards, a Notion guide generated for real, error states for an empty submit and an unknown app, Copy link.

## TL;DR

1. **Every claim gets the same weight, so nothing stands out.** The Slack guide has 41 claims. Each one is its own card with a confidence pill and source chips, and the page is about 10,500 px tall (11–14 screens). 36 of the 41 are Verified, so the most common pill tells the reader almost nothing. Labels should flag the exceptions.
2. **The page follows the data model, not the developer's decisions.** Next action appears twice, the claim counts twice, and the HTTPS redirect three times. The reader has to rebuild "what do I do, what will stop me" from 10 sections that all look equally important.
3. **Generated guides can look trustworthy when they aren't (P0).** The Notion guide had 0 Verified, 20 Inferred and 5/5 unofficial sources (two of them AI-generated guide sites), yet looked almost the same as a curated guide.

## What works (keep)
- The value proposition is clear and specific.
- The summary card has the right building blocks, and the split between your own setup time and time spent waiting on others is a strong framing.
- Curated content is precise, cited and honest about gaps.
- The generation progress indicator, the empty-field validation and the "Not enough documentation found" error all work well.
- Copy link works, with feedback.
- The console hydration errors come from a browser extension, not the app.

## 2. Findings (prioritized)

| # | Page / journey | Current experience | User problem | Why it matters | Sev | Proposed improvement | Benchmark |
|---|---|---|---|---|---|---|---|
| 1 | Generated guide | Notion guide has 0 Verified and 5/5 unofficial sources, but its layout and tone are the same as curated guides. The warning sits in "Uncertainties" in section 09. | The developer acts on unverified, possibly AI-recycled instructions without realizing it. | The product's core promise is "every claim says how sure we are". A buried trust signal breaks that promise. | **P0** | A trust banner at the top when `verified == 0` or no source is official: "No official documentation found. Every claim is inferred from third-party pages." Include a primary action: **Regenerate with the provider's website** (field pre-filled with the app name). | Slack and WorkOS docs *are* the source of truth. We are not, so we have to say so loudly. |
| 2 | Guide → "Am I ready / what blocks me?" | No verdict. Blockers are 12 cards of equal weight that mix hard gates (10 active workspaces before Marketplace submission, HTTPS-only redirects, undistributed-app install error) with background facts (rate-limit tiers, privacy-policy contents). | The reader can't tell what will actually stop them. | This is the question the product exists to answer. | **P0** | Above the fold: a "Watch out" line showing Unknowns (the "check before relying" items) plus a count linking to the blockers. In the blockers section, list Unknowns first and show the first 3 items, with the rest behind "Show all 12". **No new severity is invented**, because the data has no severity field (see the limitations section). | Slack puts warnings as callouts *at the step where they apply* (scope-conflict admonition). |
| 3 | Guide-wide | A confidence pill on every claim. Double pills ("Inferred estimate" + "Inferred", "Documented" + "Verified"). In the Notion guide, "Unknown" sits next to an "Inferred estimate" pill, which contradicts it. | The labels become noise. The rare Unknown that matters looks like everything else. | Labels that are always present get ignored. | P1 | Exception-based labels: Verified becomes a small muted ✓ plus its source chips, with "Verified" kept as screen-reader text. Inferred becomes an amber text label. Unknown becomes the most prominent style ("Unknown, check this"). One label per claim. | None of the three benchmarks label sentences, because they are the authority. We need labels, but they should be sparse. |
| 4 | Setup steps | 9 steps in one flat list. Each is a paragraph of 40–70 words, and the action is buried (step 1 is a 55-word paragraph). Optional steps are marked only by "Optional:" in the title. | Hard to scan or follow while working in another tab. | Steps are what people actually do. | P1 | Title plus the first sentence visible, the rest under "Details" (native `<details>`, keyboard-accessible). Optional steps get a visible "Optional" tag and muted styling. Sources and confidence go in the details row. | Nango: short imperative step titles with 1–3 lines each, and deep detail moved to a linked guide. WorkOS: phases with sub-steps. |
| 5 | Permissions | 5 scope cards, each with "Example scope…", a pill and a source. Scopes that trigger enhanced Marketplace review (`channels:history`, `files:read`) are flagged only in body text. Notion lists "capabilities-based permissions" as if it were a scope. | Can't tell which scopes to request or which ones are risky. | Scopes are additive and can't be removed, so the cost of a mistake is high. | P1 | A compact table (scope · what it allows · confidence if not Verified · sources) instead of cards. A required vs optional split **is not possible honestly**, because the data doesn't distinguish them. Propose a data-model field as follow-up. | Slack's scope reference is a dense table, which is the convention developers expect. |
| 6 | Guide-wide | Duplication: Next action appears in the hero and as section 08 (identical text). Claim counts appear in the hero strip and section 09. Waiting time appears in the hero and section 02. The HTTPS redirect appears in prereqs, step 4 and blockers. | Rereading the same thing makes the page feel longer and noisier than it is. | Roughly 15–20% of the page height is repeated content. | P1 | Section 08's content (text plus sources) moves into the hero, and the ToC entry "Next action" anchors there. Counts stay only in the hero, and the "Agent assessment" detail (what was researched, uncertainties) becomes a collapsed "How this guide was made". | — |
| 7 | Search | A typo ("slak") returns no match and offers to **generate a guide for "slak"**. | The user wastes one of 5 generations per hour, or gets a junk guide. | It's the first interaction and it fails silently. | P1 | Lightweight fuzzy match against the 3 curated names and domains ("Did you mean Slack?"). No new dependency needed (edit distance ≤ 2). | — |
| 8 | Generate form | A single field labeled "App name or website". The hint that the website unlocks official-source checks is in small text below it. | Users type "Notion", which leads straight to the 0-Verified outcome in finding #1. | The form design directly causes the P0 trust problem. | P1 | Make the domain an explicit, optional-but-encouraged second input ("Official website, e.g. notion.so"). State its benefit in the label, not in small print. *Check: if the API takes one string, the two inputs can be joined client-side, with no backend change.* | — |
| 9 | Homepage cards | All 3 curated cards show the same "Medium · Approval: conditional" tags. | The tags don't help anyone choose. | Minor. | P2 | Leave as is for now. The tags will tell guides apart as the library grows. No change. | — |
| 10 | Search → generate | Clicking "Generate a guide for Notion" goes to a page where you click "Generate guide" again. | One extra click. | Minor. Confirming the step is defensible because generation is rate-limited. | P2 | Keep the confirm step but auto-focus the website field (ties into #8). | — |
| 11 | Sources | A 12-item list at the bottom plus chips on each claim. | Fine. Chips are accessible. | — | P2 | Collapse the list by default ("12 sources · 12 official"). Keep the chips. | Slack and Nango show only inline links. |
| 12 | Sharing | Copy link only. | Developers paste guides into tickets and LLM chats. | — | P2 / later | **Out of scope** (new feature): "Copy as Markdown". Nango, WorkOS and Slack all offer "Copy page / Copy as markdown". | All three |

---

## 3. Competitor benchmark

**Observed patterns** (what I saw on the live pages):

| | Nango (Slack integration + "register your own Slack OAuth app") | WorkOS (SSO guide) | Slack (Installing via OAuth) |
|---|---|---|---|
| Opening | A one-line purpose, then a **4-step Quickstart with an outcome promise** ("see data flow in 2 minutes") | **"Choose your integration approach"**: an A/B decision *before* any steps, then "What you'll build" | **"How it works: high-level overview"**, which says your app "only has to worry about three steps" |
| Prerequisites | Folded into step 1 (create an account) | "Before getting started": **2 bullets** | Inline |
| Steps | Short imperative titles, 1–3 lines each. Optional steps say "(Optional)" in the title. Ends with a "Next" step | **Numbered phases with sub-steps**, code per language | 3 numbered core steps, then advanced variants |
| Depth | Deep content moved to *separate* linked guides | A concept glossary as a compact table | Advanced paths (user-centric flow, appending scopes, enterprise) come *after* the core path. Errors at the end |
| Warnings | Info callout for the one key decision (managed app vs own) | Inline notes ("code valid for 10 minutes") | **Admonitions placed at the step where they bite** (scope conflict) |
| Sharing | Copy page | Copy page | Copy as markdown |

**Principles behind them:**
1. **Decision before procedure.** Show the fork that changes everything up front (WorkOS's A/B; for us that's "Do you need a Marketplace listing?").
2. **Short core path, depth on demand.** None of them put every detail at the same level.
3. **Warnings where they apply.** A separate list of 12 risks is the opposite of how all three handle it.
4. **Brevity in step titles.** You can follow along by reading only the titles.

**Recommendations (mine, adapted):** adopt 1–4. **Don't copy** their absence of confidence labels. Labels are our differentiator, but they should flag exceptions rather than decorate every sentence.

---

## 4. Proposed guide information architecture

### Before vs after

| Current (10 equal sections) | Proposed | Default state |
|---|---|---|
| Hero: 4 metric cells + Next action + counts | **Summary**: 4 cells (one label each, shown only if not Verified) + Next action with its sources + "Watch out" line (Unknowns + blocker count) | Visible |
| — | **Trust banner** (generated guides with no official sources) | Visible only when triggered |
| 01 Readiness | Folded into the Difficulty cell's "Why this rating" (anchor), with the full rationale under Details | Collapsed |
| 02 Time estimate | Values in the hero. Reasoning in **Details** | Collapsed |
| 03 Prerequisites | **Before you start**: compact list, conditional items tagged | Visible |
| 04 Setup steps | **Setup steps**: title + first sentence, details expandable, Optional tagged | Titles visible, details collapsed |
| 05 Permissions | **Permissions**: compact table | Visible |
| 06 Approval | **Approval & review**: verdict + triggers | Visible (verdict), triggers collapsed after 3 |
| 07 Blockers | **Blockers & risks**: Unknowns first, first 3 shown | Partly collapsed |
| 08 Next action | Merged into the hero (ToC link anchors there) | — |
| 09 Agent assessment | **How this guide was made**: researched, uncertainties, counts legend | Collapsed |
| 10 Sources | **Sources** (chips stay inline on every claim) | Collapsed |

All 10 categories and all of their data stay on the page. Only the prominence and the default expanded state change.

### Textual wireframe (desktop; mobile stacks the same order, ToC becomes a "Jump to" select)

```
← All guides
[S] Slack  · Curated · Reviewed 5 Dec 2026 · slack.com ↗          [Copy link]
Workplace messaging platform. Apps connect via Slack's OAuth v2 flow…

┌ (generated, no official sources only) ───────────────────────────────┐
│ ⚠ No official documentation found. All 20 claims are inferred from   │
│   third-party pages. [Regenerate with official website →]            │
└───────────────────────────────────────────────────────────────────────┘

┌ SUMMARY ─────────────────────────────────────────────────────────────┐
│ Difficulty      Approval        Your setup time     Waiting on others │
│ Medium ~Inferred Conditional    30–60 min ~Inferred Marketplace only: │
│ Why this rating  What triggers  (Slack-side + test) up to 10 business  │
│                  review                             days, then ≤10 wks│
│───────────────────────────────────────────────────────────────────────│
│ NEXT ACTION                                                           │
│ Create a Slack app in app settings… install to a test workspace…      │
│ S2 S6 S8                                     [See setup steps ↓]      │
│───────────────────────────────────────────────────────────────────────│
│ ⚑ Watch out: 2 unknowns to check · 12 blockers & risks →             │
└───────────────────────────────────────────────────────────────────────┘

Before you start
  ✓ A Slack workspace to develop in                       S2 S3
  ✓ HTTPS endpoint for the OAuth redirect                 S1
  ✓ Secure token storage                                  S2
  ✓ [Marketplace only] 10+ active workspaces, landing,… S7 S8
  ? Unknown — business/identity verification: not established

Setup steps
  1  Create the app in app settings
     Go to api.slack.com/apps → Create New App → Pick features.  ▸ Details
  2  Add bot token scopes                                        ▸ Details
  …
  9  Submit to the Slack Marketplace   [Optional]                ▸ Details

Permissions                (examples from the docs — not a required list)
  scope            what it allows                          sources
  chat:write       Send messages as your app               S4
  channels:history View messages in public channels…       S4 S7
  …

Approval & review   Conditional ✓
  Commercial distribution should go through Marketplace review…   S6 S12
  What triggers review (5)                                        ▸

Blockers & risks (12)
  ? Unknown — http://localhost as install Redirect URL…   S1 S11
  ✓ Marketplace requires 10+ active workspaces…          S8
  ✓ …
  [Show all 12]

▸ How this guide was made (36 verified · 3 inferred · 2 unknown)
▸ Sources (12, all official)
```

### Why this is better
- **The 6 questions get answered on the first screen.** Ready? (summary). What do I need? (Before you start starts right below). Steps? (titles, scannable). Permissions? (table). Blockers? (Watch out line + Unknowns first). Next? (hero).
- **Label signal goes up.** Because Verified is the quiet default, the 5 non-Verified claims on the Slack page become visible instead of being 5 among 41 pills.
- **Rough estimate:** with details collapsed by default, the page is about 40–50% shorter, with zero data removed.

---

## 5. Limitations and honest constraints

- **Required vs optional scopes, blocker severity and step phases are not in the data.** Showing them would mean inventing classifications, which conflicts with "don't alter research/confidence logic". I'll present what exists and recommend schema fields (`scope.required`, `blocker.severity`, `step.phase`) as a follow-up.
- **Mobile:** the Chrome window can't be resized below about 1,000 px wide here. During regression testing I'll check mobile by rendering pages in a 390 px iframe on the same origin.
- **Not yet reviewed in depth:** the Google Drive and HubSpot guide bodies (they share the same template, so the findings apply). These will be covered in regression testing.
- **Out of scope but important:** the generated Notion guide missed developers.notion.com entirely and cited other AI-generated guide sites. That calls for a fix in the research pipeline (a source allow/deny list, preferring the provider's own domain).
