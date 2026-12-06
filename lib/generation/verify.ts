/**
 * Turns the model's output into a stored guide.
 *
 * The model is not trusted for anything that decides how much a claim can be believed:
 *  - it cites sources by id only; ids we did not retrieve are dropped, so a made-up
 *    source is impossible;
 *  - "Verified" is kept only when a cited source is on an official domain that the
 *    server worked out itself; otherwise the claim becomes "Inferred";
 *  - missing sections become explicit Unknown claims, so gaps stay visible;
 *  - counts, the source list and the testing statement are computed here.
 */
import {
  TESTING_STATEMENT,
  countClaims,
  guideSchema,
  type Claim,
  type CodeBlock,
  type Guide,
  type InstallPath,
  type LlmGuideOutput,
  type PhasedClaim,
} from "@/lib/guide-schema";
import { DEFAULT_HOW_TO_CHECK } from "@/lib/guide-view";
import { PipelineError, type RetrievedSource } from "./types";
import { isOfficialUrl } from "./official-domains";

export type VerifyInput = {
  output: LlmGuideOutput;
  sources: RetrievedSource[];
  /** From `resolveOfficialDomains`, never from the model. */
  officialDomains: string[];
  /** Name the user asked for, used if the model gave none. */
  appName: string;
  /** The name exactly as the user typed it, if they typed one. It is the guide's name; the model's spelling is not used. */
  typedName?: string | null;
  /** Website the user typed, if any. */
  website: string | null;
  model: string | null;
  mock: boolean;
  now: Date;
};

const unknownClaim = (text: string): Claim => ({
  text,
  confidence: "unknown",
  sourceIds: [],
  howToCheck: DEFAULT_HOW_TO_CHECK,
});

type LlmClaim = { text: string; confidence: Claim["confidence"]; sourceIds: string[]; howToCheck?: string };

/** Code the model wrote: non-empty, at most 15 lines, at most 4 blocks. */
function cleanCode(blocks: { label: string; value: string; lang: string }[]): CodeBlock[] | undefined {
  const out = blocks
    .filter((b) => b.value.trim() && b.value.trim().split("\n").length <= 15)
    .slice(0, 4)
    .map((b) => ({
      ...(b.label.trim() ? { label: b.label.trim() } : {}),
      value: b.value.trim(),
      ...(b.lang.trim() ? { lang: b.lang.trim() } : {}),
    }));
  return out.length > 0 ? out : undefined;
}

/** 2–3 install paths with exactly one recommended, or none. */
function cleanPaths(paths: LlmGuideOutput["paths"], fix: (c: LlmClaim) => Claim): InstallPath[] | undefined {
  const seen = new Set<string>();
  const kept = paths
    .filter((p) => p.who.trim() && p.setting.trim() && p.review.text.trim())
    .map((p, i) => {
      let id = p.id.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "") || `path-${i + 1}`;
      if (seen.has(id)) id = `${id}-${i + 1}`;
      seen.add(id);
      return {
        id,
        who: p.who.trim(),
        setting: p.setting.trim(),
        review: fix(p.review),
        steps: p.steps.trim() || "All",
        recommended: p.recommended,
      };
    })
    .slice(0, 3);
  if (kept.length < 2) return undefined;
  // Exactly one recommended: the model's first pick, or the first (lowest-friction) path.
  const first = Math.max(0, kept.findIndex((p) => p.recommended));
  return kept.map((p, i) => ({ ...p, recommended: i === first }));
}

export function buildVerifiedGuide(input: VerifyInput): Guide {
  const { output, officialDomains } = input;
  const officialById = new Map(input.sources.map((s) => [s.id, isOfficialUrl(s.url, officialDomains)]));

  /** Clean one claim: drop unknown source ids, and keep Verified only with an official source. */
  const fixClaim = (claim: LlmClaim | undefined, missingText: string): Claim => {
    const text = claim?.text.trim();
    if (!claim || !text) return unknownClaim(missingText);
    const sourceIds = [...new Set(claim.sourceIds.map((id) => id.trim().toUpperCase()))].filter((id) =>
      officialById.has(id),
    );
    const cites = (official: boolean) => sourceIds.some((id) => officialById.get(id) === official);
    const confidence = claim.confidence === "verified" && !cites(true) ? "inferred" : claim.confidence;
    // Every Unknown says how to settle it; the model's sentence if it wrote one.
    if (confidence === "unknown") return { text, confidence, sourceIds, howToCheck: claim.howToCheck?.trim() || DEFAULT_HOW_TO_CHECK };
    return { text, confidence, sourceIds };
  };
  const fix = (c: LlmClaim) => fixClaim(c, "");

  const fixList = <T extends LlmClaim>(claims: T[], missingText: string, extra?: (c: T) => Partial<PhasedClaim>): PhasedClaim[] => {
    const fixed = claims.filter((c) => c.text.trim()).map((c) => ({ ...fixClaim(c, missingText), ...extra?.(c) }));
    return fixed.length > 0 ? fixed : [unknownClaim(missingText)];
  };

  const fixTime = (estimate: LlmGuideOutput["timeEstimate"]["activeSetup"], what: string, withThreshold = false) => {
    const claim = fixClaim(estimate.claim, `No documentation found for ${what}.`);
    // Only provider waiting has a threshold ("10 active installs"); anything else the model put there is dropped.
    const threshold = withThreshold ? estimate.threshold?.trim() : undefined;
    return {
      // An Unknown claim must not come with a confident-looking figure.
      range: claim.confidence === "unknown" ? "Unknown" : estimate.range.trim() || "Unknown",
      // "Documented" is only allowed when the claim itself is Verified.
      basis: claim.confidence === "verified" && estimate.basis === "documented" ? ("documented" as const) : ("inferred" as const),
      claim,
      ...(threshold && claim.confidence !== "unknown" ? { threshold } : {}),
    };
  };

  const paths = cleanPaths(output.paths ?? [], fix);
  const pathIds = new Set((paths ?? []).map((p) => p.id));
  /** Path ids that exist; none when the item applies to every path. */
  const keepPaths = (ids: string[] | undefined) => {
    const kept = (ids ?? []).map((id) => id.toLowerCase().trim()).filter((id) => pathIds.has(id));
    return kept.length > 0 && kept.length < pathIds.size ? kept : undefined;
  };

  // Who does a step. A step the model gives to "you" or the provider without a reason keeps its
  // owner; a bare "agent" never carries a reason.
  const ownerOf = (s: (typeof output.setupSteps)[number]) => {
    if (!s.owner) return {};
    const reason = s.ownerReason?.trim();
    return s.owner === "agent" || !reason ? { owner: s.owner } : { owner: s.owner, ownerReason: reason.slice(0, 120) };
  };
  const steps = output.setupSteps
    .filter((s) => s.title.trim())
    .sort((a, b) => a.order - b.order)
    .map((s, i) => {
      const stepPaths = keepPaths(s.paths);
      const unknowns = (s.unknowns ?? []).filter((u) => u.text.trim()).map((u) => ({ ...fix(u), confidence: "unknown" as const, howToCheck: u.howToCheck?.trim() || DEFAULT_HOW_TO_CHECK }));
      return {
        order: i + 1,
        title: s.title.trim(),
        detail: fixClaim(s.detail, "No documentation found for this step."),
        ...(s.phase ? { phase: s.phase } : {}),
        ...(s.outcome?.trim() ? { outcome: s.outcome.trim() } : {}),
        ...(s.notes?.trim() ? { notes: s.notes.trim() } : {}),
        ...(cleanCode(s.code ?? []) ? { code: cleanCode(s.code ?? []) } : {}),
        ...(stepPaths ? { paths: stepPaths, pathTag: s.pathTag?.trim() || "Some paths only" } : {}),
        ...(unknowns.length > 0 ? { unknowns } : {}),
        ...ownerOf(s),
      };
    });
  const scopes = output.scopes
    .filter((s) => s.scope.trim())
    .map((s) => ({
      scope: s.scope.trim(),
      purpose: fixClaim(s.purpose, "No documentation found for this scope."),
      ...(s.reviewImpact ? { reviewImpact: s.reviewImpact } : {}),
    }));

  const approvalSummary = fixClaim(output.approval.summary, "No official documentation found for approval requirements.");
  const approvalKnown = approvalSummary.confidence !== "unknown";
  const approvalRequired = approvalKnown ? output.approval.required : "unknown";
  const triggers =
    output.approval.triggers.some((t) => t.text.trim()) || approvalRequired === "no"
      ? output.approval.triggers.filter((t) => t.text.trim()).map((t) => fixClaim(t, ""))
      : [unknownClaim("No official documentation found for what triggers a review.")];

  const body = {
    app: {
      name: input.typedName?.trim().slice(0, 100) || output.app.name.trim().slice(0, 100) || input.appName,
      description: output.app.description.trim().slice(0, 600) || `OAuth integration readiness for ${input.appName}.`,
      category: output.app.category,
      website: input.website,
      officialDomains,
    },
    oauthSupport: output.oauthSupport,
    readiness: {
      difficulty: output.readiness.difficulty,
      rationale: fixClaim(output.readiness.rationale, "No documentation found to judge how difficult setup is."),
    },
    timeEstimate: {
      activeSetup: fixTime(output.timeEstimate.activeSetup, "the hands-on setup time"),
      externalWaiting: fixTime(output.timeEstimate.externalWaiting, "review or approval waiting time", true),
    },
    ...(paths ? { paths } : {}),
    ...(paths && output.pathNote?.text.trim() ? { pathNote: fix(output.pathNote) } : {}),
    prerequisites: fixList(output.prerequisites, "No official documentation found for prerequisites.", (c) => ({
      ...(c.phase ? { phase: c.phase } : {}),
      ...(cleanCode(c.code ?? []) ? { code: cleanCode(c.code ?? []) } : {}),
    })),
    setupSteps:
      steps.length > 0
        ? steps
        : [{ order: 1, title: "Setup steps not established", detail: unknownClaim("No documentation found for the setup steps.") }],
    scopes:
      scopes.length > 0
        ? scopes
        : [{ scope: "Not established", purpose: unknownClaim("No documentation found for the permissions or scopes.") }],
    approval: { required: approvalRequired, summary: approvalSummary, triggers },
    blockers: fixList(output.blockers, "No documentation found for potential blockers.", (c) => ({
      ...(c.phase ? { phase: c.phase } : {}),
      ...(c.severity ? { severity: c.severity } : {}),
      ...(keepPaths(c.paths) ? { paths: keepPaths(c.paths) } : {}),
      ...(c.watchOut?.trim() ? { watchOut: c.watchOut.trim() } : {}),
    })),
    nextAction: fixClaim(output.nextAction, "No documentation found to recommend a next action."),
    ...((output.agentNotes ?? []).some((n) => n.text.trim())
      ? {
          agentNotes: (output.agentNotes ?? [])
            .filter((n) => n.text.trim())
            .slice(0, 3)
            .map((n) => ({ ...fix(n), ...(n.severity ? { severity: n.severity } : {}) })),
        }
      : {}),
  };

  // Cited sources only. If nothing was cited, list everything that was retrieved.
  const cited = new Set<string>();
  const collect = (c: Claim) => c.sourceIds.forEach((id) => cited.add(id));
  [
    body.readiness.rationale,
    body.timeEstimate.activeSetup.claim,
    body.timeEstimate.externalWaiting.claim,
    ...body.prerequisites,
    ...body.setupSteps.map((s) => s.detail),
    ...body.scopes.map((s) => s.purpose),
    body.approval.summary,
    ...body.approval.triggers,
    ...body.blockers,
    body.nextAction,
    ...(body.paths ?? []).map((p) => p.review),
    ...(body.pathNote ? [body.pathNote] : []),
    ...body.setupSteps.flatMap((s) => s.unknowns ?? []),
    ...(body.agentNotes ?? []),
  ].forEach(collect);
  const listed = input.sources.filter((s) => cited.has(s.id));
  const sources = (listed.length > 0 ? listed : input.sources).map((s) => ({
    id: s.id,
    url: s.url,
    title: s.title.trim() || s.url,
    isOfficial: officialById.get(s.id) === true,
  }));

  const uncertainties = output.agentAssessment.uncertainties.map((u) => u.trim()).filter(Boolean);
  if (officialDomains.length === 0) {
    uncertainties.unshift(
      "Official documentation could not be established for this app, so no claim is marked Verified. Entering the provider's website gives a stronger check.",
    );
  }
  const researched = output.agentAssessment.researched.map((r) => r.trim()).filter(Boolean);
  if (researched.length === 0) researched.push(`Reviewed ${input.sources.length} web source(s); see Sources.`);

  const draft = {
    schemaVersion: 1 as const,
    kind: "generated" as const,
    ...body,
    agentAssessment: {
      researched,
      counts: { verified: 0, inferred: 0, unknown: 0 },
      uncertainties,
      testingStatement: TESTING_STATEMENT,
    },
    sources,
    meta: { generatedAt: input.now.toISOString(), lastReviewedAt: null, model: input.model, mock: input.mock },
  };

  // Counts are computed from the cleaned claims, never taken from the model.
  draft.agentAssessment.counts = countClaims(draft as unknown as Guide);
  const result = guideSchema.safeParse(draft);
  if (!result.success) {
    console.error("[generate] Verified guide failed schema validation:", result.error.issues.slice(0, 5));
    throw new PipelineError("generation_failed", "the verified guide did not pass schema validation");
  }
  return result.data;
}
