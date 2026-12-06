# Validation notes

What was checked, how, and what is still uncertain. These notes use the same evidence levels as the app:
- **Documented**: an official page states it.
- **Tested**: an agent ran a command and recorded the answer.
- **Inferred**: an estimate or reading of the sources.
- **Unknown**: not established.

Pages were read on 5–6 December 2026. Providers change their docs, so the results are only as current as those dates.

## Apps validated

| App | Kind | What was checked |
|---|---|---|
| Google Drive | Curated | All 44 claims against the 8 official pages the guide cites (5 Dec). Key facts re-read on 6 Dec. One token-endpoint probe |
| Slack | Curated | 8 high-impact claims re-read against 6 official pages (6 Dec). Earlier fact checks of limits and review times. One token-endpoint probe |
| HubSpot | Curated | 8 high-impact claims re-read against 8 official pages (6 Dec). Earlier fact checks. Four token-endpoint probes |
| Calendly | Generated live, never seen before | The full live journey (below). 6 questions checked against 3 official pages. One token-endpoint probe |

### Official sources used

- **Google:**
  - `developers.google.com/workspace/guides/configure-oauth-consent`, `…/create-credentials`, `…/enable-apis`
  - `…/workspace/drive/api/guides/api-specific-auth`
  - `…/identity/protocols/oauth2/web-server`, plus the sensitive-scope, restricted-scope and policy-compliance pages under `…/oauth2/production-readiness/`
- **Slack:** `docs.slack.dev`
  - `authentication/installing-with-oauth`, `authentication/using-token-rotation`
  - `changelog/2025/05/29/rate-limit-changes-for-non-marketplace-apps`
  - `slack-marketplace/slack-marketplace-review-guide`, `slack-marketplace/slack-marketplace-app-guidelines-and-requirements`
  - `apis/web-api/rate-limits`
- **HubSpot:** `developers.hubspot.com/docs/…`
  - `create-an-app`, `authentication/overview`, `manage-apps-in-hubspot`, `oauth-quickstart-guide`
  - the legacy and latest `manage-oauth-tokens` references
  - `app-marketplace-listing-requirements`
  - plus `github.com/HubSpot/oauth-quickstart-nodejs`
- **Calendly:** `developer.calendly.com`
  - `docs/authentication/creating-an-oauth-app`, `docs/authentication/scopes`
  - `api-docs/calendly-o-auth/o-auth/post-oauth-refresh-token`

## What was tested or attempted

### Agent probes (Tested)

On 6 Dec 2026 an agent sent each provider's public token endpoint a request with a made-up client ID, secret and code, and recorded the real response. Each result appears in the guide as a Tested claim, with the command and output.

| Endpoint | Response | What it shows |
|---|---|---|
| HubSpot `api.hubspot.com/oauth/v3/token`, `api.hubapi.com/oauth/v3/token`, `api.hubspot.com/oauth/2026-09/token` | 400 `BAD_AUTH_CODE` on all three | HubSpot's pages disagree on the host. Both hosts, and the newer dated path, are live token endpoints |
| HubSpot, same request | 400 `BAD_AUTH_CODE`, not a client error | HubSpot checks the code before the client, so this error doesn't prove the client ID and secret are right |
| Slack `slack.com/api/oauth.v2.access` | HTTP 200, `{"ok":false,"error":"invalid_code"}` | Failures arrive inside a 200 response, so check `ok`, not the HTTP status. The pages read don't say this |
| Google `oauth2.googleapis.com/token` | 401 `invalid_client` ("The OAuth client was not found.") | Google checks the client first |
| Calendly `auth.calendly.com/oauth/token` | 400 "Missing required parameter: code_verifier." | The endpoint requires PKCE. The generated guide says so |

What this does **not** cover: no app was created in any provider portal, no real user authorized an app, and no review was submitted. Review times and approval rules are therefore Documented at best, never Tested.

### Live generation of an unfamiliar app (Calendly)

The test was run through the real UI against real Tavily, OpenAI and Supabase, using a production build (`next start`, where mock mode is ignored):

1. Searched `calendly.com` on the home page. There was no guide (`/guides/calendly` returned 404 before the test), so the app offered "Generate a guide".
2. The app moved to `/guides/calendly` and showed progress. Server logs show one Tavily search (5 results, 5 usable) and one OpenAI call (`gpt-5.4-mini`, 4,896 input and 3,194 output tokens). The guide was ready about 23 s after the request.
3. The stored row is `mock: false` and `status: ready`. It is listed because it passed the quality gate, carries the Generated badge, and shows on the home page.
4. Evidence:
   - Counts: 21 Documented, 2 Inferred, 11 Unknown.
   - All 4 sources are on `calendly.com`, so 0 Documented claims lack an official source, and no cited id is missing.
   - Each of the 8 steps has an owner (You or Agent).
5. Uncertainty is stated, not guessed. Approval, review time, the endpoints and token lifetime are Unknown, each with a "how to check" line.
6. The share URL opened in a fresh session (no cookies) returned 200 with the same guide.

Checked against Calendly's docs:
- **Correct:**
  - an OAuth app is created in Developer tools, which issues a client ID, a secret and a webhook signing key;
  - Sandbox and Production environments exist, and Calendly recommends a separate Production app;
  - scopes must be selected;
  - PKCE is required.
- **Approval Unknown is right:** the pages describe no review step.
- **Missed (research depth, not fabrication):**
  - the authorize and token endpoints (`auth.calendly.com/oauth/authorize`, `/oauth/token`);
  - the 2-hour access-token lifetime.

  These are documented but were marked Unknown, because the one search didn't retrieve those pages. The generated guide was left as the generator wrote it.

### Earlier live runs (5 Dec)

Live guides were generated for Notion (by website and by name), Craigslist, Slack (forced), Dropbox, Linear and a made-up name:
- The made-up name returned "Not enough documentation found" and saved nothing.
- Name-only Notion found no official pages, so it has no Documented claims, and the guide says so.
- Craigslist was marked "OAuth not established" (its API isn't OAuth).

## What was corrected

On 5 Dec, Google Drive: 9 of 44 claims were reworded.

Main corrections:
- long-term rather than "secure" refresh-token storage;
- Google recommends non-sensitive scopes, with `drive.file` as its example;
- the exception clause for restricted scopes was added;
- an unsupported sentence about "basic verification" was removed.

On 6 Dec, from this review:

| Guide | Claim | Correction |
|---|---|---|
| Slack | Check `state` after the redirect | Only "if you sent one", as the page says |
| Slack | 10 active workspaces needed to submit | Added: security and compliance partners using the Discovery API are exempt |
| Slack | Four rate-limit tiers | Added: some methods have a Special tier |
| HubSpot | Static token app: one standard account | Added: plus up to 10 developer test accounts; test accounts don't count toward the private-app limit |
| HubSpot | Token endpoint host was Inferred, because the pages disagree | Now Tested: both hosts answer (see probes) |

Also confirmed unchanged on 6 Dec:
- **Slack:** 10-minute code expiry; 12-hour rotated tokens; rotation can't be turned off; HTTPS Redirect URLs with no `#`; 1 request per minute and 15 objects for unlisted commercial apps; up to 10 business days, then 10 weeks for review.
- **HubSpot:** 25 installs before listing; 3 active installs needed to list; a 10-business-day first review; OAuth as the sole authorization method for listing; 30-minute access tokens.

## What remains uncertain

- **Slack:** whether `http://localhost` works as a Redirect URL. It isn't documented (the page says Redirect URLs must use HTTPS), so it stays Unknown.
- **Slack:** the guidelines page also calls apps with fewer than 10 active workspaces **and** fewer than 20 monthly active users "unsuitable". How that interacts with the 10-workspace submission rule isn't explained.
- **HubSpot:** the quickstart's redirect scheme. The create-an-app page says `https://localhost:3000/oauth-callback` in prose and `http://` in its JSON example. The guide tells you to use the scheme your server serves.
- **Waiting times:** all review times are the providers' stated maximums or typical figures, not observed durations. Hands-on time estimates are Inferred; no provider publishes one.
- **Model-assisted checks:** the documentation checks were done by model reviewers reading the cited pages, not by an independent human, so a person should spot-check them.
- **Calendly coverage:** only Calendly was checked among the generated guides. Others in the library (Notion, Linear, Dropbox) were checked only for evidence rules (official sources, valid ids), not claim by claim.
