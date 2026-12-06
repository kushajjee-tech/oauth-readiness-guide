import { describe, expect, it } from "vitest";
import { zodTextFormat } from "openai/helpers/zod";
import { llmOutput } from "./helpers/builders";
import {
  APP_CATEGORIES,
  TESTING_STATEMENT,
  allClaims,
  countClaims,
  curatedGuideIssues,
  generateRequestSchema,
  guideSchema,
  llmGuideOutputSchema,
  type Guide,
} from "@/lib/guide-schema";

/* -------------------------------- fixtures --------------------------------- */

/**
 * A valid generated guide. Claim tally (used by the counts tests):
 *  verified 7, inferred 3, unknown 2.
 */
function validGuide(): Guide {
  return {
    schemaVersion: 1,
    kind: "generated",
    app: {
      name: "Example",
      description: "An example app used in tests.",
      website: "https://example.com",
      officialDomains: ["example.com", "developers.example.com"],
    },
    oauthSupport: "supported",
    readiness: {
      difficulty: "Medium",
      rationale: { text: "Needs a developer app and scope review.", confidence: "verified", sourceIds: ["S1"] },
    },
    timeEstimate: {
      activeSetup: {
        range: "30–60 minutes",
        basis: "documented",
        claim: { text: "Setup takes about 30–60 minutes.", confidence: "verified", sourceIds: ["S1"] },
      },
      externalWaiting: {
        range: "1–5 business days",
        basis: "inferred",
        claim: { text: "Review is likely to take a few days.", confidence: "inferred", sourceIds: [] },
      },
    },
    prerequisites: [
      { text: "A developer account.", confidence: "verified", sourceIds: ["S1"] },
      { text: "Business verification requirements are not documented.", confidence: "unknown", sourceIds: [] },
    ],
    setupSteps: [
      { order: 1, title: "Create the app", detail: { text: "Open the developer console and create an app.", confidence: "verified", sourceIds: ["S1"] } },
      { order: 2, title: "Add a redirect URL", detail: { text: "Redirect URLs probably must use HTTPS.", confidence: "inferred", sourceIds: ["S2"] } },
    ],
    scopes: [
      { scope: "files.read", purpose: { text: "Read files.", confidence: "verified", sourceIds: ["S1"] } },
    ],
    approval: {
      required: "conditional",
      summary: { text: "Review is needed for public distribution.", confidence: "verified", sourceIds: ["S1"] },
      triggers: [{ text: "Review triggers are not documented.", confidence: "unknown", sourceIds: [] }],
    },
    blockers: [{ text: "Apps are sometimes rejected for vague scope requests.", confidence: "inferred", sourceIds: ["S2"] }],
    nextAction: { text: "Create a developer account.", confidence: "verified", sourceIds: ["S1"] },
    agentAssessment: {
      researched: ["Official developer documentation"],
      counts: { verified: 7, inferred: 3, unknown: 2 },
      uncertainties: ["Review timeline"],
      testingStatement: TESTING_STATEMENT,
    },
    sources: [
      { id: "S1", url: "https://developers.example.com/oauth", title: "OAuth guide", isOfficial: true },
      { id: "S2", url: "https://blog.example.net/oauth-tips", title: "A blog post", isOfficial: false },
    ],
    meta: { generatedAt: "2026-12-05T10:00:00.000Z", lastReviewedAt: null, model: "gpt-5.4-mini", mock: false },
  };
}

/** Apply a change to a valid guide and keep the stored counts consistent. */
function build(change: (g: Guide) => void, { fixCounts = true } = {}): unknown {
  const guide = structuredClone(validGuide());
  change(guide);
  if (fixCounts) guide.agentAssessment.counts = countClaims(guide);
  return guide;
}

/** Messages of every validation issue, for readable assertions. */
function issues(input: unknown): string[] {
  const result = guideSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((i) => i.message);
}

/** Dotted paths of every validation issue, e.g. "sources.0.url". */
function issuePaths(input: unknown): string[] {
  const result = guideSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((i) => i.path.join("."));
}

/* ---------------------------------- guide ---------------------------------- */

describe("guideSchema: valid data", () => {
  it("accepts a valid generated guide", () => {
    expect(issues(validGuide())).toEqual([]);
  });

  it("accepts a valid curated guide", () => {
    const curated = build((g) => {
      g.kind = "curated";
      g.meta = { generatedAt: null, lastReviewedAt: "2026-12-05", model: null, mock: false };
    });
    expect(issues(curated)).toEqual([]);
  });

  it("accepts all three confidence labels", () => {
    const claims = allClaims(validGuide());
    expect(new Set(claims.map((c) => c.confidence))).toEqual(
      new Set(["verified", "inferred", "unknown"]),
    );
  });

  it("accepts a guide where OAuth support could not be established", () => {
    const guide = build((g) => {
      g.oauthSupport = "not_established";
    });
    expect(issues(guide)).toEqual([]);
  });
});

describe("guideSchema: missing required fields", () => {
  // The 10 sections of the standard guide, by their property names.
  const sections = [
    "readiness",
    "timeEstimate",
    "prerequisites",
    "setupSteps",
    "scopes",
    "approval",
    "blockers",
    "nextAction",
    "agentAssessment",
    "sources",
  ] as const;

  it.each(sections)("rejects a guide without %s", (section) => {
    const guide = structuredClone(validGuide()) as Record<string, unknown>;
    delete guide[section];
    expect(issuePaths(guide)).toContain(section);
  });

  it("rejects a guide without a time estimate for external waiting", () => {
    const guide = structuredClone(validGuide()) as unknown as {
      timeEstimate: Record<string, unknown>;
    };
    delete guide.timeEstimate.externalWaiting;
    expect(issuePaths(guide)).toContain("timeEstimate.externalWaiting");
  });

  it.each(["prerequisites", "setupSteps", "scopes", "blockers", "sources"] as const)(
    "rejects an empty %s list (missing information must be an explicit Unknown claim)",
    (key) => {
      const guide = build((g) => {
        (g as unknown as Record<string, unknown>)[key] = [];
      });
      expect(issuePaths(guide)).toContain(key);
    },
  );

  it("rejects an empty claim text", () => {
    const guide = build((g) => { g.nextAction.text = "   "; });
    expect(issuePaths(guide)).toContain("nextAction.text");
  });

  it("rejects unknown extra fields (catches typos in curated JSON)", () => {
    const result = guideSchema.safeParse({ ...structuredClone(validGuide()), extra: true });
    expect(!result.success && result.error.issues.some((i) => i.code === "unrecognized_keys")).toBe(true);
  });

  it("rejects the wrong testing statement", () => {
    const guide = build((g) => {
      g.agentAssessment.testingStatement = "Tested in the provider portal." as typeof TESTING_STATEMENT;
    });
    expect(issuePaths(guide)).toContain("agentAssessment.testingStatement");
  });

  it("rejects an invalid difficulty", () => {
    const guide = build((g) => {
      (g.readiness as { difficulty: string }).difficulty = "Impossible";
    });
    expect(issuePaths(guide)).toContain("readiness.difficulty");
  });
});

describe("guideSchema: confidence labels", () => {
  it.each(["certain", "Verified", "VERIFIED", "", "unverified"])(
    "rejects the invalid label %j",
    (label) => {
      const guide = build((g) => {
        (g.nextAction as { confidence: string }).confidence = label;
      }, { fixCounts: false });
      expect(issuePaths(guide)).toContain("nextAction.confidence");
    },
  );

  it("rejects a claim with no confidence label", () => {
    const guide = structuredClone(validGuide()) as unknown as {
      nextAction: Record<string, unknown>;
    };
    delete guide.nextAction.confidence;
    expect(issuePaths(guide)).toContain("nextAction.confidence");
  });

  it("rejects a Verified claim that cites no source", () => {
    const guide = build((g) => {
      g.nextAction.sourceIds = [];
    });
    expect(issues(guide)).toContain("A Verified claim must cite at least one official source");
  });

  it("rejects a Verified claim that cites only a non-official source", () => {
    const guide = build((g) => {
      g.nextAction.sourceIds = ["S2"];
    });
    expect(issues(guide)).toContain("A Verified claim must cite at least one official source");
  });

  it("accepts an Inferred claim that cites a non-official source", () => {
    const guide = build((g) => {
      g.nextAction.confidence = "inferred";
      g.nextAction.sourceIds = ["S2"];
    });
    expect(issues(guide)).toEqual([]);
  });
});

describe("guideSchema: sources", () => {
  it.each([
    ["a javascript: URL", "javascript:alert(1)"],
    ["a data: URL", "data:text/html,<script>alert(1)</script>"],
    ["an ftp: URL", "ftp://example.com/file"],
    ["a string that is not a URL", "not a url"],
    ["an empty URL", ""],
  ])("rejects %s as a source URL", (_label, url) => {
    const guide = build((g) => {
      g.sources[0].url = url;
    });
    expect(issuePaths(guide)).toContain("sources.0.url");
  });

  it.each(["1", "s1", "S", "source-1", ""])("rejects the malformed source id %j", (id) => {
    const guide = build((g) => {
      g.sources[1].id = id;
    });
    expect(issuePaths(guide)).toContain("sources.1.id");
  });

  it("rejects a source with no title", () => {
    const guide = build((g) => {
      g.sources[0].title = "";
    });
    expect(issuePaths(guide)).toContain("sources.0.title");
  });

  it("rejects a source missing isOfficial", () => {
    const guide = structuredClone(validGuide()) as unknown as {
      sources: Record<string, unknown>[];
    };
    delete guide.sources[0].isOfficial;
    expect(issuePaths(guide)).toContain("sources.0.isOfficial");
  });

  it("rejects duplicate source ids", () => {
    const guide = build((g) => {
      g.sources[1].id = "S1";
    });
    expect(issues(guide)).toContain("Duplicate source id S1");
  });

  it("rejects a claim that cites a source that does not exist", () => {
    const guide = build((g) => {
      g.scopes[0].purpose.sourceIds = ["S1", "S9"];
    });
    expect(issues(guide)).toContain("Claim cites unknown source S9");
  });

  it("rejects a malformed official domain", () => {
    const guide = build((g) => {
      g.app.officialDomains = ["https://example.com/docs"];
    });
    expect(issuePaths(guide)).toContain("app.officialDomains.0");
  });
});

describe("guideSchema: time estimates, counts and metadata", () => {
  it('rejects a "documented" time estimate whose claim is not Verified', () => {
    const guide = build((g) => {
      g.timeEstimate.externalWaiting.basis = "documented";
    });
    expect(issues(guide)).toContain('A "documented" time estimate needs a Verified claim');
  });

  it("rejects counts that do not match the claims", () => {
    const guide = build(() => {}, { fixCounts: false });
    (guide as Guide).agentAssessment.counts = { verified: 12, inferred: 0, unknown: 0 };
    expect(issues(guide).join(" ")).toContain("Counts do not match claims");
  });

  it("tallies claims by confidence", () => {
    expect(countClaims(validGuide())).toEqual({ tested: 0, verified: 7, inferred: 3, unknown: 2 });
    expect(allClaims(validGuide())).toHaveLength(12);
  });

  it("rejects a generated guide without a generation date", () => {
    const guide = build((g) => {
      g.meta.generatedAt = null;
    });
    expect(issues(guide)).toContain("A generated guide needs meta.generatedAt");
  });

  it("rejects a curated guide without a last-reviewed date", () => {
    const guide = build((g) => {
      g.kind = "curated";
    });
    expect(issues(guide)).toContain("A curated guide needs meta.lastReviewedAt");
  });

  it("rejects an invalid generation date", () => {
    const guide = build((g) => {
      g.meta.generatedAt = "yesterday";
    });
    expect(issuePaths(guide)).toContain("meta.generatedAt");
  });
});

/* --------------------------------- LLM output ------------------------------- */

describe("llmGuideOutputSchema", () => {
  const claim = { text: "A claim.", confidence: "inferred", sourceIds: ["S1"], howToCheck: "" };
  const validOutput = {
    app: { name: "Example", description: "An example app.", category: "Other" },
    oauthSupport: "supported",
    paths: [],
    pathNote: null,
    readiness: { difficulty: "Easy", rationale: claim },
    timeEstimate: {
      activeSetup: { range: "1 hour", basis: "inferred", claim, threshold: "" },
      externalWaiting: { range: "None documented", basis: "inferred", claim, threshold: "" },
    },
    prerequisites: [{ ...claim, phase: "build", code: [] }],
    setupSteps: [
      {
        order: 1,
        title: "Create the app",
        detail: claim,
        phase: "build",
        outcome: "The app's settings page opens.",
        notes: "",
        code: [],
        paths: [],
        pathTag: "",
        unknowns: [],
        owner: "you",
        ownerReason: "Needs your developer account.",
      },
    ],
    scopes: [{ scope: "read", purpose: claim, reviewImpact: "none" }],
    approval: { required: "unknown", summary: claim, triggers: [] },
    blockers: [],
    nextAction: claim,
    agentNotes: [],
    agentAssessment: { researched: ["Docs"], uncertainties: [] },
  };

  it("accepts valid output, including empty lists the server will fill with Unknown claims", () => {
    expect(llmGuideOutputSchema.safeParse(validOutput).success).toBe(true);
  });

  it("requires the template fields from the model: step outcome, risk severity, howToCheck", () => {
    const noOutcome = structuredClone(validOutput) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    delete noOutcome.setupSteps[0].outcome;
    expect(llmGuideOutputSchema.safeParse(noOutcome).success).toBe(false);
    const noHow = structuredClone(validOutput) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    delete noHow.nextAction.howToCheck;
    expect(llmGuideOutputSchema.safeParse(noHow).success).toBe(false);
    const badSeverity = structuredClone(validOutput) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    badSeverity.blockers = [{ ...claim, phase: "build", severity: "critical", paths: [], watchOut: "" }];
    expect(llmGuideOutputSchema.safeParse(badSeverity).success).toBe(false);
  });

  it("rejects an invalid confidence label", () => {
    const output = structuredClone(validOutput);
    output.nextAction.confidence = "certain";
    expect(llmGuideOutputSchema.safeParse(output).success).toBe(false);
  });

  it("rejects output missing a section", () => {
    const rest: Record<string, unknown> = { ...validOutput };
    delete rest.nextAction;
    const result = llmGuideOutputSchema.safeParse(rest);
    expect(!result.success && result.error.issues.some((i) => i.path[0] === "nextAction")).toBe(true);
  });

  it("does not let the LLM supply sources, official domains, counts or metadata", () => {
    const keys = Object.keys(llmGuideOutputSchema.shape);
    expect(keys).not.toContain("sources");
    expect(keys).not.toContain("meta");
    expect(Object.keys(llmGuideOutputSchema.shape.app.shape)).not.toContain("officialDomains");
    expect(Object.keys(llmGuideOutputSchema.shape.agentAssessment.shape)).toEqual([
      "researched",
      "uncertainties",
    ]);
  });

  it("covers the same guide sections as the stored guide", () => {
    const stored = Object.keys(validGuide());
    const llm = Object.keys(llmGuideOutputSchema.shape);
    const serverOwned = ["schemaVersion", "kind", "sources", "meta"];
    expect(stored.filter((k) => !llm.includes(k)).sort()).toEqual(serverOwned.sort());
  });

  it("produces a JSON schema that OpenAI strict mode accepts", () => {
    const { schema } = zodTextFormat(llmGuideOutputSchema, "guide");
    // Keywords that strict structured outputs do not support.
    const forbidden = new Set([
      "minLength", "maxLength", "pattern", "format",
      "minItems", "maxItems", "minimum", "maximum",
      "exclusiveMinimum", "exclusiveMaximum", "multipleOf", "default",
    ]);
    const problems: string[] = [];
    const walk = (node: unknown, path: string) => {
      if (Array.isArray(node)) return node.forEach((n, i) => walk(n, `${path}[${i}]`));
      if (node === null || typeof node !== "object") return;
      const obj = node as Record<string, unknown>;
      for (const key of Object.keys(obj)) {
        if (forbidden.has(key)) problems.push(`${path}.${key}`);
      }
      if (obj.properties && typeof obj.properties === "object") {
        const propertyKeys = Object.keys(obj.properties as object).sort();
        const required = [...((obj.required as string[] | undefined) ?? [])].sort();
        if (obj.additionalProperties !== false) problems.push(`${path}: additionalProperties must be false`);
        if (JSON.stringify(propertyKeys) !== JSON.stringify(required)) {
          problems.push(`${path}: every property must be required`);
        }
      }
      for (const [key, value] of Object.entries(obj)) walk(value, `${path}.${key}`);
    };
    walk(schema, "$");
    expect(problems).toEqual([]);
  });
});

/* --------------------------------- request ---------------------------------- */

describe("generateRequestSchema", () => {
  it("accepts a name", () => {
    expect(generateRequestSchema.parse({ input: "Notion" })).toEqual({ input: "Notion" });
  });

  it("accepts a website and the force flag", () => {
    const parsed = generateRequestSchema.parse({ input: "https://notion.so", force: true });
    expect(parsed.force).toBe(true);
  });

  it("trims whitespace", () => {
    expect(generateRequestSchema.parse({ input: "  Notion  " }).input).toBe("Notion");
  });

  it.each([
    ["an empty string", { input: "" }],
    ["whitespace only", { input: "     " }],
    ["a single character", { input: "a" }],
    ["more than 100 characters", { input: "a".repeat(101) }],
    ["a missing input", {}],
    ["a non-string input", { input: 42 }],
    ["a non-boolean force", { input: "Notion", force: "yes" }],
    ["an unexpected field", { input: "Notion", extra: 1 }],
  ])("rejects %s", (_label, body) => {
    expect(generateRequestSchema.safeParse(body).success).toBe(false);
  });
});

describe("Tested claims and step owners", () => {
  const RUN_MESSAGE = "A Tested claim needs its agent run record, and only a Tested claim has one";
  const run = { at: "2026-12-06T10:00:00Z", command: "curl -X POST https://example.com/token", output: "400" };

  it("rejects a Tested claim without a run record", () => {
    expect(issues(build((g) => (g.readiness.rationale.confidence = "tested")))).toContain(RUN_MESSAGE);
  });

  it("rejects a run record on a claim that is not Tested", () => {
    expect(issues(build((g) => (g.readiness.rationale.run = run)))).toContain(RUN_MESSAGE);
  });

  it("accepts a Tested claim with its run record, and counts it", () => {
    const guide = build((g) => {
      g.readiness.rationale.confidence = "tested";
      g.readiness.rationale.run = run;
    });
    expect(issues(guide)).toEqual([]);
    expect(countClaims(guide as Guide).tested).toBe(1);
  });

  it("curated guides need an owner on every step, and a reason when an agent cannot do it", () => {
    const guide = structuredClone(validGuide());
    guide.setupSteps[0].owner = undefined;
    expect(curatedGuideIssues(guide)).toContain("setupSteps.0: missing owner (agent, you or provider)");
    guide.setupSteps[0].owner = "you";
    expect(curatedGuideIssues(guide)).toContain("setupSteps.0: a step an agent cannot do needs ownerReason");
    guide.setupSteps[0].owner = "agent";
    expect(curatedGuideIssues(guide).filter((i) => i.startsWith("setupSteps.0:") && i.includes("owner"))).toEqual([]);
  });
});

describe("app categories", () => {
  it("the model must pick a category from the fixed list", () => {
    const bad = structuredClone(llmOutput());
    (bad.app as Record<string, unknown>).category = "Gizmos";
    expect(llmGuideOutputSchema.safeParse(bad).success).toBe(false);
    const missing = structuredClone(llmOutput());
    delete (missing.app as Record<string, unknown>).category;
    expect(llmGuideOutputSchema.safeParse(missing).success).toBe(false);
  });

  it("a stored guide may omit the category (saved before categories existed), but not invent one", () => {
    expect(issues(build(() => {}))).toEqual([]);
    expect(issues(build((g) => { (g.app as Record<string, unknown>).category = "Gizmos"; })).length).toBeGreaterThan(0);
    expect(issues(build((g) => { g.app.category = "Communication"; }))).toEqual([]);
  });

  it("every curated guide needs a category", () => {
    const guide = structuredClone(validGuide());
    expect(curatedGuideIssues(guide)).toContain("app: missing category");
    guide.app.category = "Communication";
    expect(curatedGuideIssues(guide)).not.toContain("app: missing category");
  });

  it("the list ends with Other, the fallback", () => {
    expect(APP_CATEGORIES.at(-1)).toBe("Other");
    expect(new Set(APP_CATEGORIES).size).toBe(APP_CATEGORIES.length);
  });
});
