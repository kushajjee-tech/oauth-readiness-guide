import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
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
import {
  TESTING_STATEMENT,
  allClaims,
  guideSchema,
  type Guide,
} from "@/lib/guide-schema";

/** A fresh, mutable copy of the Slack guide as raw JSON. */
function slackCopy(): Guide {
  return structuredClone(slackJson) as unknown as Guide;
}

/** The error message produced when parsing fails (empty string if it did not fail). */
function parseError(slug: string, data: unknown): string {
  try {
    parseCuratedGuide(slug, data);
    return "";
  } catch (error) {
    expect(error).toBeInstanceOf(CuratedGuideError);
    return (error as Error).message;
  }
}

/* ------------------------------ loading ------------------------------------ */

describe("curated library: loading", () => {
  it("loads the Slack guide", () => {
    const entry = getCuratedGuide("slack");
    expect(entry?.slug).toBe("slack");
    expect(entry?.guide.app.name).toBe("Slack");
    expect(entry?.guide.kind).toBe("curated");
  });

  it("lists the curated guides", () => {
    expect(listCuratedGuides().map((e) => e.slug)).toContain("slack");
  });

  it.each(["", "unknown-app", "Slack", "../slack", "slack.json"])(
    "returns null for the unknown slug %j",
    (slug) => {
      expect(getCuratedGuide(slug)).toBeNull();
    },
  );

  it("registers every guide file in content/guides (so a new JSON file cannot be forgotten)", () => {
    const files = readdirSync(join(process.cwd(), "content/guides"))
      .filter((f) => f.endsWith(".json"))
      .map((f) => f.replace(/\.json$/, ""))
      .sort();
    expect(listCuratedGuides().map((e) => e.slug).sort()).toEqual(files);
  });

  it("starts with an empty library without error", () => {
    const empty = createCuratedLibrary([]);
    expect(empty.list()).toEqual([]);
    expect(empty.get("slack")).toBeNull();
    expect(empty.match("Slack")).toBeNull();
  });
});

/* ------------------------- the Slack guide's content ------------------------ */

describe("Slack guide", () => {
  const guide = getCuratedGuide("slack")!.guide;

  it("passes the guide schema", () => {
    expect(guideSchema.safeParse(slackJson).success).toBe(true);
  });

  it("has all 10 sections populated", () => {
    expect(guide.readiness.difficulty).toBeTruthy();
    expect(guide.timeEstimate.activeSetup.range).toBeTruthy();
    expect(guide.timeEstimate.externalWaiting.range).toBeTruthy();
    expect(guide.prerequisites.length).toBeGreaterThan(0);
    expect(guide.setupSteps.length).toBeGreaterThan(0);
    expect(guide.scopes.length).toBeGreaterThan(0);
    expect(guide.approval.summary.text).toBeTruthy();
    expect(guide.blockers.length).toBeGreaterThan(0);
    expect(guide.nextAction.text).toBeTruthy();
    expect(guide.agentAssessment.researched.length).toBeGreaterThan(0);
    expect(guide.sources.length).toBeGreaterThan(0);
  });

  it("has sequential setup steps starting at 1", () => {
    expect(guide.setupSteps.map((s) => s.order)).toEqual(
      guide.setupSteps.map((_, i) => i + 1),
    );
  });

  it("carries the testing statement, a last-reviewed date and no generation metadata", () => {
    expect(guide.agentAssessment.testingStatement).toBe(TESTING_STATEMENT);
    expect(guide.meta.lastReviewedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(guide.meta).toMatchObject({ generatedAt: null, model: null, mock: false });
  });

  it("uses only https sources on Slack's official domains", () => {
    for (const source of guide.sources) {
      const url = new URL(source.url);
      expect(url.protocol).toBe("https:");
      expect(guide.app.officialDomains.some((d) => hostMatchesDomain(url.hostname, d))).toBe(true);
      expect(source.isOfficial).toBe(true);
    }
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

  it("is honest about what is not documented", () => {
    // The setup time is not published by Slack, so it must be inferred, never documented.
    expect(guide.timeEstimate.activeSetup.basis).toBe("inferred");
    expect(guide.timeEstimate.activeSetup.claim.confidence).toBe("inferred");
    // The Marketplace review timeline is published, so it is documented and Verified.
    expect(guide.timeEstimate.externalWaiting.basis).toBe("documented");
    expect(guide.timeEstimate.externalWaiting.claim.confidence).toBe("verified");
    // Gaps are explicit Unknown claims.
    expect(allClaims(guide).filter((c) => c.confidence === "unknown").length).toBeGreaterThan(0);
    expect(guide.agentAssessment.uncertainties.length).toBeGreaterThan(0);
  });

  it("explains that approval depends on Marketplace listing", () => {
    expect(guide.approval.required).toBe("conditional");
    expect(guide.approval.summary.text).toMatch(/Marketplace/);
  });

  describe("content verified against Slack's docs on 2026-12-05", () => {
    /** Claims that cite a source whose URL contains `urlPart`. */
    const citing = (urlPart: string) => {
      const ids = guide.sources.filter((s) => s.url.includes(urlPart)).map((s) => s.id);
      return allClaims(guide).filter((c) => c.sourceIds.some((id) => ids.includes(id)));
    };

    it("states the Marketplace install threshold as Verified, from the review guide", () => {
      const claim = citing("slack-marketplace-review-guide").find(
        (c) => c.text.includes("10 or more active workspaces") && c.text.includes("past 28 days"),
      );
      expect(claim?.confidence).toBe("verified");
      expect(claim?.text).toContain("blocked from submitting");
    });

    it("keeps the HTTPS redirect rule Verified and the localhost question an inline Unknown with how to check", () => {
      // Standard OAuth install: HTTPS required, Verified, from the OAuth install page.
      const https = citing("installing-with-oauth").find((c) => c.confidence === "verified" && c.text.includes("uses HTTPS"));
      expect(https).toBeDefined();
      // Whether localhost works for the OAuth install Redirect URL is not documented: one Unknown, at step 4.
      const step4 = guide.setupSteps.find((s) => s.order === 4)!;
      expect(step4.unknowns).toHaveLength(1);
      const gap = step4.unknowns![0];
      expect(gap.confidence).toBe("unknown");
      expect(gap.text).toMatch(/localhost.*OAuth install Redirect URL/);
      expect(gap.howToCheck).toMatch(/HTTPS tunnel/);
      // No Verified claim says localhost works, and no risk repeats it.
      for (const c of allClaims(guide).filter((c) => c.confidence === "verified")) expect(c.text).not.toMatch(/localhost/);
      expect(guide.blockers.some((b) => /localhost/.test(b.text))).toBe(false);
    });

    it("keeps the Marketplace privacy policy and support page as one Verified line in You will also need", () => {
      const line = citing("app-guidelines-and-requirements").find(
        (c) => c.confidence === "verified" && /privacy policy/.test(c.text) && /support page/.test(c.text),
      ) as { phase?: string } | undefined;
      expect(line).toBeDefined();
      expect(line?.phase).toBe("release");
    });

    it("documents the Marketplace review timelines as Verified", () => {
      const external = guide.timeEstimate.externalWaiting.claim;
      expect(external.text).toContain("10 business days");
      expect(external.text).toContain("10 weeks");
      expect(external.confidence).toBe("verified");
    });

    it("documents the non-Marketplace rate-limit change as Verified, from the changelog", () => {
      const claim = citing("rate-limit-changes-for-non-marketplace-apps").find((c) =>
        c.text.includes("1 request per minute"),
      );
      expect(claim?.confidence).toBe("verified");
      expect(claim?.text).toContain("May 29, 2025");
    });
  });

  it("lists the example scopes from Slack's scope reference", () => {
    expect(guide.scopes.map((s) => s.scope)).toEqual(
      expect.arrayContaining(["chat:write", "channels:read", "users:read"]),
    );
  });
});

/* -------------------------- invalid or missing data ------------------------- */

describe("parseCuratedGuide: invalid or missing data", () => {
  it("accepts the Slack guide", () => {
    expect(parseCuratedGuide("slack", slackJson).app.name).toBe("Slack");
  });

  it.each([
    ["undefined", undefined],
    ["null", null],
  ])("rejects %s data", (_label, data) => {
    expect(parseError("slack", data)).toContain('Curated guide "slack" has no data');
  });

  it.each([
    ["a string", "not a guide"],
    ["an empty object", {}],
    ["an array", []],
  ])("rejects %s and names the guide in the error", (_label, data) => {
    expect(parseError("slack", data)).toContain('Curated guide "slack" is invalid');
  });

  it.each(["", "Slack", "my_guide", "-slack", "slack-", "sl ack", "../etc"])(
    "rejects the invalid slug %j",
    (slug) => {
      expect(parseError(slug, slackJson)).toContain("Invalid curated slug");
    },
  );

  it("reports the field path when a section is missing", () => {
    const guide = slackCopy() as unknown as Record<string, unknown>;
    delete guide.approval;
    expect(parseError("slack", guide)).toContain("approval");
  });

  it("rejects an invalid confidence label", () => {
    const guide = slackCopy();
    (guide.nextAction as { confidence: string }).confidence = "certain";
    expect(parseError("slack", guide)).toContain("nextAction.confidence");
  });

  it("rejects a Verified claim with no official source", () => {
    const guide = slackCopy();
    guide.nextAction.sourceIds = [];
    expect(parseError("slack", guide)).toContain("Verified claim must cite at least one official source");
  });

  it("rejects claim counts that do not match", () => {
    const guide = slackCopy();
    guide.agentAssessment.counts.verified += 1;
    expect(parseError("slack", guide)).toContain("Counts do not match claims");
  });

  it("rejects a guide that is not curated", () => {
    const guide = slackCopy();
    guide.kind = "generated";
    guide.meta.generatedAt = "2026-12-05T10:00:00.000Z";
    expect(parseError("slack", guide)).toContain('must have kind "curated"');
  });

  it("rejects a guide marked as mock", () => {
    const guide = slackCopy();
    guide.meta.mock = true;
    expect(parseError("slack", guide)).toContain("must not be marked as mock");
  });

  it("rejects a guide with no official domains", () => {
    const guide = slackCopy();
    guide.app.officialDomains = [];
    expect(parseError("slack", guide)).toContain("at least one official domain");
  });

  it("rejects a source marked official that is not on the official domains", () => {
    const guide = slackCopy();
    guide.sources[0].url = "https://example.com/oauth";
    expect(parseError("slack", guide)).toContain("source S1 (example.com) is marked isOfficial=true");
  });

  it("rejects a lookalike domain marked official", () => {
    const guide = slackCopy();
    guide.sources[0].url = "https://notslack.com/oauth";
    expect(parseError("slack", guide)).toContain("source S1 (notslack.com) is marked isOfficial=true");
  });

  it("rejects a source on an official domain that is marked non-official", () => {
    // An extra source that no claim relies on, so only the domain check can reject it.
    const guide = slackCopy();
    guide.sources.push({
      id: "S99",
      url: "https://docs.slack.dev/extra/",
      title: "Extra page",
      isOfficial: false,
    });
    expect(parseError("slack", guide)).toContain("source S99 (docs.slack.dev) is marked isOfficial=false");
  });

  it("rejects wrongly marking a source that Verified claims rely on as non-official", () => {
    // Caught by the schema's Verified rule before the loader's domain check runs.
    const guide = slackCopy();
    guide.sources[0].isOfficial = false;
    expect(parseError("slack", guide)).toContain("A Verified claim must cite at least one official source");
  });
});

describe("createCuratedLibrary: invalid definitions", () => {
  it("rejects duplicate slugs", () => {
    expect(() =>
      createCuratedLibrary([
        { slug: "slack", data: slackJson },
        { slug: "slack", data: slackJson },
      ]),
    ).toThrow('Duplicate curated slug "slack"');
  });

  it("fails loudly when any guide is invalid, naming it", () => {
    expect(() =>
      createCuratedLibrary([
        { slug: "slack", data: slackJson },
        { slug: "broken", data: { nope: true } },
      ]),
    ).toThrow(/Curated guide "broken" is invalid/);
  });

  it("fails when a guide has no data", () => {
    expect(() => createCuratedLibrary([{ slug: "slack", data: undefined }])).toThrow(CuratedGuideError);
  });
});

/* -------------------------------- matching ---------------------------------- */

describe("matchCuratedApp", () => {
  it.each([
    "Slack",
    "slack",
    "  SLACK  ",
    "slack!",
    "slack.com",
    "www.slack.com",
    "https://slack.com",
    "https://api.slack.com",
    "https://api.slack.com/apps?new_app=1",
    "docs.slack.dev",
    "HTTPS://DOCS.SLACK.DEV/quickstart",
  ])("matches %j to Slack", (input) => {
    expect(matchCuratedApp(input)).toBe("slack");
  });

  it.each([
    "Notion",
    "notion.so",
    "https://www.notion.so/product",
    "Slackware",
    "slack clone",
    "evilslack.com",
    "https://notslack.com",
    "slack.com.evil.io",
    "https://evil.io/slack.com",
    "localhost",
    "https://",
    "",
    "   ",
    "!!!",
  ])("does not match %j", (input) => {
    expect(matchCuratedApp(input)).toBeNull();
  });

  it("matches aliases, ignoring case and punctuation", () => {
    const library = createCuratedLibrary([
      { slug: "slack", aliases: ["Slack Bot", "team-chat"], data: slackJson },
    ]);
    expect(library.match("slackbot")).toBe("slack");
    expect(library.match("Team Chat")).toBe("slack");
    expect(library.match("chat")).toBeNull();
  });
});

describe("hostMatchesDomain", () => {
  it.each([
    ["slack.com", "slack.com", true],
    ["api.slack.com", "slack.com", true],
    ["a.b.slack.com", "slack.com", true],
    ["API.Slack.COM", "slack.com", true],
    ["notslack.com", "slack.com", false],
    ["slack.com.evil.io", "slack.com", false],
    ["slack.co", "slack.com", false],
    ["com", "slack.com", false],
  ])("%s vs %s is %s", (host, domain, expected) => {
    expect(hostMatchesDomain(host, domain)).toBe(expected);
  });
});
