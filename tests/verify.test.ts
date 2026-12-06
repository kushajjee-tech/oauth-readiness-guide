import { describe, expect, it, vi } from "vitest";
import { buildVerifiedGuide } from "@/lib/generation/verify";
import { TESTING_STATEMENT, allClaims, countClaims, guideSchema, type LlmGuideOutput } from "@/lib/guide-schema";
import { claim, llmOutput, sources } from "./helpers/builders";

const NOW = new Date("2026-12-05T10:00:00.000Z");
const build = (output: LlmGuideOutput, over: Partial<Parameters<typeof buildVerifiedGuide>[0]> = {}) =>
  buildVerifiedGuide({
    output,
    sources: sources(),
    officialDomains: ["hubspot.com"],
    appName: "HubSpot",
    website: null,
    model: "test-model",
    mock: false,
    now: NOW,
    ...over,
  });

describe("buildVerifiedGuide", () => {
  it("produces a guide that passes the stored-guide schema, with fields set by the server", () => {
    const guide = build(llmOutput());
    expect(guideSchema.safeParse(guide).success).toBe(true);
    expect(guide.kind).toBe("generated");
    expect(guide.agentAssessment.testingStatement).toBe(TESTING_STATEMENT);
    expect(guide.meta).toEqual({ generatedAt: NOW.toISOString(), lastReviewedAt: null, model: "test-model", mock: false });
    expect(guide.app.officialDomains).toEqual(["hubspot.com"]);
  });

  it("drops citations to sources that were never retrieved", () => {
    const guide = build(llmOutput({ nextAction: claim({ sourceIds: ["S1", "S9", "https://evil.example"] }) }));
    expect(guide.nextAction.sourceIds).toEqual(["S1"]);
    expect(guide.nextAction.confidence).toBe("verified");
  });

  it("normalises id case and removes duplicates", () => {
    const guide = build(llmOutput({ nextAction: claim({ sourceIds: ["s1", "S1", " S2 "] }) }));
    expect(guide.nextAction.sourceIds).toEqual(["S1", "S2"]);
  });

  it("downgrades Verified to Inferred when only a non-official source is cited", () => {
    const guide = build(llmOutput({ nextAction: claim({ sourceIds: ["S3"] }) }));
    expect(guide.nextAction.confidence).toBe("inferred");
    expect(guide.nextAction.sourceIds).toEqual(["S3"]);
  });

  it("downgrades Verified to Inferred when nothing valid is cited", () => {
    const guide = build(llmOutput({ nextAction: claim({ sourceIds: ["S9"] }) }));
    expect(guide.nextAction).toMatchObject({ confidence: "inferred", sourceIds: [] });
  });

  it("keeps Verified when an official source is cited alongside a non-official one", () => {
    const guide = build(llmOutput({ nextAction: claim({ sourceIds: ["S3", "S2"] }) }));
    expect(guide.nextAction.confidence).toBe("verified");
  });

  it("leaves Inferred and Unknown claims as they are", () => {
    const guide = build(
      llmOutput({
        nextAction: claim({ confidence: "inferred", sourceIds: ["S1"] }),
        blockers: [claim({ confidence: "unknown", sourceIds: [] })],
      }),
    );
    expect(guide.nextAction.confidence).toBe("inferred");
    expect(guide.blockers[0].confidence).toBe("unknown");
  });

  it("marks no claim Verified when no official domain could be established", () => {
    const guide = build(llmOutput(), { officialDomains: [] });
    expect(allClaims(guide).filter((c) => c.confidence === "verified")).toEqual([]);
    expect(guide.sources.every((s) => !s.isOfficial)).toBe(true);
    expect(guide.agentAssessment.uncertainties[0]).toMatch(/could not be established/);
  });

  it("makes a documented time estimate inferred when its claim is downgraded", () => {
    const guide = build(
      llmOutput({
        timeEstimate: {
          activeSetup: { range: "1 hour", basis: "documented", claim: claim({ sourceIds: ["S3"] }) },
          externalWaiting: { range: "2 days", basis: "documented", claim: claim({ sourceIds: ["S1"] }) },
        },
      }),
    );
    expect(guide.timeEstimate.activeSetup).toMatchObject({ basis: "inferred", range: "1 hour" });
    expect(guide.timeEstimate.externalWaiting.basis).toBe("documented");
  });

  it("shows Unknown rather than a figure when the time claim is Unknown", () => {
    const guide = build(
      llmOutput({
        timeEstimate: {
          activeSetup: { range: "3 hours", basis: "inferred", claim: claim({ confidence: "unknown", sourceIds: [] }) },
          externalWaiting: { range: "", basis: "inferred", claim: claim({ text: "  ", sourceIds: [] }) },
        },
      }),
    );
    expect(guide.timeEstimate.activeSetup.range).toBe("Unknown");
    expect(guide.timeEstimate.externalWaiting).toMatchObject({ range: "Unknown" });
    expect(guide.timeEstimate.externalWaiting.claim.confidence).toBe("unknown");
  });

  it("fills empty sections with explicit Unknown claims", () => {
    const guide = build(
      llmOutput({
        prerequisites: [],
        setupSteps: [],
        scopes: [],
        blockers: [],
        approval: { required: "yes", summary: claim({ text: "" }), triggers: [] },
        nextAction: claim({ text: "" }),
        readiness: { difficulty: "Hard", rationale: claim({ text: " " }) },
      }),
    );
    expect(guide.prerequisites).toHaveLength(1);
    expect(guide.setupSteps).toHaveLength(1);
    expect(guide.scopes).toHaveLength(1);
    expect(guide.blockers).toHaveLength(1);
    expect(guide.approval.triggers).toHaveLength(1);
    for (const c of [
      ...guide.prerequisites,
      guide.setupSteps[0].detail,
      guide.scopes[0].purpose,
      ...guide.blockers,
      guide.approval.summary,
      ...guide.approval.triggers,
      guide.nextAction,
      guide.readiness.rationale,
    ]) {
      expect(c.confidence).toBe("unknown");
      expect(c.sourceIds).toEqual([]);
    }
    expect(guide.approval.summary.text).toMatch(/No official documentation found for approval/);
  });

  it("does not claim approval is required when the approval claim itself is Unknown", () => {
    const guide = build(llmOutput({ approval: { required: "yes", summary: claim({ confidence: "unknown", sourceIds: [] }), triggers: [] } }));
    expect(guide.approval.required).toBe("unknown");
  });

  it("allows no triggers when approval is not required", () => {
    const guide = build(llmOutput({ approval: { required: "no", summary: claim(), triggers: [] } }));
    expect(guide.approval.required).toBe("no");
    expect(guide.approval.triggers).toEqual([]);
  });

  it("orders and renumbers setup steps and drops blank ones", () => {
    const guide = build(
      llmOutput({
        setupSteps: [
          { order: 7, title: "Third", detail: claim() },
          { order: 2, title: "  ", detail: claim() },
          { order: 3, title: "Second", detail: claim() },
          { order: 1, title: "First", detail: claim() },
        ],
      }),
    );
    expect(guide.setupSteps.map((s) => [s.order, s.title])).toEqual([[1, "First"], [2, "Second"], [3, "Third"]]);
  });

  it("computes counts from the cleaned claims", () => {
    const guide = build(llmOutput({ nextAction: claim({ sourceIds: ["S3"] }), blockers: [claim({ confidence: "unknown", sourceIds: [] })] }));
    expect(guide.agentAssessment.counts).toEqual(countClaims(guide));
    expect(guide.agentAssessment.counts.inferred).toBeGreaterThanOrEqual(1);
    expect(guide.agentAssessment.counts.unknown).toBeGreaterThanOrEqual(2);
  });

  it("lists only cited sources and tags each official or not", () => {
    const guide = build(llmOutput({ nextAction: claim({ sourceIds: ["S3"], confidence: "inferred" }) }));
    expect(guide.sources.map((s) => [s.id, s.isOfficial])).toEqual([["S1", true], ["S3", false]]);
  });

  it("lists every retrieved source when nothing was cited", () => {
    const allUnknown = claim({ confidence: "unknown", sourceIds: [] });
    const guide = build(
      llmOutput({
        readiness: { difficulty: "Easy", rationale: allUnknown },
        timeEstimate: {
          activeSetup: { range: "", basis: "inferred", claim: allUnknown },
          externalWaiting: { range: "", basis: "inferred", claim: allUnknown },
        },
        prerequisites: [allUnknown],
        setupSteps: [{ order: 1, title: "Step", detail: allUnknown }],
        scopes: [{ scope: "s", purpose: allUnknown }],
        approval: { required: "unknown", summary: allUnknown, triggers: [allUnknown] },
        blockers: [allUnknown],
        nextAction: allUnknown,
      }),
    );
    expect(guide.sources).toHaveLength(3);
  });

  it("sets the website from the user's input and ignores any domain-like data from the model", () => {
    const sneaky = llmOutput() as LlmGuideOutput & Record<string, unknown>;
    sneaky.app = { ...sneaky.app, officialDomains: ["evil.example"] } as LlmGuideOutput["app"];
    const guide = build(sneaky, { website: "https://hubspot.com" });
    expect(guide.app.website).toBe("https://hubspot.com");
    expect(guide.app.officialDomains).toEqual(["hubspot.com"]);
  });

  it("falls back to the requested name and a plain description when the model gives none", () => {
    const guide = build(llmOutput({ app: { name: " ", description: "" } }));
    expect(guide.app.name).toBe("HubSpot");
    expect(guide.app.description).toMatch(/HubSpot/);
  });

  it("reports generation_failed if the result cannot pass the schema", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const bad of [
      { id: "bad id", url: "https://developers.hubspot.com/x", title: "t", excerpt: "" },
      { id: "S1", url: "not a url", title: "t", excerpt: "" },
    ]) {
      expect(() => build(llmOutput(), { sources: [bad] })).toThrowError(expect.objectContaining({ code: "generation_failed" }));
    }
    spy.mockRestore();
  });
});

describe("template fields from the model (paths, outcomes, severities, Unknowns)", () => {
  const review = { ...claim(), howToCheck: "" };
  const path = (id: string, recommended: boolean) => ({ id, who: `Who ${id}`, setting: "Setting", review, steps: "1-2", recommended });

  it("keeps 2-3 paths with exactly one recommended, and drops a single path", () => {
    const two = build(llmOutput({ paths: [path("Own Account", false), path("public", false)] }));
    expect(two.paths?.map((p) => [p.id, p.recommended])).toEqual([["own-account", true], ["public", false]]);
    const both = build(llmOutput({ paths: [path("a", true), path("b", true), path("c", false), path("d", false)] }));
    expect(both.paths).toHaveLength(3);
    expect(both.paths!.filter((p) => p.recommended).map((p) => p.id)).toEqual(["a"]);
    expect(build(llmOutput({ paths: [path("a", true)] })).paths).toBeUndefined();
  });

  it("keeps step outcomes, notes and short code, and drops path ids that do not exist", () => {
    const output = llmOutput({ paths: [path("own", true), path("public", false)] }) as LlmGuideOutput;
    output.setupSteps = [
      {
        ...output.setupSteps[0],
        outcome: "The client ID is shown.",
        notes: "Edge case.",
        code: [{ label: "", value: "npm i", lang: "bash" }, { label: "", value: Array(16).fill("x").join("\n"), lang: "" }],
        paths: ["public", "ghost"],
        pathTag: "Public only",
      },
    ];
    const step = build(output).setupSteps[0];
    expect(step.outcome).toBe("The client ID is shown.");
    expect(step.notes).toBe("Edge case.");
    expect(step.code).toEqual([{ value: "npm i", lang: "bash" }]);
    expect(step.paths).toEqual(["public"]);
    expect(step.pathTag).toBe("Public only");
  });

  it("gives every Unknown a way to check it, and keeps a threshold only on provider waiting", () => {
    const output = llmOutput() as LlmGuideOutput;
    output.timeEstimate.activeSetup.threshold = "from zero to a first API call";
    output.timeEstimate.externalWaiting = { range: "2 weeks", basis: "documented", claim: { ...(claim() as LlmGuideOutput["readiness"]["rationale"]), howToCheck: "" }, threshold: "3 installs" };
    output.blockers = [{ ...(claim({ confidence: "unknown", sourceIds: [] }) as LlmGuideOutput["readiness"]["rationale"]), howToCheck: "", phase: "build", severity: "blocker", paths: [], watchOut: "" }];
    const guide = build(output);
    expect(guide.timeEstimate.activeSetup.threshold).toBeUndefined();
    expect(guide.timeEstimate.externalWaiting.threshold).toBe("3 installs");
    for (const c of allClaims(guide).filter((c) => c.confidence === "unknown")) expect(c.howToCheck).toBeTruthy();
    expect(guideSchema.safeParse(guide).success).toBe(true);
  });
});
