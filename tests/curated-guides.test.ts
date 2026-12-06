import { describe, expect, it } from "vitest";
import googleDriveJson from "@/content/guides/google-drive.json";
import hubspotJson from "@/content/guides/hubspot.json";
import slackJson from "@/content/guides/slack.json";
import {
  CuratedGuideError,
  createCuratedLibrary,
  getCuratedGuide,
  hostMatchesDomain,
  listCuratedGuides,
  matchCuratedApp,
  parseCuratedGuide,
} from "@/lib/curated";
import { TESTING_STATEMENT, allClaims, countClaims, type Guide } from "@/lib/guide-schema";

const copy = (json: unknown): Guide => structuredClone(json) as Guide;

function parseError(slug: string, data: unknown): string {
  try {
    parseCuratedGuide(slug, data);
    return "";
  } catch (error) {
    expect(error).toBeInstanceOf(CuratedGuideError);
    return (error as Error).message;
  }
}

/** Claims that cite a source whose URL contains `urlPart`. */
function citing(guide: Guide, urlPart: string) {
  const ids = guide.sources.filter((s) => s.url.includes(urlPart)).map((s) => s.id);
  return allClaims(guide).filter((c) => c.sourceIds.some((id) => ids.includes(id)));
}

const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

/* ------------------------ checks shared by both guides ---------------------- */

describe.each([
  ["google-drive", "Google Drive", googleDriveJson, ["google.com"]],
  ["hubspot", "HubSpot", hubspotJson, ["hubspot.com"]],
])("curated guide %s", (slug, name, json, officialDomains) => {
  const entry = getCuratedGuide(slug)!;
  const guide = entry.guide;

  it("is registered, curated and valid", () => {
    expect(entry.slug).toBe(slug);
    expect(guide.app.name).toBe(name);
    expect(guide.kind).toBe("curated");
    expect(guide.oauthSupport).toBe("supported");
    expect(parseCuratedGuide(slug, json).app.name).toBe(name);
  });

  it("registers the expected official domains", () => {
    expect(guide.app.officialDomains).toEqual(officialDomains);
  });

  it("has all 10 sections populated", () => {
    expect(guide.readiness.difficulty).toBeTruthy();
    expect(guide.readiness.rationale.text).toBeTruthy();
    expect(guide.timeEstimate.activeSetup.range).toBeTruthy();
    expect(guide.timeEstimate.externalWaiting.range).toBeTruthy();
    expect(guide.prerequisites.length).toBeGreaterThan(0);
    expect(guide.setupSteps.length).toBeGreaterThan(0);
    expect(guide.scopes.length).toBeGreaterThan(0);
    expect(guide.approval.summary.text).toBeTruthy();
    expect(guide.approval.triggers.length).toBeGreaterThan(0);
    expect(guide.blockers.length).toBeGreaterThan(0);
    expect(guide.nextAction.text).toBeTruthy();
    expect(guide.agentAssessment.researched.length).toBeGreaterThan(0);
    expect(guide.sources.length).toBeGreaterThan(0);
  });

  it("has sequential setup steps starting at 1", () => {
    expect(guide.setupSteps.map((s) => s.order)).toEqual(guide.setupSteps.map((_, i) => i + 1));
  });

  it("carries the testing statement, a review date and no generation metadata", () => {
    expect(guide.agentAssessment.testingStatement).toBe(TESTING_STATEMENT);
    expect(guide.meta.lastReviewedAt).toBe("2026-12-05");
    expect(guide.meta).toMatchObject({ generatedAt: null, model: null, mock: false });
  });

  it("stored claim counts equal the actual counts, and every count is positive for Verified", () => {
    expect({ tested: 0, ...guide.agentAssessment.counts }).toEqual(countClaims(guide));
    expect(guide.agentAssessment.counts.verified).toBeGreaterThan(0);
  });

  it("uses unique https sources, flagged official exactly when they are on an official domain", () => {
    const urls = guide.sources.map((s) => s.url);
    expect(new Set(urls).size).toBe(urls.length);
    for (const source of guide.sources) {
      const url = new URL(source.url);
      expect(url.protocol).toBe("https:");
      expect(source.isOfficial).toBe(guide.app.officialDomains.some((d) => hostMatchesDomain(url.hostname, d)));
    }
    // Almost all evidence is official; a non-official page (a provider's sample repo) is never the only support for a Verified claim.
    expect(guide.sources.filter((s) => !s.isOfficial).length).toBeLessThanOrEqual(1);
  });

  it("cites every listed source at least once", () => {
    const cited = new Set(allClaims(guide).flatMap((c) => c.sourceIds));
    expect(guide.sources.filter((s) => !cited.has(s.id)).map((s) => s.id)).toEqual([]);
  });

  it("never labels a claim Verified without a cited official source", () => {
    const official = new Set(guide.sources.filter((s) => s.isOfficial).map((s) => s.id));
    for (const claim of allClaims(guide).filter((c) => c.confidence === "verified")) {
      expect(claim.sourceIds.some((id) => official.has(id))).toBe(true);
    }
  });

  it("has no empty or placeholder claim text", () => {
    // Path-table review cells are deliberately terse ("None described."); every other claim is a full sentence.
    const pathReviews = new Set((guide.paths ?? []).map((p) => p.review));
    for (const claim of allClaims(guide)) {
      expect(claim.text.trim().length).toBeGreaterThan(pathReviews.has(claim) ? 3 : 20);
      expect(claim.text).not.toMatch(/TODO|TBD|lorem|\.\.\./i);
    }
  });

  it("is honest about what is not documented", () => {
    // Neither provider publishes a setup time, so it is inferred, never documented.
    expect(guide.timeEstimate.activeSetup.basis).toBe("inferred");
    expect(guide.timeEstimate.activeSetup.claim.confidence).toBe("inferred");
    // Review timelines are published, so they are documented and Verified.
    expect(guide.timeEstimate.externalWaiting.basis).toBe("documented");
    expect(guide.timeEstimate.externalWaiting.claim.confidence).toBe("verified");
    // The difficulty rating is a judgment, not a documented fact.
    expect(guide.readiness.rationale.confidence).toBe("inferred");
    // Documentation gaps are explicit Unknown claims with no invented sources.
    expect(allClaims(guide).filter((c) => c.confidence === "unknown").length).toBeGreaterThan(0);
    expect(guide.agentAssessment.uncertainties.length).toBeGreaterThan(0);
  });

  it("describes approval as conditional on how the app is distributed", () => {
    expect(guide.approval.required).toBe("conditional");
  });
});

/* ---------------------------- Google Drive content -------------------------- */

describe("Google Drive guide content", () => {
  const guide = getCuratedGuide("google-drive")!.guide;

  it("cites Google's own documentation and help pages", () => {
    const paths = guide.sources.map((s) => new URL(s.url).hostname);
    expect(new Set(paths)).toEqual(new Set(["developers.google.com", "support.google.com"]));
  });

  it("lists Drive scopes by full URL with the sensitivity Google documents", () => {
    const byScope = new Map(guide.scopes.map((s) => [s.scope, s.purpose]));
    for (const scope of byScope.keys()) {
      expect(scope).toMatch(/^https:\/\/www\.googleapis\.com\/auth\/drive/);
    }
    const base = "https://www.googleapis.com/auth/";
    expect(byScope.get(base + "drive.file")?.text).toMatch(/^Non-sensitive/);
    expect(byScope.get(base + "drive.appdata")?.text).toMatch(/^Non-sensitive/);
    expect(byScope.get(base + "drive.apps.readonly")?.text).toMatch(/^Sensitive/);
    expect(byScope.get(base + "drive")?.text).toMatch(/^Restricted/);
    expect(byScope.get(base + "drive.readonly")?.text).toMatch(/^Restricted/);
    expect(byScope.get(base + "drive.metadata.readonly")?.text).toMatch(/^Restricted/);
    for (const purpose of byScope.values()) expect(purpose.confidence).toBe("verified");
  });

  it("states the documented review timelines as Verified from the two verification pages", () => {
    const claim = guide.timeEstimate.externalWaiting.claim;
    expect(claim.text).toContain("10 days");
    expect(claim.text).toContain("several weeks");
    expect(claim.confidence).toBe("verified");
    const cited = guide.sources.filter((s) => claim.sourceIds.includes(s.id)).map((s) => s.url);
    expect(cited.some((u) => u.endsWith("/sensitive-scope-verification"))).toBe(true);
    expect(cited.some((u) => u.endsWith("/restricted-scope-verification"))).toBe(true);
  });

  it("states the restricted-scope security assessment as Verified from the restricted-scope page", () => {
    const claim = citing(guide, "restricted-scope-verification").find(
      (c) => c.confidence === "verified" && c.text.includes("security assessment"),
    );
    expect(claim).toBeDefined();
    expect(allClaims(guide).some((c) => c.text.includes("every 12 months"))).toBe(true);
  });

  it("states the Testing limits and Drive API billing as Verified, each from the page that says so", () => {
    const urls = (c: { sourceIds: string[] }) => guide.sources.filter((s) => c.sourceIds.includes(s.id)).map((s) => s.url);
    const seven = allClaims(guide).find((c) => /7 days after consent/.test(c.text) && /100/.test(c.text));
    expect(seven?.confidence).toBe("verified");
    expect(urls(seven!)).toContain("https://support.google.com/cloud/answer/15549945");
    const billing = allClaims(guide).find((c) => /Standard tier/.test(c.text) && /April 1, 2027/.test(c.text));
    expect(billing?.confidence).toBe("verified");
    expect(urls(billing!)).toContain("https://developers.google.com/workspace/drive/api/guides/limits");
  });

  it("still marks undocumented figures Unknown, at the step they affect, with how to check", () => {
    const unknown = allClaims(guide).filter((c) => c.confidence === "unknown");
    expect(unknown.some((c) => /security assessment/.test(c.text) && /cost/.test(c.text))).toBe(true);
    for (const c of unknown) expect(c.howToCheck?.length).toBeGreaterThan(10);
    expect(guide.blockers.some((b) => b.confidence === "unknown")).toBe(false);
  });

  it("keeps the exact-match redirect URI rule and localhost allowance Verified from the web server page", () => {
    const web = guide.sources.find((s) => s.url.endsWith("oauth2/web-server"))!.id;
    const steps = guide.setupSteps.filter((s) => s.detail.confidence === "verified" && s.detail.sourceIds.includes(web));
    // Edge cases live in a step's "Why and edge cases", under the same evidence as the step.
    expect(steps.some((s) => /exactly match/.test(s.notes ?? "") && /trailing slash/.test(s.notes ?? ""))).toBe(true);
    const claims = citing(guide, "oauth2/web-server").filter((c) => c.confidence === "verified");
    expect(claims.some((c) => c.text.includes("http://localhost:8080"))).toBe(true);
  });

  it("gives the missing-refresh-token remedy only as Google words it", () => {
    const step6 = guide.setupSteps.find((s) => s.order === 6)!;
    expect(step6.detail.text).toContain("If no refresh token is returned, the user already consented once.");
    expect(step6.notes).toMatch(/revoke the existing grant or you must send prompt=consent/);
  });
});

/* ------------------------------ HubSpot content ----------------------------- */

describe("HubSpot guide content", () => {
  const guide = getCuratedGuide("hubspot")!.guide;

  it("cites HubSpot's developer documentation, plus HubSpot's own sample repo marked not official", () => {
    for (const source of guide.sources.filter((s) => s.isOfficial)) {
      expect(new URL(source.url).hostname).toBe("developers.hubspot.com");
    }
    expect(guide.sources.filter((s) => !s.isOfficial).map((s) => s.url)).toEqual([
      "https://github.com/HubSpot/oauth-quickstart-nodejs",
    ]);
  });

  it("documents the installation limits as Verified", () => {
    const limits = citing(guide, "manage-apps-in-hubspot").filter((c) => c.confidence === "verified");
    expect(limits.some((c) => c.text.includes("25 accounts"))).toBe(true);
    expect(allClaims(guide).some((c) => c.confidence === "verified" && c.text.includes("at most 10 allowlisted"))).toBe(true);
    expect(allClaims(guide).some((c) => c.confidence === "verified" && c.text.includes("three active unique installs"))).toBe(true);
  });

  it("states the listing review timeline as Verified from the listing requirements page", () => {
    const claim = guide.timeEstimate.externalWaiting.claim;
    expect(claim.text).toContain("10 business days");
    expect(claim.text).toContain("60 days");
    expect(guide.sources.find((s) => s.id === claim.sourceIds[0])?.url).toMatch(
      /app-marketplace-listing-requirements$/,
    );
  });

  it("lists granular CRM scopes and the default oauth scope", () => {
    expect(guide.scopes.map((s) => s.scope)).toEqual(
      expect.arrayContaining(["oauth", "crm.objects.contacts.read", "crm.objects.contacts.write"]),
    );
    for (const scope of guide.scopes) expect(scope.purpose.confidence).toBe("verified");
  });

  /** URLs of the sources a claim cites. */
  const urlsOf = (claim: { sourceIds: string[] }) =>
    guide.sources.filter((s) => claim.sourceIds.includes(s.id)).map((s) => s.url);
  const verified = () => allClaims(guide).filter((c) => c.confidence === "verified");
  const unknown = () => allClaims(guide).filter((c) => c.confidence === "unknown");

  it("settles the token endpoint by testing it, and names both hosts and the newer path", () => {
    const step = guide.setupSteps.find((s) => s.order === 8)!;
    expect(step.detail.confidence).toBe("tested");
    expect(step.detail.run?.command).toContain("https://api.hubspot.com/oauth/v3/token");
    expect(step.detail.run?.command).toContain("https://api.hubapi.com/oauth/v3/token");
    expect(step.detail.run?.output).toContain("BAD_AUTH_CODE");
    expect(step.code?.[0].value).toContain("POST https://api.hubspot.com/oauth/v3/token");
    expect(step.detail.text).toContain("/oauth/2026-09/token");
    // It cites the pages on both sides of the disagreement.
    const urls = urlsOf(step.detail);
    expect(urls.some((u) => u.endsWith("/oauth/working-with-oauth"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/api-reference/latest/authentication/manage-oauth-tokens"))).toBe(true);
    // No Verified claim instructs the reader to use either path.
    for (const c of verified()) expect(c.text).not.toMatch(/\/oauth\/(v3|2026-09)\/token/);
  });

  it("gives the burst limit as an Inferred working default with both figures and both sources, under Reference", () => {
    const claim = guide.blockers.find((c) => c.text.includes("requests every 10 seconds"))!;
    expect(claim.confidence).toBe("inferred");
    expect(claim.severity).toBe("note");
    expect(claim.text).toContain("100 requests every 10 seconds");
    expect(claim.text).toContain("110 per 10 seconds");
    const urls = urlsOf(claim);
    expect(urls.some((u) => u.endsWith("/usage-guidelines"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/certification-requirements"))).toBe(true);
    // No Verified claim states either figure as the limit.
    for (const c of verified()) expect(c.text).not.toMatch(/\b(100|110) requests/);
  });

  it("preserves the Super Admin versus Marketplace access ambiguity", () => {
    // The point every page agrees on is Verified.
    const agreed = verified().find((c) => c.text.startsWith("A Super Admin to install the app"));
    expect(agreed?.sourceIds).toHaveLength(3);
    // The disagreement is an inline Unknown on the prerequisites, with how to check it.
    const conflict = unknown().find((c) => c.text.includes("documented inconsistently"));
    expect(conflict?.text).toContain("Marketplace access");
    expect(conflict?.howToCheck).toBe("Install as a non-Super Admin who has Marketplace access; if it fails, use a Super Admin.");
    expect(guide.prerequisites).toContain(conflict);
    const urls = urlsOf(conflict!);
    expect(urls.some((u) => u.endsWith("/oauth-quickstart-guide"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/working-with-oauth"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/manage-apps-in-hubspot"))).toBe(true);
    // No Verified claim asserts that Marketplace access alone is sufficient.
    for (const c of verified()) expect(c.text).not.toMatch(/Marketplace access/i);
    // The uncertainties list records all three conflicts.
    const notes = guide.agentAssessment.uncertainties.join(" ");
    expect(notes).toMatch(/token endpoint/);
    expect(notes).toMatch(/110 requests per 10 seconds/);
    expect(notes).toMatch(/Super Admins/);
  });

  it("reports the access token lifetime as Verified", () => {
    expect(verified().some((c) => c.text.includes("30 minutes"))).toBe(true);
  });
});

/* -------------------------------- matching ---------------------------------- */

describe("matchCuratedApp: Google Drive", () => {
  it.each([
    "Google Drive",
    "google drive",
    "google-drive",
    "GDrive",
    "Drive",
    "Drive API",
    "Google Drive API",
    "drive.google.com",
    "https://drive.google.com/drive/my-drive",
    "HTTPS://DRIVE.GOOGLE.COM",
  ])("matches %j to Google Drive", (input) => {
    expect(matchCuratedApp(input)).toBe("google-drive");
  });

  it.each([
    "Google",
    "google.com",
    "gmail.com",
    "mail.google.com",
    "docs.google.com",
    "developers.google.com",
    "https://calendar.google.com",
    "Google Docs",
    "Google Calendar",
    "Dropbox",
    "notdrive.google.com.evil.io",
    "evildrive.google.com.io",
    "https://evil.io/drive.google.com",
  ])("does not match %j", (input) => {
    expect(matchCuratedApp(input)).toBeNull();
  });
});

describe("matchCuratedApp: HubSpot", () => {
  it.each([
    "HubSpot",
    "hubspot",
    "Hub Spot",
    "HubSpot CRM",
    "hubspot.com",
    "www.hubspot.com",
    "app.hubspot.com",
    "https://developers.hubspot.com/docs/apps",
    "HTTPS://APP.HUBSPOT.COM/oauth/authorize",
  ])("matches %j to HubSpot", (input) => {
    expect(matchCuratedApp(input)).toBe("hubspot");
  });

  it.each([
    "HubSpotter",
    "hubspot clone",
    "nothubspot.com",
    "hubspot.com.evil.io",
    "https://evil.io/hubspot.com",
    "hubspot.co",
    "Salesforce",
  ])("does not match %j", (input) => {
    expect(matchCuratedApp(input)).toBeNull();
  });
});

describe("matchCuratedApp: all three guides", () => {
  it("still matches Slack", () => {
    expect(matchCuratedApp("Slack")).toBe("slack");
    expect(matchCuratedApp("https://api.slack.com/apps")).toBe("slack");
  });

  it("lists the three guides", () => {
    expect(listCuratedGuides().map((e) => e.slug)).toEqual(["slack", "google-drive", "hubspot"]);
  });

  it("never maps one input to the wrong guide", () => {
    expect(matchCuratedApp("hubspot.com")).toBe("hubspot");
    expect(matchCuratedApp("drive.google.com")).toBe("google-drive");
    expect(matchCuratedApp("slack.com")).toBe("slack");
  });

  it("has no name, slug or alias shared by two guides", () => {
    const owner = new Map<string, string>();
    for (const entry of listCuratedGuides()) {
      for (const name of [entry.guide.app.name, entry.slug, ...entry.aliases].map(normalize)) {
        const existing = owner.get(name);
        expect(existing === undefined || existing === entry.slug).toBe(true);
        owner.set(name, entry.slug);
      }
    }
  });

  it("registers the intended aliases", () => {
    const aliases = Object.fromEntries(listCuratedGuides().map((e) => [e.slug, e.aliases]));
    expect(aliases["google-drive"]).toEqual(["gdrive", "drive", "google drive api", "drive api"]);
    expect(aliases.hubspot).toEqual(["hubspot crm"]);
  });
});

/* ------------------------------- matchDomains ------------------------------- */

describe("matchDomains", () => {
  it("defaults to the official domains", () => {
    expect(getCuratedGuide("slack")!.matchDomains).toEqual(["slack.com", "slack.dev"]);
    expect(getCuratedGuide("hubspot")!.matchDomains).toEqual(["hubspot.com"]);
  });

  it("narrows Google Drive to drive.google.com while google.com stays official for sources", () => {
    const entry = getCuratedGuide("google-drive")!;
    expect(entry.matchDomains).toEqual(["drive.google.com"]);
    expect(entry.guide.app.officialDomains).toEqual(["google.com"]);
  });

  it("rejects a match domain that is not on the official domains", () => {
    expect(() =>
      createCuratedLibrary([{ slug: "slack", matchDomains: ["example.com"], data: slackJson }]),
    ).toThrow(/matchDomain "example.com" is not on the guide's official domains/);
    expect(() =>
      createCuratedLibrary([{ slug: "slack", matchDomains: ["notslack.com"], data: slackJson }]),
    ).toThrow(CuratedGuideError);
  });

  it("accepts a subdomain of an official domain and matches only that", () => {
    const library = createCuratedLibrary([
      { slug: "slack", matchDomains: ["docs.slack.dev"], data: slackJson },
    ]);
    expect(library.match("docs.slack.dev")).toBe("slack");
    expect(library.match("slack.com")).toBeNull();
  });
});

/* ----------------------- invalid data for the new guides -------------------- */

describe.each([
  ["google-drive", googleDriveJson, "https://developers.google.com.evil.io/x", "developers.google.com.evil.io"],
  ["hubspot", hubspotJson, "https://hubspot.com.evil.io/x", "hubspot.com.evil.io"],
])("parseCuratedGuide: invalid %s data", (slug, json, lookalikeUrl, lookalikeHost) => {
  it("accepts the unmodified guide", () => {
    expect(parseError(slug, json)).toBe("");
  });

  it("rejects a section that is missing", () => {
    const guide = copy(json) as unknown as Record<string, unknown>;
    delete guide.blockers;
    expect(parseError(slug, guide)).toContain("blockers");
  });

  it("rejects an empty list of setup steps", () => {
    const guide = copy(json);
    guide.setupSteps = [];
    expect(parseError(slug, guide)).toContain("setupSteps");
  });

  it("rejects counts that do not match the claims", () => {
    const guide = copy(json);
    guide.agentAssessment.counts.unknown += 1;
    expect(parseError(slug, guide)).toContain("Counts do not match claims");
  });

  it("rejects a Verified claim that cites no official source", () => {
    const guide = copy(json);
    guide.nextAction.confidence = "verified";
    guide.nextAction.sourceIds = [];
    expect(parseError(slug, guide)).toContain("A Verified claim must cite at least one official source");
  });

  it("rejects a claim that cites a source that does not exist", () => {
    const guide = copy(json);
    guide.nextAction.sourceIds = ["S404"];
    expect(parseError(slug, guide)).toMatch(/S404/);
  });

  it('rejects a "documented" time estimate whose claim is not Verified', () => {
    const guide = copy(json);
    guide.timeEstimate.externalWaiting.claim.confidence = "inferred";
    guide.agentAssessment.counts = countClaims(guide);
    expect(parseError(slug, guide)).toContain('A "documented" time estimate needs a Verified claim');
  });

  it("rejects a guide that is not curated or is marked mock", () => {
    const generated = copy(json);
    generated.kind = "generated";
    generated.meta.generatedAt = "2026-12-05T10:00:00.000Z";
    expect(parseError(slug, generated)).toContain('must have kind "curated"');

    const mock = copy(json);
    mock.meta.mock = true;
    expect(parseError(slug, mock)).toContain("must not be marked as mock");
  });

  it("rejects a curated guide with no review date", () => {
    const guide = copy(json);
    guide.meta.lastReviewedAt = null;
    expect(parseError(slug, guide)).not.toBe("");
  });

  it("rejects a lookalike domain marked official", () => {
    const guide = copy(json);
    guide.sources[0].url = lookalikeUrl;
    expect(parseError(slug, guide)).toContain(
      `source S1 (${lookalikeHost}) is marked isOfficial=true`,
    );
  });

  it("rejects an unrelated domain marked official", () => {
    const guide = copy(json);
    guide.sources[0].url = "https://example.com/oauth";
    expect(parseError(slug, guide)).toContain("source S1 (example.com) is marked isOfficial=true");
  });

  it("rejects an uncited source on an official domain that is marked non-official", () => {
    const guide = copy(json);
    guide.sources.push({
      id: "S99",
      url: guide.sources[0].url,
      title: "Extra page",
      isOfficial: false,
    });
    expect(parseError(slug, guide)).toContain("source S99");
    expect(parseError(slug, guide)).toContain("isOfficial=false");
  });

  it("rejects a non-https source URL", () => {
    const guide = copy(json);
    guide.sources[0].url = "ftp://" + new URL(guide.sources[0].url).host + "/x";
    expect(parseError(slug, guide)).toContain("sources.0.url");
  });

  it("rejects a step without a 'Done when' outcome", () => {
    const guide = copy(json);
    delete guide.setupSteps[0].outcome;
    expect(parseError(slug, guide)).toContain('setupSteps.0: missing outcome ("Done when")');
  });

  it("rejects an Unknown claim without howToCheck", () => {
    const guide = copy(json);
    const unknown = allClaims(guide).find((c) => c.confidence === "unknown")!;
    delete unknown.howToCheck;
    expect(parseError(slug, guide)).toMatch(/: Unknown claim needs howToCheck/);
  });

  it("rejects an Unknown in the risk list, and a risk without phase or severity", () => {
    const guide = copy(json);
    guide.blockers[0] = { ...guide.blockers[0], confidence: "unknown", sourceIds: [], howToCheck: "Check." };
    delete guide.blockers[1].severity;
    delete guide.blockers[2].phase;
    guide.agentAssessment.counts = countClaims(guide);
    const message = parseError(slug, guide);
    expect(message).toContain("blockers.0: an Unknown belongs with the step or prerequisite it affects");
    expect(message).toContain("blockers.1: missing severity");
    expect(message).toContain("blockers.2: missing phase");
  });

  it("rejects paths without exactly one recommended, or a step tied to a path that does not exist", () => {
    const guide = copy(json);
    guide.paths = guide.paths!.map((p) => ({ ...p, recommended: true }));
    guide.setupSteps[0] = { ...guide.setupSteps[0], paths: ["nowhere"], pathTag: "Nowhere only" };
    const message = parseError(slug, guide);
    expect(message).toContain("paths: exactly one must be recommended");
    expect(message).toContain('setupSteps.0.paths: unknown path "nowhere"');
  });

  it("rejects a guide with no install paths", () => {
    const guide = copy(json);
    delete guide.paths;
    delete guide.pathNote;
    guide.agentAssessment.counts = countClaims(guide);
    expect(parseError(slug, guide)).toContain("paths: need 2 or 3 install paths");
  });

  it("rejects a code block longer than 15 lines", () => {
    const guide = copy(json);
    guide.setupSteps[0].code = [{ value: Array.from({ length: 16 }, (_, i) => `line ${i}`).join("\n") }];
    expect(parseError(slug, guide)).toContain("at most 15 lines");
  });
});

describe("phase tags on the curated guides (build = develop, configure or test; release = public distribution, production use or provider approval)", () => {
  const guides = Object.fromEntries(listCuratedGuides().map((e) => [e.slug, e.guide]));
  const phases = (items: { phase?: string }[]) => items.map((i) => i.phase ?? "-");

  it("tags every setup step, with every build step before every release step", () => {
    for (const guide of Object.values(guides)) {
      const tags = phases(guide.setupSteps);
      expect(tags.every((t) => t === "build" || t === "release")).toBe(true);
      expect(tags.indexOf("release")).toBeGreaterThan(0);
      expect(tags.slice(tags.indexOf("release")).every((t) => t === "release")).toBe(true);
    }
    expect(phases(guides.slack.setupSteps)).toEqual(["build", "build", "build", "build", "build", "build", "build", "release", "release"]);
    expect(phases(guides["google-drive"].setupSteps).filter((t) => t === "release")).toHaveLength(1);
    expect(phases(guides.hubspot.setupSteps).filter((t) => t === "release")).toHaveLength(1);
  });

  it("tags the Marketplace, verification and listing prerequisites as release", () => {
    expect(phases(guides.slack.prerequisites)).toEqual(["build", "build", "release", "release"]);
    expect(phases(guides["google-drive"].prerequisites)).toEqual(["build", "build", "build", "release"]);
    expect(phases(guides.hubspot.prerequisites)).toEqual(["build", "build", "build", "build", "release", "release"]);
  });

  it("gives every risk a phase and a severity (curated rule)", () => {
    for (const guide of Object.values(guides)) {
      for (const b of guide.blockers) {
        expect(["build", "release"]).toContain(b.phase);
        expect(["blocker", "delay", "note"]).toContain(b.severity);
      }
    }
  });
});

describe("UX spec data: paths, outcomes, risks, Unknowns, agent notes", () => {
  const guides = Object.fromEntries(listCuratedGuides().map((e) => [e.slug, e.guide]));
  const verdicts: Record<string, string> = { slack: "", "google-drive": "", hubspot: "" };

  it("gives every guide 2-3 install paths with exactly one recommended, lowest friction first", () => {
    const recommended: Record<string, string> = { hubspot: "own", slack: "own", "google-drive": "pilot" };
    for (const [slug, guide] of Object.entries(guides)) {
      const paths = guide.paths!;
      expect(paths.length).toBeGreaterThanOrEqual(2);
      expect(paths.length).toBeLessThanOrEqual(3);
      expect(paths.filter((p) => p.recommended).map((p) => p.id)).toEqual([recommended[slug]]);
    }
    expect(guides.hubspot.pathNote?.text).toMatch(/without interrupting existing installs/);
    expect(guides.hubspot.pathNote?.confidence).toBe("verified");
    expect(guides.slack.pathNote?.text).toBe("Slack says apps distributed commercially should be listed in the Marketplace.");
    expect(guides.slack.paths![1].review.confidence).toBe("inferred");
  });

  it("gives every step an observable outcome, and tags steps that apply to some paths only", () => {
    for (const guide of Object.values(guides)) {
      for (const step of guide.setupSteps) expect(step.outcome?.length).toBeGreaterThan(10);
    }
    const tagged = guides.slack.setupSteps.filter((s) => s.pathTag === "Other workspaces only").map((s) => s.order);
    expect(tagged).toEqual([4, 5, 6, 7, 8]);
    expect(guides.slack.setupSteps[2].outcome).toBe("a bot token appears under OAuth Tokens.");
  });

  it("keeps code blocks to 15 lines and runs HubSpot's sample OAuth backend with the README's commands", () => {
    for (const guide of Object.values(guides)) {
      for (const block of guide.setupSteps.flatMap((s) => s.code ?? [])) expect(block.value.split("\n").length).toBeLessThanOrEqual(15);
    }
    const step2 = guides.hubspot.setupSteps.find((s) => s.order === 2)!;
    expect(step2.title).toBe("Run the OAuth backend");
    expect(step2.code?.[0].value).toMatch(/yarn install && yarn start/);
    expect(step2.detail.text).toContain("localhost:3000/oauth-callback");
  });

  it("keeps Unknowns out of the risk list and gives every Unknown a way to check it", () => {
    for (const guide of Object.values(guides)) {
      expect(guide.blockers.filter((b) => b.confidence === "unknown")).toEqual([]);
      for (const c of allClaims(guide).filter((c) => c.confidence === "unknown")) expect(c.howToCheck).toBeTruthy();
    }
  });

  it("marks the spec's 'Could block you' items as blockers", () => {
    const blockers = (slug: string) => guides[slug].blockers.filter((b) => b.severity === "blocker").map((b) => b.watchOut);
    expect(blockers("hubspot").slice(0, 2)).toEqual([
      "Marketplace distribution: no installs outside test accounts until the AUP is signed.",
      "An install fails if the account or user lacks a required scope. Make tier-limited scopes optional.",
    ]);
    expect(blockers("slack")).toHaveLength(3);
    expect(blockers("google-drive")[0]).toBe("In Testing status the app loses access every 7 days until published.");
  });

  it("has three researched AI-agent notes with sources, plus one agent-tested note with its run, on every guide", () => {
    for (const guide of Object.values(guides)) {
      const researched = guide.agentNotes!.filter((n) => n.confidence !== "tested");
      const tested = guide.agentNotes!.filter((n) => n.confidence === "tested");
      expect(researched).toHaveLength(3);
      for (const n of researched) expect(n.sourceIds.length).toBeGreaterThan(0);
      expect(tested).toHaveLength(1);
      expect(tested[0].run?.output).toMatch(/^HTTP \d{3}/);
    }
  });

  it("states each waiting threshold once in the data, with review times beside it", () => {
    expect(guides.hubspot.timeEstimate.externalWaiting.threshold).toBe(
      "3 active installs in unaffiliated production accounts (activity in the last 30 days)",
    );
    expect(guides.slack.timeEstimate.externalWaiting.threshold).toBe(
      "10 active workspaces (used in the past 28 days; sandboxes don't count)",
    );
  });

  it("keeps the full approval explanation and fills Review impact for every scope", () => {
    for (const guide of Object.values(guides)) {
      expect(guide.approval.summary.text.length).toBeGreaterThan(40);
      expect(guide.approval.triggers.length).toBeGreaterThan(0);
      for (const sc of guide.scopes) expect(sc.reviewImpact).toBeDefined();
    }
  });

  it("flags example scopes on Slack and HubSpot and drops the repeated 'Example scope.' prefix", () => {
    expect(guides.slack.scopesAreExamples).toBe(true);
    expect(guides.hubspot.scopesAreExamples).toBe(true);
    for (const slug of Object.keys(verdicts)) {
      for (const s of guides[slug].scopes) expect(s.purpose.text).not.toMatch(/^Example scope\.\s/);
    }
  });
});
