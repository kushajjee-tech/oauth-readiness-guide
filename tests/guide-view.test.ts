import { describe, expect, it } from "vitest";
import { listCuratedGuides } from "@/lib/curated";
import { guideSchema, type Claim, type Guide, type PhasedClaim } from "@/lib/guide-schema";
import { dashRange, isResearchGap, provenanceText, shortTimeRange, splitBlockers, splitLead, whoDoesWhat, LEAD_MAX_CHARS } from "@/lib/guide-view";

const claim = (over: Partial<PhasedClaim> = {}): PhasedClaim => ({ text: "A thing.", confidence: "verified", sourceIds: ["S1"], ...over });

describe("splitLead", () => {
  it("returns the first sentence and the rest, which together are the whole text", () => {
    const text = "Create a Slack app in app settings and add the bot scopes you need. Then install it to a test workspace.";
    const { lead, rest } = splitLead(text);
    expect(lead).toBe("Create a Slack app in app settings and add the bot scopes you need.");
    expect(rest).toBe("Then install it to a test workspace.");
    expect(`${lead} ${rest}`).toBe(text);
  });
  it("uses the whole text as the lead when a lead would be longer than the preview limit, so nothing is cut", () => {
    const long = `${"word ".repeat(LEAD_MAX_CHARS / 4)}end of one very long sentence that goes past the limit. Second sentence here.`;
    const { lead, rest } = splitLead(long);
    expect(rest).toBeNull();
    expect(lead).toBe(long.trim());
  });
  it("keeps the whole text as the lead when there is no safe sentence break", () => {
    expect(splitLead("No break here at all")).toEqual({ lead: "No break here at all", rest: null });
  });
  it("never splits inside a URL or after an abbreviation", () => {
    const { lead } = splitLead("Go to https://api.slack.com/apps and click Create New App, e.g. Pick features. Next step is to name it.");
    expect(lead).toBe("Go to https://api.slack.com/apps and click Create New App, e.g. Pick features.");
  });
});

describe("research gaps and blockers", () => {
  it("a research gap is Unknown with no source; Unknown with a source is a real blocker", () => {
    expect(isResearchGap(claim({ confidence: "unknown", sourceIds: [] }))).toBe(true);
    expect(isResearchGap(claim({ confidence: "unknown", sourceIds: ["S2"] }))).toBe(false);
    expect(isResearchGap(claim({ confidence: "inferred", sourceIds: [] }))).toBe(false);
  });
  it("splits blockers into risks and gaps, in data order, keeping each one's position", () => {
    const blockers = [claim({ text: "a" }), claim({ text: "b", confidence: "unknown", sourceIds: [] }), claim({ text: "c" })];
    const { risks, gaps } = splitBlockers(blockers);
    expect(risks.map((r) => [r.claim.text, r.index])).toEqual([["a", 0], ["c", 2]]);
    expect(gaps.map((g) => [g.claim.text, g.index])).toEqual([["b", 1]]);
  });
});

describe("provenanceText", () => {
  const slack = listCuratedGuides().find((e) => e.slug === "slack")!.guide;
  it("curated: counts the official sources", () => {
    expect(provenanceText(slack)).toBe(`Curated · ${slack.sources.length} official sources`);
  });
  it("generated: says how many pages were official only when some were not", () => {
    const all = { ...slack, kind: "generated" as const };
    expect(provenanceText(all)).toBe(`AI-generated from ${slack.sources.length} official documentation pages`);
    const mixed = { ...all, sources: all.sources.map((s, i) => ({ ...s, isOfficial: i === 0 })) };
    expect(provenanceText(mixed)).toBe(`AI-generated from ${slack.sources.length} documentation pages (1 official)`);
  });
});

describe("phase field", () => {
  const base = structuredClone(listCuratedGuides()[0].guide) as Guide;
  const parse = (g: unknown) => guideSchema.safeParse(g);

  it("accepts build and release on steps, prerequisites and blockers, and rejects anything else", () => {
    expect(parse(base).success).toBe(true);
    const bad = structuredClone(base) as Guide;
    (bad.setupSteps[0] as { phase?: string }).phase = "later";
    expect(parse(bad).success).toBe(false);
    const bad2 = structuredClone(base) as Guide;
    (bad2.blockers[0] as { phase?: string }).phase = "ship";
    expect(parse(bad2).success).toBe(false);
  });
  it("is optional: a guide without any phase is valid (generated guides omit it)", () => {
    const plain = structuredClone(base) as Guide;
    for (const step of plain.setupSteps) delete step.phase;
    for (const c of [...plain.prerequisites, ...plain.blockers] as Claim[] & { phase?: unknown }[]) delete (c as { phase?: unknown }).phase;
    expect(parse(plain).success).toBe(true);
  });
  it("does not allow other new fields on a claim", () => {
    const bad = structuredClone(base) as Guide;
    (bad.blockers[0] as unknown as { severity: string }).severity = "high";
    expect(parse(bad).success).toBe(false);
  });
});

describe("shortTimeRange", () => {
  it("drops a trailing explanatory bracket and a leading 'About', and keeps the range", () => {
    expect(shortTimeRange("About 1–2 hours (Testing status: project, consent screen)")).toBe("1–2 hours");
    expect(shortTimeRange("About 30–60 minutes")).toBe("30–60 minutes");
    expect(shortTimeRange("1-2 hours")).toBe("1–2 hours"); // one dash style everywhere
  });

  it("dashRange only joins numbers, never words", () => {
    expect(dashRange("1 - 2 weeks, then 6-10 weeks")).toBe("1–2 weeks, then 6–10 weeks");
    expect(dashRange("Up to 10 business days; built-in review")).toBe("Up to 10 business days; built-in review");
  });
});

describe("approval verdict, watch-out text and example-scope flag", () => {
  const base = structuredClone(listCuratedGuides()[0].guide) as Guide;
  const parse = (g: unknown) => guideSchema.safeParse(g);

  it("are optional, so a generated guide without them is valid", () => {
    const plain = structuredClone(base) as Guide;
    delete plain.approval.verdict;
    delete plain.scopesAreExamples;
    for (const b of plain.blockers) delete (b as { watchOut?: string }).watchOut;
    expect(parse(plain).success).toBe(true);
  });
  it("reject an empty verdict or watch-out", () => {
    const a = structuredClone(base) as Guide;
    a.approval.verdict = "";
    expect(parse(a).success).toBe(false);
    const b = structuredClone(base) as Guide;
    (b.blockers[0] as { watchOut?: string }).watchOut = "";
    expect(parse(b).success).toBe(false);
  });
});

describe("whoDoesWhat", () => {
  type Step = Guide["setupSteps"][number];
  const step = (order: number, owner?: Step["owner"], ownerReason?: string) =>
    ({ ...listCuratedGuides()[0].guide.setupSteps[0], order, owner, ownerReason }) as Step;

  it("is null when any step has no owner", () => {
    expect(whoDoesWhat([step(1, "you"), step(2)])).toBeNull();
  });

  it("counts owners and names where an agent takes over and where it stops", () => {
    const result = whoDoesWhat([step(1, "you", "Needs your account."), step(2, "agent"), step(3, "provider", "Review by the provider.")]);
    expect(result?.counts).toEqual({ agent: 1, you: 1, provider: 1 });
    expect(result?.handoff).toBe(
      "You do step 1 first: Needs your account. Then an agent can take over at step 2 until step 3: Review by the provider.",
    );
  });

  it("says so when no step can go to an agent", () => {
    expect(whoDoesWhat([step(1, "you")])?.handoff).toMatch(/No step can be handed to an agent/);
  });

  it("every curated guide gives every step an owner", () => {
    for (const g of listCuratedGuides()) expect(whoDoesWhat(g.guide.setupSteps)).not.toBeNull();
  });
});
