# Validation notes

What was checked, how, what changed as a result, and what is still uncertain. The evidence levels are the same as in the app:

- **Tested**: an agent ran a command and recorded the provider's answer.
- **Documented**: an official page states it.
- **Inferred**: a reasonable reading of the sources, not stated by them.
- **Unknown**: not established; the guide says how to check.

Sources were read on 5–7 December 2026. Providers change their docs, so these results are only as current as those dates.

## Summary

- **The strongest evidence is 5 live endpoint probes.** They are reproducible, and they surfaced two things the docs don't make clear (Slack and HubSpot, below).
- **Curated guides:** Google Drive was checked claim by claim. Slack and HubSpot were checked on a sample of high-impact claims (about 1 in 6), not in full. 14 claims were changed. One had no source and was removed; the rest were missing a condition.
- **Generated guides:** only Calendly was checked against its docs. In that sample the generator left facts out rather than making them up: 11 of its 34 claims are Unknown, including two the docs do state. That is the main quality gap.
- **Not tested at all:** no OAuth app was created in a provider portal, no real user authorized an app, and no review was submitted. Review times are the providers' stated maximums, not observed waits.
- **Who checked:** AI reviewers reading the cited pages, plus a separate AI pass on 7 Dec over the highest-impact facts. No independent human has reviewed the guides yet; that is the next step before trusting them more widely.

## Coverage

| App | Kind | Claims in guide (Documented / Inferred / Unknown / Tested) | What was checked | Result |
|---|---|---|---|---|
| Google Drive | Curated | 46 (39 / 4 / 2 / 1) | Every claim (44 at the time) against the 8 official pages cited (5 Dec). Key facts re-read on 6 Dec. 1 probe | 9 claims reworded, including 1 removed as unsupported |
| Slack | Curated | 43 (36 / 4 / 2 / 1) | 8 high-impact claims against 6 official pages (6 Dec). 2 re-read again on 7 Dec. 1 probe | 3 claims gained a missing condition |
| HubSpot | Curated | 50 (43 / 3 / 2 / 2) | 8 high-impact claims against 8 official pages (6 Dec). 1 re-read again on 7 Dec. Probes of 3 token URLs | 1 condition added; 1 claim moved from Inferred to Tested |
| Calendly | Generated live, never seen before | 34 (21 / 2 / 11 / 0) | 6 questions against 3 official pages. 1 probe. Re-read on 7 Dec | No claim contradicted by the docs; 2 documented facts missed |
| Notion, Linear, Dropbox | Generated | Varies | Evidence rules only: official sources, valid source ids | Claims not checked |
| Asana | Generated | Varies | Not reviewed | Claims not checked |

"High-impact" means claims that change a developer's plan: approval, review time, install thresholds, rate limits on unlisted apps, token lifetime and redirect rules.

## Tested: endpoint probes (6 Dec)

An agent sent each provider's public token endpoint a request with a made-up client ID, secret and code, and recorded the real response. Each appears in its guide as a Tested claim, with the exact command and output, so anyone can rerun it.

| Endpoint | Response | What it shows |
|---|---|---|
| Slack `slack.com/api/oauth.v2.access` | HTTP 200, `{"ok":false,"error":"invalid_code"}` | Errors arrive inside a 200, so check `ok`, not the status code. The pages we read don't say this |
| HubSpot `api.hubspot.com/oauth/v3/token`, `api.hubapi.com/oauth/v3/token`, `api.hubspot.com/oauth/2026-09/token` | 400 `BAD_AUTH_CODE` on all three | HubSpot's pages disagree on the host. All three are live token endpoints |
| Google `oauth2.googleapis.com/token` | 401 `invalid_client` ("The OAuth client was not found.") | Google rejected the client before looking at the code |
| Calendly `auth.calendly.com/oauth/token` | 400 "Missing required parameter: code_verifier." | The code exchange needs a PKCE verifier |

Two readings are inferred from a single probe each, not documented. HubSpot appears to check the code before the client, so a `BAD_AUTH_CODE` doesn't prove your client ID and secret are right. Google appears to check the client first.

What probes can't show: that a full authorization flow works, or anything about review and approval.

## Live generation of an unfamiliar app (Calendly)

Run through the real UI against real Tavily, OpenAI and Supabase, on a production build (`next start`, where mock mode is off):

1. Searched `calendly.com` on the home page. `/guides/calendly` returned 404 beforehand, so the app offered "Generate a guide".
2. The app moved to `/guides/calendly` and showed progress. Server logs show one Tavily search (5 results, all usable) and one OpenAI call (`gpt-5.4-mini`, 4,896 input and 3,194 output tokens). The guide was ready about 23 s after the request.
3. The saved guide is real output (`mock: false`), passed the quality gate, carries the Generated badge and is listed on the home page.
4. Evidence: 21 Documented, 2 Inferred, 11 Unknown. All 4 cited sources are on `calendly.com`, and every cited id maps to a retrieved page. Each of the 8 steps has an owner (You or Agent).
5. The share URL opened in a fresh session (no cookies) and showed the same guide.

Checked against Calendly's docs:

- **Correct:** an OAuth app is created in Developer tools, which issues a client ID, a secret and a webhook signing key; Sandbox and Production environments exist, and a separate Production app is recommended; scopes must be selected; the code exchange needs a PKCE verifier.
- **Approval marked Unknown:** the pages read describe no review step. Unknown is the honest label: silence in three pages doesn't prove there is no review.
- **Missed:** the token endpoint (`auth.calendly.com/oauth/token`) and the 2-hour access-token lifetime. Calendly documents both (confirmed again on 7 Dec), but the single search didn't retrieve that page, so the guide marks them Unknown. The guide was left as generated, to show real output.

Only 6 questions were checked. The other Documented claims were checked for an official source, not for accuracy.

### Earlier live runs (5 Dec)

Guides were generated for Notion (once by website, once by name), Craigslist, Slack (bypassing the curated guide), Dropbox, Linear and a made-up name:

- The made-up name returned "Not enough documentation found" and saved nothing.
- Notion by name found no official pages, so it has no Documented claims and says so. By website it did.
- Craigslist was marked "OAuth not established" (its API isn't OAuth).

## What was corrected

**Google Drive (5 Dec):** 9 of 44 claims reworded. The main ones:

- One sentence about "basic verification" had no support in the cited pages and was removed.
- "Store refresh tokens securely" became long-term storage, which is what the page says.
- Google recommends non-sensitive scopes, with `drive.file` as its example.
- The exception clause for restricted scopes was added.

**Slack and HubSpot (6 Dec):**

| Guide | Claim | Change |
|---|---|---|
| Slack | Check `state` after the redirect | Only "if you sent one", as the page says |
| Slack | 10 active workspaces needed to submit to the Marketplace | Added: security and compliance partners using the Discovery API are exempt |
| Slack | Four rate-limit tiers | Added: some methods have a Special tier |
| HubSpot | A static-token app works in one standard account | Added: plus up to 10 developer test accounts, which don't count toward the private-app limit |
| HubSpot | Token endpoint host was Inferred, because the pages disagree | Now Tested: all three URLs answer (see probes) |

**Re-confirmed, unchanged:**

- **Slack (6–7 Dec):** codes expire in 10 minutes; rotated tokens last 12 hours and rotation can't be turned off; Redirect URLs must be HTTPS with no `#`. Unlisted, commercially distributed apps are limited to 1 request per minute and 15 objects on `conversations.history` and `conversations.replies`. This applies to new apps and new installs since 29 May 2025; internal apps and existing installs keep the higher limits. Marketplace submission needs 10 workspaces active in the past 28 days. Preliminary review takes up to 10 business days, then functional review up to 10 weeks (6 weeks for resubmissions).
- **HubSpot (6–7 Dec):** a Marketplace app is capped at 25 installs until listed. Listing needs 3 active installs: unique production accounts, unaffiliated with you, with OAuth activity in the past 30 days. OAuth must be the only authorization method. Initial review takes up to 10 business days, and the whole process up to 60 days after feedback. Access tokens last 30 minutes. (The 7 Dec re-read used a cached copy of the listing page dated 27 Oct; the 6 Dec read was live.)

## What this changed in the product

1. **Docs miss things only testing finds.** Slack's errors inside a 200 and HubSpot's conflicting hosts came from probes, not reading. This is why "Tested" is a separate label that only an agent run can earn; the model writing a guide can't assign it.
2. **The generator's failure mode is omission, not invention** (in the sample checked). So uncertain answers stay Unknown with a "how to check" line instead of a guess, and a guide without Documented answers on difficulty, approval and requirements is unlisted.
3. **Hand-written guides need the same rules.** A curated guide carried an unsupported sentence, so curated claims get no exemption from sourcing.
4. **Install thresholds drive timelines more than review queues.** Slack needs 10 active workspaces before you can even submit, and HubSpot needs 3 unaffiliated active installs before listing. You need real customers before approval can start. The guides show these thresholds next to the review time for this reason.
5. **Name-only input pulls third-party pages.** The input asks for the website, which narrows research to the official domain.

## What remains uncertain

- **Generated guides are the weak point.** One search per guide misses documented facts (Calendly: 11 of 34 claims Unknown, 2 of them documented). Only Calendly was checked claim by claim; Notion, Linear and Dropbox were checked for evidence rules only, and Asana not at all.
- **The checks were done by AI.** Model reviewers read the cited pages. A human should spot-check before these guides are relied on.
- **Time estimates:** review times are providers' stated maximums or typical figures, not observed waits. Hands-on setup time is Inferred; no provider publishes one.
- **Slack:** whether `http://localhost` works as a Redirect URL. The docs say Redirect URLs must be HTTPS, and it wasn't tested, so it stays Unknown.
- **Slack:** the guidelines also call apps with fewer than 10 active workspaces and fewer than 20 monthly active users "unsuitable". How that interacts with the 10-workspace submission rule isn't explained.
- **HubSpot:** the quickstart's redirect scheme. The create-an-app page says `https://localhost:3000/oauth-callback` in prose and `http://` in its JSON example. The guide tells you to use the scheme your server serves.
