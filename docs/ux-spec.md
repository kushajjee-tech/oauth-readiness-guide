# OAuth Readiness Guide — Final UX Spec

Dec 6, 2026 · @Kushaj Agarwal

## Summary

Treat every guide, curated or generated, as a permanent page in one shared library. That one change fixes reuse, sharing and scale together. The biggest gap against the brief is not the library, though. It is that the app says "Nothing was tested or registered for you · You do every step", while the brief asks agents to attempt the setup and show where the developer takes over.

Five decisions:

1. **Persist every generated guide.** It gets a permanent URL from the moment generation starts. A second request for the same app opens the saved guide instead of running the research again.
2. **One library, labelled by trust.** Curated and generated guides sit in the same list, with badges showing how far to trust them. They are not split into separate lists.
3. **Split "Verified" into Tested and Documented.** Tested means an agent actually did it. Documented means the official docs say so. The brief asks for exactly this split.
4. **Mark who does each step: Agent, You or Provider.** This answers "what can an agent do for me" for each step, not only in a footnote.
5. **Make sharing do the explaining.** Each guide gets a link preview that shows its verdict, deep links to each step, copy as Markdown for agents, and a handoff note for teammates.

For the take-home, filtering for hundreds of guides is the lowest-value item: reviewers will see 4–6 guides. A search box plus three filter chips is enough. Spend the time on items 3 and 4.

## Current state and gaps

The guide page is already strong: a readiness summary, a path chooser, "Done when" checks per step, claim labels and sources. The gaps are in the library around it and in agent involvement.

| Brief asks for | Today | Gap |
| --- | --- | --- |
| How easy or hard setup is | Difficulty badge, with a "Why" link | None. Add a one-line verdict above the badges. |
| Time and effort, including waiting for approval | Hands-on time and provider wait, shown separately | Hard to add up. Show hands-on time and waiting time on one bar. |
| Requirements and nuances | "Before you start" and "Could block you" sections | None. Keep as is. |
| What an agent can do, and where you take over | "Nothing was tested… You do every step" | **Main gap.** No agent attempt and no handoff points. |
| Clear about tested vs sourced vs uncertain | Verified, Inferred and Unknown labels | Verified mixes "the docs say so" with "we tried it". |
| Easy to share and use by many people | Copy link only | No link preview, no step links, no agent-readable version, no handoff. |
| Live generation for unlisted apps | /generate creates a guide | Generated guides are not saved or listed. Each one is lost after use. |

Generating 5 guides per person per hour is a sensible limit. Today, though, it also caps how fast the library can grow, because generated guides are thrown away. Once they are saved, the limit only applies to apps nobody has generated yet.

## What comparable products do

None of these products answers "how long until my own OAuth app is ready, and what can an agent do for me". Each solves one piece we can borrow. That gap is also our positioning.

| Product | Pattern worth borrowing | What it lacks for our user |
| --- | --- | --- |
| [Nango](https://docs.nango.dev/integrations/all/slack), per-provider page | An access-requirements table near the top (paid dev account, paid test account, partnership, app review, security audit), each with a status and a note. "Edit this page" links on the setup guide and on the API gotchas section. | No time estimate. No approval wait. Steps are written for Nango's callback, not for your own app. |
| [Nango](https://nango.dev/blog/how-to-build-ai-agent-integrations-using-the-nango-management-mcp), agent flow | A coding agent creates the integration from a prompt. The same prompt works for any of the 900+ APIs in its catalog. | The agent works on Nango's side. Registering your app with the provider is still manual. |
| [Composio](https://docs.composio.dev/docs/authentication/programmatic-auth-configs) | Managed OAuth apps for quick testing. Bring your own credentials for production. Two separate paths. | It hides the provider's setup instead of explaining it. |
| [Pipedream](https://pipedream.com/apps) catalog | 3,220 apps. Each card shows an auth-type badge (OAuth or API key) plus counts of actions and triggers. | Cards show what exists, not how hard it is to set up. |
| [Mintlify](https://www.mintlify.com/docs/ai/contextual-menu) docs pages | A page menu: copy as Markdown, view as Markdown, open in ChatGPT or Claude. | Generic docs tooling with no readiness data. |
| [Salesforce developer docs](https://developer.salesforce.com/blogs/2026/11/bring-salesforce-developer-docs-into-your-ai-tools) | The same actions in one row under the page title, plus a link to llms.txt. | Generic docs tooling. |

What to take from them:

- **From Nango:** a requirements table at a glance, with one status per row. We already have "Provider approval: Conditional". Extend it to rows for developer account, sandbox, HTTPS callback, app review and security audit.
- **From Composio:** name the fast path and the production path as separate routes. Our path chooser already does this. Label it "Try it today" vs "Ship to customers".
- **From Pipedream:** put two or three decision facts on each catalog card, not a description. Difficulty, total time to ready and approval are worth more than a sentence about what Slack is.
- **From Mintlify and Salesforce:** an actions row under the guide title. Copy link, Copy as Markdown, Open in Claude, and Hand off.
- **Where we go further:** an agent attempts the setup and reports what it actually did. None of the benchmarks shows this on a per-step basis.

## Guide library: saving generated guides

Every generated guide is saved to a shared library under a permanent URL, `/guides/pendo`. The URL exists as soon as generation starts. One person pays the research cost once, and everyone after them gets the guide instantly.

**Rules**

- **One guide per app.** The key is the official domain, which is more reliable than the name: `pendo.io` becomes `pendo`. Generating an app that already has a guide opens that guide. It shows the date it was generated and a Regenerate button, which counts toward the hourly limit.
- **Visible while generating.** The page shows live progress, so the person can close the tab and return later. A shared link to a guide still generating shows the same progress page.
- **Listed only if it passes a quality gate.** To appear in the library, a guide needs official-domain sources and at least one Documented claim on each of the four questions. A guide that fails is still reachable by its link, marked "Unlisted – low confidence". This keeps junk or misspelled apps out of the library without losing them.
- **Checked for staleness.** A guide not reviewed for 90 days shows "May be out of date" and a Refresh button. Providers change approval rules, so a date on the page is not enough.
- **Every version kept.** A regenerated guide is a new version. Shared links show the latest version, plus a notice when the version has changed since the link was created.

**Trust levels shown on every card and guide**

| Badge | Meaning | How it gets this badge |
| --- | --- | --- |
| Curated | A person reviewed it against the official docs | Hand-written, or a generated guide that was reviewed and promoted |
| Agent-tested | An agent completed at least the first steps in a real sandbox | Generation included a setup attempt that succeeded |
| Generated | Researched from public docs only | Passed the quality gate, no setup attempt |
| Unlisted | Low confidence | Failed the quality gate; reachable by link only |

Don't open a public library to anonymous generation without these labels. An AI-generated guide that looks curated and is wrong costs a developer days. The badge is how you avoid that.

The flow below shows how a request becomes a listed guide.

&#91;embedded content: guide lifecycle · request to listed or stale\]

Only a guide that passes the quality gate appears in the library. Stale guides go back through generation, not around it.

## Browsing and filtering hundreds of guides

Filter on what a developer is deciding, not on product categories alone. People don't arrive asking for "a CRM". They arrive asking "which of these can I ship this week?"

**One box for search and generation.** Typing in the home search box shows matching guides. The last result is always "Generate a guide for '…'". This removes the separate /generate page and the choice users have to make before they search. A result that is still generating shows a spinner chip.

**Filters, in priority order** (build only the first three for the take-home):

| Filter | Values | Why it earns its place |
| --- | --- | --- |
| Provider approval | None · Conditional · Required | The biggest driver of time to launch |
| Time to ready | Same day · Within a week · Weeks or more | Answers "can I ship this sprint?" |
| Trust | Curated · Agent-tested · Generated | Lets cautious users hide unreviewed guides |
| Category | CRM · Messaging · Files and storage · Analytics · Dev tools · Productivity | Useful once there are 30+ guides |
| Agent can do | Most steps · Some steps · None | Differentiator once agent attempts are in place |
| OAuth type | Authorization code · PKCE · Client credentials · No OAuth | For specialists, so keep it under "More filters" |

**Behaviour**

- Filters and sort live in the URL, for example `/?approval=none&time=same-day`. A filtered view is then a shareable list such as "CRMs with no review".
- Sort by: Most viewed (default) · Fastest to ready · Recently updated · A–Z.
- Cards switch to a dense table view with one row per app and a column for each decision fact. This lets people compare 20 apps by scanning.
- Each card shows three facts: difficulty, total time to ready (hands-on plus waiting) and approval. Remove the description sentence from the card; it is on the guide page.
- Empty filter result: "No guides match. Clear Approval to see 4 more", not a blank page.

**Later, only if usage shows demand:** comparing two or three apps side by side, saving a stack of apps, and tags generated from the provider's own categories.

## Guide page layout

The first screen should answer all four questions without scrolling. Everything below it is for the person actually doing the setup.

**Top to bottom**

1. **Header and actions row.** App name, trust badge and last-checked date. Below the title: Copy link · Copy as Markdown · Open in Claude · Hand off.
2. **Verdict sentence.** One plain sentence that combines all four answers, for example: "Working in your own workspace in about an hour. Other workspaces: an afternoon. Marketplace: weeks, gated by 10 active installs." This is the line people paste into Slack.
3. **Time bar.** One horizontal bar per path. A solid segment shows your hands-on time. A hatched segment shows waiting on the provider. It answers "time and effort, including waiting" at a glance, which two separate figures don't.
4. **Requirements table** (borrowed from Nango). Developer account · Sandbox or test tenant · HTTPS callback · App review · Security audit · Paid plan. Each row is Not needed, Needed or Only for some paths, with a one-line note.
5. **Who does what.** A count of steps by owner (Agent 4 · You 3 · Provider 1) and the first handoff point: "The agent stops at step 3. You sign in and approve the install."
6. **Path chooser** (already built). Rename the paths to the user's goal: Try it in my workspace · Let other teams install it · List it publicly. The chosen path filters the steps.
7. **Steps.** Each step shows an owner chip (Agent, You or Provider), an evidence label, a "Done when" check (already built), a copy-link anchor and a checkbox. Steps run by an agent show what the agent did: the command, response or screenshot, with a timestamp.
8. **Could block you and launch risks** (already built).
9. **How we know.** Counts of claims by evidence label, the sources, and what was not tested and why.

**Evidence labels.** Use four labels, defined once in a legend. Today's Verified label becomes Tested or Documented.

| Label | Means | Example |
| --- | --- | --- |
| Tested | An agent did it and saw the result | The token exchange returned an access token on a given date |
| Documented | The official docs state it, with a link | "The code expires after ten minutes" |
| Inferred | Reasoned from the docs or similar providers, not stated | The 2–4 hour hands-on estimate |
| Unknown | Couldn't confirm; includes how to check | Whether a localhost redirect URL works |

An honest "Agent: 0 steps" is acceptable for some providers. A page that silently says "you do every step" is not, because it reads as the agent never trying. When the agent can't do a step, say why: it needs your login, it needs a payment method, or the provider requires a human to agree to terms.

The example below shows the owner lanes for Slack's own-workspace path.

&#91;embedded content: proposed owner lanes · Slack own-workspace path\]

This split is a proposal to validate with a real agent run. The agent prepares and verifies; the highlighted steps are the ones that need your login or approval.

## Sharing and use by many people

A shared guide is usually read first in Slack, a ticket or an agent's context, not on our site. Design for that first read, then for the team working through the setup together.

| Feature | What it does | Effort | Priority |
| --- | --- | --- | --- |
| Link preview image | A preview generated for each guide shows the verdict, difficulty, time bar and approval. Slack, Linear and email previews answer the question before anyone clicks. | Small (Next.js `opengraph-image`) | Now |
| Links to each step and section | `/guides/slack#step-4` with a copy-link icon on hover. "Stuck on step 4" becomes a link. | Small | Now |
| Copy as Markdown and `.md` route | `/guides/slack.md` returns clean Markdown with the evidence labels kept. Agents and wikis can use it directly. | Small | Now |
| Open in Claude or ChatGPT | Opens a chat with the guide as context and a starting prompt: "Help me do step 1 for my app." | Small | Now |
| Hand-off note | Writes a short Slack-ready summary: app, path, verdict, steps done, the blocking step, and who needs to act ("Needs: Slack workspace admin"). | Medium | Now |
| Progress checklist | Step checkboxes saved in the browser. Optionally, a progress link that encodes the ticked steps in the URL so a teammate opens the same state. | Medium | Next |
| Role chips on steps | "Needs: workspace admin" or "Needs: billing owner". Real setups stall waiting on the person who owns the provider account. | Small | Next |
| `llms.txt` and an index of all guides | Lets an agent find the right guide without scraping the site. | Small | Next |
| Print and PDF view | For security and procurement reviews | Small | Later |
| Report a problem on a claim | A flag on each claim feeds the review queue and builds trust over time. | Medium | Later |
| Team workspaces and accounts | Shared progress, assignments, notifications | Large | Not for the take-home |

The hand-off note is the highest-leverage new item. It turns a guide into the message a developer would otherwise write by hand. It also makes the agent and human handoff visible to the whole team. Draft of the output:

```markdown
**Slack OAuth – Other workspaces path** (Generated · checked 5 Dec 2026)
Verdict: about an afternoon hands-on, no provider review for this path.
Done: steps 1–3 (agent did 1–2, I approved the install)
Blocked: step 4 needs an HTTPS redirect URL – need a tunnel or staging URL
Needs: someone with workspace admin to approve installs
Guide: oauth-readiness.app/guides/slack#step-4
```

## Making it easier to understand

The live generation flow is the demo moment. Make the agent's work visible as it happens, instead of a spinner followed by a finished page.

**Generation flow**

1. **Confirm the app.** After the name is entered, show the detected official domain and logo: "Pendo – pendo.io. Right app?" This one click prevents most wrong-app guides.
2. **Show live stages.** Finding official docs → Reading pages (7 of 12) → Trying the setup in a sandbox → Checking claims → Writing the guide. Each stage shows what it found as it goes: "Found: app review required for public apps".
3. **Fill the page in order.** The verdict and requirements appear first, then the steps. The user can start reading before generation finishes.
4. **Let the user leave.** "This takes about 2 minutes. You can close this tab; the guide will be at /guides/pendo."
5. **Treat "no OAuth" as a real answer.** If the provider offers only API keys, or no public API, the guide says so and shows what is available. It is not an error page.

**Help without clutter**

- **Glossary tooltips** on first use of a term on each page: redirect URI, scope, PKCE, sensitive scope, refresh token. These are one-line definitions, so experienced developers can ignore them.
- **Legend shown once.** Evidence and owner chips explain themselves on hover. A "What do these labels mean?" link sits in How we know, instead of a label explained on every claim.
- **First visit.** A dismissible line under the search: "Each guide tells you how hard, how long, what could block you, and what an agent can do. Try Slack."
- **Keyboard.** `/` focuses search and `j`/`k` move between steps. Cheap to add, and developers notice it.

**Wording**

- Plain verbs over status labels: "Waiting on Slack: up to 10 business days", not "Approval: Conditional".
- Keep "Done when". It is the best piece of microcopy in the current build.
- Write unknowns as next actions: "Not documented. To check, try http://localhost; if it fails, use a tunnel". Not just "Unknown".

## Build plan and success criteria

Ship the "Now" list in about two working days, then test it with two developers before any more polish. Showing reviewers 4–6 varied guides plus one live generation is worth more than a filter system nobody will use.

**Now (take-home)**

- [ ] Save generated guides; URL created at start; dedupe by domain; Regenerate button
- [ ] Home list shows curated and generated guides with trust badges; one box for search and generation
- [ ] Split Verified into Tested and Documented; owner chip on every step; "Who does what" summary
- [ ] At least one agent setup attempt per guide, recorded as Tested evidence on the steps it reached
- [ ] Verdict sentence and time bar on the guide page
- [ ] Actions row: Copy link, Copy as Markdown (`.md` route), Open in Claude, Hand off
- [ ] Link preview image for each guide; copy-link anchors on steps
- [ ] Live generation stages that fill the page in order
- [ ] Library of 4–6 varied guides, for example: one easy (no review), one with a review gate (Google sensitive scopes), one with a partnership gate, one generated live in the demo, one with no OAuth

**Next:** filters for approval, time and trust stored in the URL; progress checklist; role chips; `llms.txt`.

**Later:** comparing apps, claim reports and a review queue, version differences, team workspaces.

**Data to store for each guide** (SQLite or Postgres; a JSON file is enough for the demo):

```ts
type Guide = {
  slug: string;            // from the official domain
  domain: string;
  status: "generating" | "ready" | "failed";
  trust: "curated" | "agent-tested" | "generated" | "unlisted";
  version: number;
  generatedAt: string; reviewedAt?: string;
  summary: { verdict: string; difficulty: "easy" | "medium" | "hard";
             handsOnHours: [number, number]; waitDays?: [number, number];
             approval: "none" | "conditional" | "required" };
  category?: string;
  steps: { id: string; owner: "agent" | "you" | "provider";
           evidence: "tested" | "documented" | "inferred" | "unknown";
           agentRun?: { at: string; output: string } }[];
  claimCounts: Record<"tested" | "documented" | "inferred" | "unknown", number>;
  sources: { url: string; official: boolean }[];
  views: number;
};
```

**Success criteria**

| Measure | Target | How to check |
| --- | --- | --- |
| Four questions answered from the first screen | 4 of 5 developers answer all four within 60 s | A 10-minute hallway test with a link and no explanation |
| Shared link understood without a click | The preview alone states difficulty, time and approval | Paste a guide link into Slack |
| Repeat request is instant | Under 1 s for an app already generated | Generate Pendo twice |
| Claims are honest | Every Tested claim has an agent run record | Check against the stored data |
| Hand-off works | A teammate continues from the note without asking a question | One real handoff |

Open question: which providers allow an agent to complete the first steps without a human login? This decides how many guides can earn Agent-tested. Try one provider with an app manifest or API-based app creation first.
