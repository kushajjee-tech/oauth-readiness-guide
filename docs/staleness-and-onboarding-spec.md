# Spec: Staleness checks, breadcrumbs and first-time tour

Save this file as `docs/staleness-and-onboarding-spec.md` in the repo.

## Prompt for Claude Code (paste as one line)

```
Read docs/staleness-and-onboarding-spec.md and implement it in the order of its "Build order" section; first inspect how guides, claims and sources are currently stored and tell me what you will change before editing; after each part run the app at localhost:3000, check the acceptance criteria for that part, and commit before moving on.
```

---

## Part A: Staleness checks

### Goal
Tell readers when a guide may be out of date, using no model tokens for routine checks. Detect changes by checking whether the exact source text behind each claim is still on the provider's page.

### Out of scope (do not build)
- Scheduled crawlers or cron jobs
- Page diffs, embeddings or similarity scores
- Automatic model re-verification of changed claims (a later phase)
- Automatic regeneration

### A1. Store a quote for every claim
At generation time, each claim that cites a source must store:

```ts
type Claim = {
  id: string;
  text: string;
  evidence: "tested" | "documented" | "inferred" | "unknown";
  sourceUrl?: string;        // official page the claim comes from
  quote?: string;            // exact sentence from that page, max 300 chars
  quoteFound?: boolean | null; // result of the last check; null = not checked or fetch failed
  topic?: "approval" | "general"; // approval = review, verification, partnership, marketplace rules
};
```

Rules:
- Update the generator prompt so the model returns the verbatim sentence it relied on for each documented claim.
- Validate at generation time: normalise the quote and the fetched page text (see A3), then check the quote is present. If it is not, downgrade the claim to `inferred` and drop the quote. This also catches invented quotes, which improves accuracy at no extra cost.
- Curated guides: add quotes where practical. Claims without a quote are covered by the age rule only.

### A2. Guide-level fields

```ts
type GuideFreshness = {
  generatedAt: string;
  reviewedAt?: string;       // curated guides
  lastCheckedAt?: string;    // last quote check
  checkInProgress?: boolean;
  freshness: "fresh" | "source-changed" | "expired" | "unchecked";
};
```

How `freshness` is decided, in priority order:
1. `source-changed`: any claim has `quoteFound === false`.
2. `expired`: the guide is older than 90 days since `reviewedAt` or `generatedAt`, or it has an `approval` claim older than 30 days.
3. `fresh`: checked within the last 7 days, all quotes found.
4. `unchecked`: otherwise.

### A3. The quote check
Put this in one module, for example `lib/freshness.ts`.

- `normalise(text)`: strip HTML to text, lowercase, collapse whitespace, turn curly quotes into straight quotes, and turn en and em dashes into hyphens.
- `checkGuide(slug)`:
  1. Group claims by `sourceUrl` and fetch each URL once. Use a 10-second timeout and at most 3 fetches at a time.
  2. HTTP 404 or 410: mark every claim from that source `quoteFound = false`.
  3. Network error, timeout or 5xx: set `quoteFound = null` and do NOT mark the guide stale. A failed fetch is not a changed page.
  4. Otherwise, set `quoteFound = normalise(page).includes(normalise(quote))`.
  5. Save `lastCheckedAt` and recompute `freshness`.

### A4. When checks run
- When someone opens a guide: if `lastCheckedAt` is older than 7 days and no check is running, start `checkGuide` in the background. Use `after()` from `next/server` if the Next.js version supports it; otherwise call a `POST /api/guides/[slug]/check` route from the client on mount. Never block the page render.
- A "Check now" button on the guide page, limited to one check per guide every 24 hours.
- No other triggers.

### A5. UI
- Header meta: "Checked 3 days ago" (or "Not checked yet"), next to the existing reviewed date.
- `source-changed` banner, above the readiness summary: "2 claims may be out of date. Their source pages changed after this guide was checked. [Refresh guide]". Link "2 claims" to the first affected claim.
- Affected claim: a small "Source changed" badge next to its evidence label, with a tooltip showing the source URL and the date it was last confirmed.
- `expired` banner: "This guide is over 90 days old. Approval rules may have changed. [Refresh guide]". For curated guides, show "Due for review" instead of a Refresh button.
- `fresh` and `unchecked`: no banner.
- Refresh guide reuses the existing regenerate flow and its rate limit.

### A6. Optional, only if time allows: "This is wrong" flag
- A flag icon on each claim opens a one-field form ("What's wrong?", optional).
- Store the report with guide slug, claim id and timestamp. Show "Reported" on the claim. One or more open reports set the guide's banner to "Readers reported a problem".

### Acceptance criteria for Part A
- [ ] A newly generated guide stores `sourceUrl` and `quote` for every documented claim, and every stored quote is present in its source page.
- [ ] A claim whose quote was not found at generation time is labelled Inferred.
- [ ] Editing a fixture source page to remove a quote, then clicking Check now, shows the banner and the "Source changed" badge on that claim only.
- [ ] Simulating a network timeout leaves the guide's freshness unchanged.
- [ ] Opening a guide checked within 7 days triggers no fetches.
- [ ] Unit tests cover `normalise`, quote matching, 404 handling and fetch-failure handling.

---

## Part B: Breadcrumbs

### Goal
Show people where they are and give them a one-click way back. Keep it to two levels: the site is shallow.

| Page | Breadcrumb |
| --- | --- |
| Home | none |
| Guide | Guides › Slack |
| Guide, still generating | Guides › Pendo (generating) |
| Generate | Guides › Generate a guide |

Rules:
- Render as `<nav aria-label="Breadcrumb">` with an ordered list. The current page is plain text with `aria-current="page"`; earlier items are links.
- If the user arrived from a filtered list, "Guides" links back to that filtered URL (for example `/?approval=none`). Pass it through a `from` query parameter or `sessionStorage`, not global state.
- Replace the existing "All guides" back link on the guide page with the breadcrumb, so there aren't two ways of saying the same thing.

### Acceptance criteria for Part B
- [ ] The breadcrumb appears on guide, generating and generate pages, and not on the home page.
- [ ] Going home › filter › guide › "Guides" returns to the same filtered list.
- [ ] Screen readers announce it as a breadcrumb navigation.

---

## Part C: First-time tour

### Goal
Explain how to read a guide in under 30 seconds the first time someone opens one, without getting in the way of returning users. Most people skip tours, so keep it to 4 steps and make it easy to dismiss.

### Behaviour
- Starts automatically only on the first guide page a visitor opens. Never on the home page.
- Stores `tourSeen = true` in `localStorage` after it finishes or is dismissed. Wrap storage access in try/catch.
- A "How to read this guide" link in the guide header replays it.
- Esc, the close button or clicking outside ends it. Next and Back buttons, plus a "1 of 4" counter.
- Build it as a small in-house component with a highlighted outline around the target element and an anchored popover. No tour library is needed for 4 steps.
- If a target element is missing (for example a guide with no agent steps), skip that step.
- Respect `prefers-reduced-motion`: no scrolling animation.

### Steps

| # | Target | Text |
| --- | --- | --- |
| 1 | Readiness summary (verdict, difficulty, time) | "Start here. This answers how hard it is and how long it takes, including any wait for the provider's approval." |
| 2 | Path chooser | "Pick what you're building. The steps below change to match: just your workspace, other workspaces, or a public listing." |
| 3 | First step's owner and evidence chips | "Each step says who does it (Agent, You or the Provider) and how we know: Tested, Documented, Inferred or Unknown." |
| 4 | Actions row (Copy link, Hand off) | "Share the whole guide or a single step, or create a hand-off note for a teammate." |

### Home page hint (not part of the tour)
One dismissible line under the search box, shown until dismissed: "Each guide shows how hard setup is, how long it takes, what could block you, and what an agent can do. Try Slack." "Slack" links to `/guides/slack`.

### Acceptance criteria for Part C
- [ ] The first guide visit in a fresh browser starts the tour; the second visit does not.
- [ ] "How to read this guide" replays it.
- [ ] The tour skips steps whose target is missing and never shows an empty popover.
- [ ] The tour works with keyboard only (Tab, Enter, Esc).
- [ ] Dismissing the home hint keeps it hidden after reload.

---

## Build order
1. A1 and A2: data shape and generator changes, including quote validation
2. A3 and A4: check module, triggers and tests
3. A5: UI for freshness
4. Part B: breadcrumbs
5. Part C: tour and home hint
6. A6: report flag, only if time allows
