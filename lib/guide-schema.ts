/**
 * Single source of truth for the guide data shape.
 *
 * Three schemas live here:
 *  - `guideSchema`          the stored guide: curated JSON files and `guides.guide` in Supabase.
 *  - `llmGuideOutputSchema` the smaller shape the LLM is asked to produce (OpenAI strict mode).
 *  - `generateRequestSchema` the body of POST /api/generate.
 *
 * Why two guide schemas: OpenAI strict structured output cannot express things like
 * minimum lengths, URL formats or optional fields, so the LLM schema is deliberately plain.
 * The server then turns the LLM output into a full `Guide` (adds sources, counts, metadata,
 * and applies the verification rules in T12) and validates it with `guideSchema`.
 */
import { z } from "zod";

import { APP_CATEGORIES, type AppCategory } from "./categories";
export { APP_CATEGORIES, type AppCategory };

/** Shown on every guide. */
export const TESTING_STATEMENT =
  "Documentation only — not tested in provider portal.";

/* -------------------------------------------------------------------------- */
/* Shared vocabulary                                                           */
/* -------------------------------------------------------------------------- */

/**
 * Evidence labels. Shown as Tested, Documented, Inferred
 * and Unknown. The stored value "verified" is shown as Documented: the official docs state it.
 * "tested" means an agent did it and saw the result; it is set by the server from an agent
 * run, never by the model, and always carries that run's record.
 */
export const CONFIDENCE_LEVELS = ["tested", "verified", "inferred", "unknown"] as const;
/** The labels the model may use. "tested" only ever comes from a recorded agent run. */
export const LLM_CONFIDENCE_LEVELS = ["verified", "inferred", "unknown"] as const;
export const DIFFICULTY_LEVELS = ["Easy", "Medium", "Hard"] as const;
export const APPROVAL_VALUES = ["yes", "no", "conditional", "unknown"] as const;
export const OAUTH_SUPPORT_VALUES = ["supported", "not_established"] as const;
export const TIME_BASIS_VALUES = ["documented", "inferred"] as const;
export const REVIEW_IMPACTS = ["none", "sensitive review", "enhanced review", "restricted + assessment", "tier-limited"] as const;

export type Confidence = (typeof CONFIDENCE_LEVELS)[number];

/* -------------------------------------------------------------------------- */
/* Stored guide                                                                */
/* -------------------------------------------------------------------------- */

/** Short source id used in claims, e.g. "S1". The LLM cites ids, never URLs. */
const sourceIdSchema = z.string().regex(/^S\d+$/, 'Source id must look like "S1"');

const nonEmpty = z.string().trim().min(1);

/** What an agent actually ran for a Tested claim, and when. */
export const agentRunSchema = z.strictObject({
  at: z.iso.datetime(),
  command: nonEmpty,
  output: z.string().trim().min(1).max(2000),
});
export type AgentRun = z.infer<typeof agentRunSchema>;

export const claimSchema = z.strictObject({
  text: nonEmpty,
  confidence: z.enum(CONFIDENCE_LEVELS),
  sourceIds: z.array(sourceIdSchema),
  // One actionable sentence telling the developer how to settle an Unknown. Required on every
  // Unknown claim of a curated guide (see curatedGuideIssues); generated guides get one from the server.
  howToCheck: nonEmpty.optional(),
  // Tested claims only: what the agent ran and what came back.
  run: agentRunSchema.optional(),
});
export type Claim = z.infer<typeof claimSchema>;

/**
 * Which stage of the integration an item belongs to. Optional, and set only on curated guides
 * (generated guides omit it):
 *  - build:   needed to develop, configure or test the integration.
 *  - release: needed for public distribution, production use or provider approval.
 * An item that applies to both, or where the sources do not make the distinction clear, has none.
 */
export const PHASES = ["build", "release"] as const;
export type Phase = (typeof PHASES)[number];
const phaseSchema = z.enum(PHASES);

/** How much a risk matters. blocker: stops the build, installs or listing on that path. delay: costs time. note: worth knowing. */
export const SEVERITIES = ["blocker", "delay", "note"] as const;

/** Who does a step. */
export const STEP_OWNERS = ["agent", "you", "provider"] as const;
export type StepOwner = (typeof STEP_OWNERS)[number];
export type Severity = (typeof SEVERITIES)[number];

/** A copyable snippet shown under a step or prerequisite. At most 15 lines. */
export const codeSchema = z.strictObject({
  label: nonEmpty.optional(),
  value: nonEmpty.refine((v) => v.split("\n").length <= 15, "A code block may have at most 15 lines"),
  lang: nonEmpty.optional(),
  // Shown inside the step's "Why and edge cases" instead of in the visible body.
  detailsOnly: z.boolean().optional(),
});
export type CodeBlock = z.infer<typeof codeSchema>;

/** A claim that can also carry a phase (prerequisites and blockers). */
export const phasedClaimSchema = claimSchema.extend({
  phase: phaseSchema.optional(),
  // Curated guides only: a one-sentence version for the summary's "Could block you" list. The
  // full text above is always shown in Launch risks.
  watchOut: nonEmpty.optional(),
  // Blockers: how much it matters. Required on curated blockers.
  severity: z.enum(SEVERITIES).optional(),
  // Prerequisites: a command or value to copy.
  code: z.array(codeSchema).optional(),
  // Blockers: path ids this applies to, when not every path. Used to rank "Could block you".
  paths: z.array(z.string()).optional(),
});
export type PhasedClaim = z.infer<typeof phasedClaimSchema>;

/** One way to install the app (own account, a few known accounts, a public listing). */
export const pathSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]+$/),
  who: nonEmpty, // "Only my own HubSpot account"
  setting: nonEmpty, // "Private distribution, OAuth"
  review: claimSchema, // what review applies on this path, with its evidence
  steps: nonEmpty, // which steps apply, as shown: "1–10, then allowlist"
  recommended: z.boolean(),
});
export type InstallPath = z.infer<typeof pathSchema>;

/** A fact an AI agent builder needs: rate limits on reads, token lifetime, scope reach, AI-specific rules. */
export const agentNoteSchema = claimSchema.extend({ severity: z.enum(SEVERITIES).optional() });
export type AgentNote = z.infer<typeof agentNoteSchema>;

export const sourceSchema = z.strictObject({
  id: sourceIdSchema,
  // http(s) only: these are rendered as links, so no javascript: or data: URLs.
  url: z.url({ protocol: /^https?$/ }),
  title: nonEmpty,
  isOfficial: z.boolean(),
});
export type Source = z.infer<typeof sourceSchema>;

const timeEstimateSchema = z.strictObject({
  range: nonEmpty, // e.g. "30–60 minutes", or "Unknown"
  basis: z.enum(TIME_BASIS_VALUES),
  claim: claimSchema,
  // Waiting only: what must be true before the review can start, e.g. "10 active workspaces".
  threshold: nonEmpty.optional(),
});

const countsSchema = z.strictObject({
  // Absent on guides stored before agent runs existed, which have no Tested claims.
  tested: z.number().int().min(0).optional(),
  verified: z.number().int().min(0),
  inferred: z.number().int().min(0),
  unknown: z.number().int().min(0),
});

const nonEmptyList = <T extends z.ZodType>(item: T) => z.array(item).min(1);

const guideShapeSchema = z.strictObject({
  schemaVersion: z.literal(1),
  kind: z.enum(["curated", "generated"]),
  app: z.strictObject({
    name: nonEmpty,
    description: nonEmpty,
    website: z.url({ protocol: /^https?$/ }).nullable(),
    // Optional so guides saved before categories existed still validate; they browse under "Other".
    category: z.enum(APP_CATEGORIES).optional(),
    // Bare hostnames such as "api.slack.com". Set by the server, never by the LLM.
    officialDomains: z.array(
      z.string().regex(/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/),
    ),
  }),
  oauthSupport: z.enum(OAUTH_SUPPORT_VALUES),
  // Install paths, lowest friction first. Required (2–3, one recommended) on curated guides.
  paths: z.array(pathSchema).min(2).max(3).optional(),
  // One line under the path table, e.g. "You can switch to Marketplace later without interrupting installs."
  pathNote: claimSchema.optional(),
  // Curated guides only: the scopes listed are examples, not the full set. Generated guides omit it.
  scopesAreExamples: z.boolean().optional(),

  // The 10 sections of the standard guide. Lists are never empty:
  // missing information is stored as an explicit Unknown claim.
  // 1. Readiness Overview
  readiness: z.strictObject({
    difficulty: z.enum(DIFFICULTY_LEVELS),
    rationale: claimSchema,
  }),
  // 2. Time Estimate (active setup and external waiting, separately)
  timeEstimate: z.strictObject({
    activeSetup: timeEstimateSchema,
    externalWaiting: timeEstimateSchema,
  }),
  // 3. Prerequisites
  prerequisites: nonEmptyList(phasedClaimSchema),
  // 4. Setup Steps
  setupSteps: nonEmptyList(
    z.strictObject({
      order: z.number().int().min(1),
      title: nonEmpty,
      // The executable body: action, UI path or command, value to enter. About three sentences at most.
      detail: claimSchema,
      phase: phaseSchema.optional(),
      // What you see when the step is done ("Done when: …"). Required on curated guides.
      outcome: nonEmpty.optional(),
      // Why and edge cases, shown collapsed. Same evidence as `detail`.
      notes: nonEmpty.optional(),
      code: z.array(codeSchema).max(4).optional(),
      // Path ids this step applies to, when it does not apply to every path, and the tag shown.
      paths: z.array(z.string()).optional(),
      pathTag: nonEmpty.optional(),
      // Unknowns that affect this step, shown inline with how to check them.
      unknowns: z.array(claimSchema).optional(),
      // Who can do the step: a coding agent with a terminal (once you are signed in), you, or the
      // provider. Required on curated guides. A judgement from the docs, not a test.
      owner: z.enum(STEP_OWNERS).optional(),
      // Why an agent cannot do it ("needs your HubSpot login"). Set when the owner is not the agent.
      ownerReason: nonEmpty.optional(),
    }),
  ),
  // 5. Permissions & Scopes
  scopes: nonEmptyList(
    z.strictObject({
      scope: nonEmpty,
      purpose: claimSchema,
      // What requesting it adds to review. Curated guides fill it for every scope.
      reviewImpact: z.enum(REVIEW_IMPACTS).optional(),
    }),
  ),
  // 6. Approval Requirements
  approval: z.strictObject({
    required: z.enum(APPROVAL_VALUES),
    // Curated guides only: the one-line "who needs review and who doesn't" shown in the summary.
    // The full explanation stays in `summary` and `triggers`. Generated guides omit it.
    verdict: nonEmpty.optional(),
    summary: claimSchema,
    triggers: z.array(claimSchema),
  }),
  // 7. Potential Blockers
  blockers: nonEmptyList(phasedClaimSchema),
  // 8. Next Action
  nextAction: claimSchema,
  // For AI agents: facts that matter when an agent calls the API. Up to three researched notes (the generator's limit), plus room for one agent-tested finding.
  agentNotes: z.array(agentNoteSchema).max(4).optional(),
  // 9. Agent Assessment
  agentAssessment: z.strictObject({
    researched: z.array(nonEmpty),
    counts: countsSchema, // computed server-side from the claims above
    uncertainties: z.array(nonEmpty),
    testingStatement: z.literal(TESTING_STATEMENT),
  }),
  // 10. Sources
  sources: nonEmptyList(sourceSchema),

  meta: z.strictObject({
    generatedAt: z.iso.datetime().nullable(), // set on generated guides
    lastReviewedAt: z.iso.date().nullable(), // set on curated guides
    model: z.string().nullable(), // OpenAI model id; null for curated and mock
    mock: z.boolean(),
  }),
});

type GuideShape = z.infer<typeof guideShapeSchema>;

/** The stored guide, including cross-field checks (sources, Verified rules, counts, dates). */
export const guideSchema = guideShapeSchema.superRefine((guide, ctx) => {
  const issue = (message: string, path: (string | number)[]) =>
    ctx.addIssue({ code: "custom", message, path });

  // Sources: unique ids.
  const officialById = new Map<string, boolean>();
  guide.sources.forEach((source, i) => {
    if (officialById.has(source.id)) {
      issue(`Duplicate source id ${source.id}`, ["sources", i, "id"]);
    }
    officialById.set(source.id, source.isOfficial);
  });

  // Claims: cited sources must exist, and Verified needs an official source.
  for (const { claim, path } of claimsWithPaths(guide)) {
    for (const id of claim.sourceIds) {
      if (!officialById.has(id)) {
        issue(`Claim cites unknown source ${id}`, [...path, "sourceIds"]);
      }
    }
    if (
      claim.confidence === "verified" &&
      !claim.sourceIds.some((id) => officialById.get(id) === true)
    ) {
      issue("A Verified claim must cite at least one official source", [
        ...path,
        "confidence",
      ]);
    }
    // Tested means an agent ran it: the run record is the evidence, and only Tested claims have one.
    if ((claim.confidence === "tested") !== (claim.run !== undefined)) {
      issue("A Tested claim needs its agent run record, and only a Tested claim has one", [...path, "run"]);
    }
  }

  // Time estimates may only be "documented" when the claim itself is Verified.
  for (const key of ["activeSetup", "externalWaiting"] as const) {
    const estimate = guide.timeEstimate[key];
    if (estimate.basis === "documented" && estimate.claim.confidence !== "verified") {
      issue('A "documented" time estimate needs a Verified claim', [
        "timeEstimate",
        key,
        "basis",
      ]);
    }
  }

  // Counts must match the claims.
  const actual = countClaims(guide);
  const stored = guide.agentAssessment.counts;
  if (
    actual.tested !== (stored.tested ?? 0) ||
    actual.verified !== stored.verified ||
    actual.inferred !== stored.inferred ||
    actual.unknown !== stored.unknown
  ) {
    issue(
      `Counts do not match claims (expected tested ${actual.tested}, verified ${actual.verified}, inferred ${actual.inferred}, unknown ${actual.unknown})`,
      ["agentAssessment", "counts"],
    );
  }

  // Date metadata must match the guide kind.
  if (guide.kind === "generated" && guide.meta.generatedAt === null) {
    issue("A generated guide needs meta.generatedAt", ["meta", "generatedAt"]);
  }
  if (guide.kind === "curated" && guide.meta.lastReviewedAt === null) {
    issue("A curated guide needs meta.lastReviewedAt", ["meta", "lastReviewedAt"]);
  }
});
export type Guide = GuideShape;

/* -------------------------------------------------------------------------- */
/* Claim helpers                                                               */
/* -------------------------------------------------------------------------- */

type ClaimLocation = { claim: Claim; path: (string | number)[] };

/** Every claim in a guide, with its path (for error messages and counting). */
function claimsWithPaths(guide: GuideShape): ClaimLocation[] {
  return [
    { claim: guide.readiness.rationale, path: ["readiness", "rationale"] },
    { claim: guide.timeEstimate.activeSetup.claim, path: ["timeEstimate", "activeSetup", "claim"] },
    { claim: guide.timeEstimate.externalWaiting.claim, path: ["timeEstimate", "externalWaiting", "claim"] },
    ...guide.prerequisites.map((claim, i) => ({ claim, path: ["prerequisites", i] })),
    ...guide.setupSteps.map((step, i) => ({ claim: step.detail, path: ["setupSteps", i, "detail"] })),
    ...guide.scopes.map((scope, i) => ({ claim: scope.purpose, path: ["scopes", i, "purpose"] })),
    { claim: guide.approval.summary, path: ["approval", "summary"] },
    ...guide.approval.triggers.map((claim, i) => ({ claim, path: ["approval", "triggers", i] })),
    ...guide.blockers.map((claim, i) => ({ claim, path: ["blockers", i] })),
    { claim: guide.nextAction, path: ["nextAction"] },
    ...(guide.paths ?? []).map((p, i) => ({ claim: p.review, path: ["paths", i, "review"] })),
    ...(guide.pathNote ? [{ claim: guide.pathNote, path: ["pathNote"] }] : []),
    ...guide.setupSteps.flatMap((step, i) =>
      (step.unknowns ?? []).map((claim, j) => ({ claim, path: ["setupSteps", i, "unknowns", j] })),
    ),
    ...(guide.agentNotes ?? []).map((claim, i) => ({ claim, path: ["agentNotes", i] })),
  ];
}

/** Every claim in a guide. */
export function allClaims(guide: Guide): Claim[] {
  return claimsWithPaths(guide).map((c) => c.claim);
}

/** How many claims carry each confidence label. */
export function countClaims(guide: Guide): Record<Confidence, number> {
  const counts: Record<Confidence, number> = { tested: 0, verified: 0, inferred: 0, unknown: 0 };
  for (const claim of allClaims(guide)) counts[claim.confidence] += 1;
  return counts;
}

/* -------------------------------------------------------------------------- */
/* LLM output (OpenAI strict structured output)                                */
/* -------------------------------------------------------------------------- */

// Strict-mode rules: every field required, optional values expressed as nullable,
// fixed values as enums, and none of the keywords strict mode rejects
// (minLength, minItems, format, pattern, ...). Validation happens in `guideSchema`.
const llmClaimSchema = z.object({
  text: z.string(),
  confidence: z.enum(LLM_CONFIDENCE_LEVELS),
  sourceIds: z.array(z.string()), // "S1".."S5"; the server drops ids it did not provide
  howToCheck: z.string(), // for "unknown" claims: one actionable sentence; "" otherwise
});

const llmTimeEstimateSchema = z.object({
  range: z.string(),
  basis: z.enum(TIME_BASIS_VALUES),
  claim: llmClaimSchema,
  threshold: z.string(), // waiting only: what must be true before review can start; "" if none
});

const llmCodeSchema = z.object({ label: z.string(), value: z.string(), lang: z.string() });

/**
 * What the LLM is asked to write. It never supplies sources, official domains,
 * counts, the testing statement or metadata: the server owns those.
 */
export const llmGuideOutputSchema = z.object({
  app: z.object({
    name: z.string(),
    description: z.string(),
    category: z.enum(APP_CATEGORIES),
  }),
  oauthSupport: z.enum(OAUTH_SUPPORT_VALUES),
  readiness: z.object({
    difficulty: z.enum(DIFFICULTY_LEVELS),
    rationale: llmClaimSchema,
  }),
  timeEstimate: z.object({
    activeSetup: llmTimeEstimateSchema,
    externalWaiting: llmTimeEstimateSchema,
  }),
  paths: z.array(
    z.object({
      id: z.string(),
      who: z.string(),
      setting: z.string(),
      review: llmClaimSchema,
      steps: z.string(),
      recommended: z.boolean(),
    }),
  ),
  pathNote: llmClaimSchema.nullable(),
  prerequisites: z.array(llmClaimSchema.extend({ phase: z.enum(PHASES), code: z.array(llmCodeSchema) })),
  setupSteps: z.array(
    z.object({
      // Plain number: `.int()` adds min/max bounds that strict mode may reject.
      // `guideSchema` enforces an integer >= 1 after the server renumbers the steps.
      order: z.number(),
      title: z.string(),
      detail: llmClaimSchema,
      phase: z.enum(PHASES),
      outcome: z.string(),
      notes: z.string(),
      code: z.array(llmCodeSchema),
      paths: z.array(z.string()), // [] when the step applies to every path
      pathTag: z.string(),
      unknowns: z.array(llmClaimSchema),
      owner: z.enum(STEP_OWNERS),
      ownerReason: z.string(), // why an agent cannot do it; "" when the owner is "agent"
    }),
  ),
  scopes: z.array(
    z.object({
      scope: z.string(),
      purpose: llmClaimSchema,
      reviewImpact: z.enum(REVIEW_IMPACTS),
    }),
  ),
  approval: z.object({
    required: z.enum(APPROVAL_VALUES),
    summary: llmClaimSchema,
    triggers: z.array(llmClaimSchema),
  }),
  blockers: z.array(
    llmClaimSchema.extend({
      phase: z.enum(PHASES),
      severity: z.enum(SEVERITIES),
      paths: z.array(z.string()),
      watchOut: z.string(),
    }),
  ),
  nextAction: llmClaimSchema,
  agentNotes: z.array(llmClaimSchema.extend({ severity: z.enum(SEVERITIES) })),
  agentAssessment: z.object({
    researched: z.array(z.string()),
    uncertainties: z.array(z.string()),
  }),
});
export type LlmGuideOutput = z.infer<typeof llmGuideOutputSchema>;

/* -------------------------------------------------------------------------- */
/* API request                                                                 */
/* -------------------------------------------------------------------------- */

/** Body of POST /api/generate. Further normalisation (URL vs name) is added in T11. */
export const generateRequestSchema = z.strictObject({
  // The app name, or (as before) a website when no name was given.
  input: z.string().trim().min(2).max(100),
  // Optional official website. With a name in `input`, the name is kept as the app's name.
  website: z.string().trim().min(2).max(100).optional(),
  // true = generate even if the input matches a curated app.
  force: z.boolean().optional(),
});
export type GenerateRequest = z.infer<typeof generateRequestSchema>;

/* -------------------------------------------------------------------------- */
/* Curated guide rules (fail the build)                                        */
/* -------------------------------------------------------------------------- */

/**
 * Rules every curated guide must meet beyond `guideSchema` (stored generated guides predate
 * some fields, so the stored schema keeps them optional). Returns one message per problem.
 */
export function curatedGuideIssues(guide: Guide): string[] {
  const issues: string[] = [];
  if (!guide.app.category) issues.push("app: missing category");
  const paths = guide.paths ?? [];
  if (paths.length < 2 || paths.length > 3) issues.push("paths: need 2 or 3 install paths");
  if (paths.filter((p) => p.recommended).length !== 1) issues.push("paths: exactly one must be recommended");
  const ids = new Set(paths.map((p) => p.id));
  guide.setupSteps.forEach((step, i) => {
    if (!step.outcome) issues.push(`setupSteps.${i}: missing outcome ("Done when")`);
    for (const id of step.paths ?? []) if (!ids.has(id)) issues.push(`setupSteps.${i}.paths: unknown path "${id}"`);
    if (step.paths && !step.pathTag) issues.push(`setupSteps.${i}: a step limited to some paths needs a pathTag`);
    if (!step.owner) issues.push(`setupSteps.${i}: missing owner (agent, you or provider)`);
    if (step.owner && step.owner !== "agent" && !step.ownerReason) {
      issues.push(`setupSteps.${i}: a step an agent cannot do needs ownerReason`);
    }
  });
  guide.blockers.forEach((b, i) => {
    for (const id of b.paths ?? []) if (!ids.has(id)) issues.push(`blockers.${i}.paths: unknown path "${id}"`);
    if (!b.phase) issues.push(`blockers.${i}: missing phase`);
    if (!b.severity) issues.push(`blockers.${i}: missing severity`);
    if (b.confidence === "unknown") issues.push(`blockers.${i}: an Unknown belongs with the step or prerequisite it affects, not in the risks`);
  });
  guide.scopes.forEach((sc, i) => {
    if (!sc.reviewImpact) issues.push(`scopes.${i}: missing reviewImpact`);
  });
  claimsWithPaths(guide).forEach(({ claim, path }) => {
    if (claim.confidence === "unknown" && !claim.howToCheck) issues.push(`${path.join(".")}: Unknown claim needs howToCheck`);
  });
  return issues;
}
