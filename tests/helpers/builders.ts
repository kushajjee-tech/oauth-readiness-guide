import type { Claim, LlmGuideOutput } from "@/lib/guide-schema";
import type { RetrievedSource } from "@/lib/generation/types";

export const claim = (over: Partial<Claim> = {}): Claim => ({
  text: "A claim.",
  confidence: "verified",
  sourceIds: ["S1"],
  ...over,
});

/** Three retrieved sources: S1 and S2 on hubspot.com, S3 on an unrelated blog. */
export const sources = (): RetrievedSource[] => [
  { id: "S1", url: "https://developers.hubspot.com/docs/oauth", title: "OAuth", excerpt: "x" },
  { id: "S2", url: "https://knowledge.hubspot.com/scopes", title: "Scopes", excerpt: "x" },
  { id: "S3", url: "https://medium.com/@someone/hubspot-oauth", title: "A blog post", excerpt: "x" },
];

/** A complete, valid model output in which every claim cites official source S1. */
/** Overrides may use the stored claim shape; `withModelDefaults` adds the fields the model must always send. */
type LooseOutput = { [K in keyof LlmGuideOutput]?: unknown };

export function llmOutput(over: LooseOutput = {}): LlmGuideOutput {
  const c = claim();
  const base = {
    app: { name: "HubSpot", description: "CRM platform.", category: "CRM & Sales" },
    oauthSupport: "supported",
    paths: [],
    pathNote: null,
    readiness: { difficulty: "Medium", rationale: c },
    timeEstimate: {
      activeSetup: { range: "1-2 hours", basis: "documented", claim: c },
      externalWaiting: { range: "Unknown", basis: "inferred", claim: claim({ confidence: "unknown", sourceIds: [] }) },
    },
    prerequisites: [c],
    setupSteps: [{ order: 1, title: "Register an app", detail: c }],
    scopes: [{ scope: "crm.read", purpose: c }],
    approval: { required: "conditional", summary: c, triggers: [c] },
    blockers: [c],
    nextAction: c,
    agentNotes: [],
    agentAssessment: { researched: ["docs"], uncertainties: ["none"] },
    ...over,
  };
  return withModelDefaults(base) as LlmGuideOutput;
}

/**
 * Fills the fields the model must always send (strict structured output) with empty values,
 * so tests can describe only what they care about.
 */
export function withModelDefaults(output: Record<string, unknown>): unknown {
  const o = structuredClone(output) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const fillClaim = (c: Record<string, unknown> | null) => {
    if (c && typeof c === "object" && "text" in c && "confidence" in c && !("howToCheck" in c)) c.howToCheck = "";
    return c;
  };
  for (const k of ["activeSetup", "externalWaiting"]) {
    const t = o.timeEstimate?.[k];
    if (t) {
      t.threshold ??= "";
      fillClaim(t.claim);
    }
  }
  o.paths ??= [];
  o.pathNote ??= null;
  o.agentNotes ??= [];
  fillClaim(o.readiness?.rationale);
  fillClaim(o.pathNote);
  fillClaim(o.nextAction);
  fillClaim(o.approval?.summary);
  o.approval?.triggers?.forEach(fillClaim);
  o.paths.forEach((p: Record<string, unknown>) => fillClaim(p.review as Record<string, unknown>));
  o.prerequisites = (o.prerequisites ?? []).map((c: Record<string, unknown>) => ({ phase: "build", code: [], ...fillClaim({ ...c }) }));
  o.blockers = (o.blockers ?? []).map((c: Record<string, unknown>) => ({
    phase: "build",
    severity: "delay",
    paths: [],
    watchOut: "",
    ...fillClaim({ ...c }),
  }));
  o.agentNotes = o.agentNotes.map((c: Record<string, unknown>) => ({ severity: "note", ...fillClaim({ ...c }) }));
  o.setupSteps = (o.setupSteps ?? []).map((s: Record<string, unknown>) => ({
    phase: "build",
    outcome: "",
    notes: "",
    code: [],
    paths: [],
    pathTag: "",
    unknowns: [],
    owner: "you",
    ownerReason: "needs your login",
    ...s,
    detail: fillClaim({ ...(s.detail as Record<string, unknown>) }),
  }));
  o.scopes = (o.scopes ?? []).map((s: Record<string, unknown>) => ({
    reviewImpact: "none",
    ...s,
    purpose: fillClaim({ ...(s.purpose as Record<string, unknown>) }),
  }));
  return o;
}

/**
 * A stand-in for the guide library in PipelineDeps. Records "start" and "save" in `calls`
 * (when given), keeps every finished guide in `saved`, and every failed run in `failed`.
 */
export function libraryStub(
  options: { calls?: string[]; state?: "generating" | "ready" | "none"; saveError?: Error; startError?: Error } = {},
) {
  const started: { appInput: string; meta: import("@/lib/library").LibraryMeta }[] = [];
  const saved: { appInput: string; guide: import("@/lib/guide-schema").Guide }[] = [];
  const failed: string[] = [];
  const library: import("@/lib/generation/pipeline").PipelineDeps["library"] = {
    state: async () => options.state ?? "none",
    start: async (appInput, meta) => {
      options.calls?.push("start");
      if (options.startError) throw options.startError;
      started.push({ appInput, meta });
      return "11111111-2222-4333-8444-555555555555";
    },
    finish: async (_id, _meta, guide) => {
      options.calls?.push("save");
      if (options.saveError) throw options.saveError;
      saved.push({ appInput: started.at(-1)!.appInput, guide });
    },
    fail: async (_id, _meta, code) => {
      failed.push(code);
    },
  };
  return { library, started, saved, failed };
}
