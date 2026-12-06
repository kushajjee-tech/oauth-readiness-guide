/**
 * The generation workflow (docs/TECHNICAL_DESIGN.md §3.2), as one function with its
 * outside world passed in, so tests can run it with stubs and no network.
 *
 *   validate -> curated match -> library match -> rate limit -> start the library row
 *   (answer the browser here) -> research -> evidence gate -> write -> verify -> save
 *
 * The order is the cost control: nothing paid (research, write) can run before the
 * input is valid, the app is known not to be curated, and the atomic rate limit has
 * accepted the attempt. No step is retried automatically; a user's Retry is a new
 * request and counts as a new attempt.
 *
 * An app that already has a guide (or a run in progress) opens it at no cost, unless the
 * user asked to regenerate. A new run gets its permanent URL before any research starts;
 * the paid work then runs after the response (`work`), and its outcome is stored on the row.
 */
import "server-only";
import { ERROR_INFO, type ErrorCode, type GenerateResponse } from "@/lib/api-errors";
import { getCuratedGuide, matchCuratedApp } from "@/lib/curated";
import {
  generateRequestSchema,
  llmGuideOutputSchema,
  type Guide,
  type LlmGuideOutput,
} from "@/lib/guide-schema";
import type { RateLimitResult } from "@/lib/rate-limit";
import { librarySlug, type LibraryMeta } from "@/lib/library";
import { parseGenerateInput, type ParsedAppInput } from "@/lib/utils";
import { resolveOfficialDomains } from "./official-domains";
import { PipelineError, type Researcher } from "./types";
import { buildVerifiedGuide } from "./verify";

/** Time budget: research + generation + database calls stay under the route's 90s. */
export const RESEARCH_TIMEOUT_MS = 20_000;
export const WRITE_TIMEOUT_MS = 60_000;

export type PipelineDeps = {
  /** Null when no researcher is available (live generation is not built or not configured). */
  researcher: Researcher | null;
  /** Atomically count and record one attempt for the current caller. May throw. */
  recordAttempt(): Promise<RateLimitResult>;
  /** The guide library (lib/guide-store.ts). Every method may throw. */
  library: {
    state(slug: string): Promise<"generating" | "ready" | "none">;
    start(appInput: string, meta: LibraryMeta): Promise<string>;
    finish(id: string, meta: LibraryMeta, guide: Guide): Promise<void>;
    fail(id: string, meta: LibraryMeta, code: ErrorCode): Promise<void>;
  };
  now(): Date;
  /** Log sink for server-side detail. Never shown to the browser. */
  log(message: string, detail?: unknown): void;
  timeouts?: { researchMs: number; writeMs: number };
};

export type PipelineResult = { status: number; body: GenerateResponse };

/** The immediate answer, plus the paid work to run after it (only when a new run started). */
export type PipelineStart = { result: PipelineResult; work?: () => Promise<PipelineResult> };

const ok = (body: GenerateResponse): PipelineResult => ({ status: 200, body });

function failure(code: ErrorCode): PipelineResult {
  const { status, message } = ERROR_INFO[code];
  return { status, body: { error: { code, message } } };
}

/** Reject if `promise` takes longer than `ms`. The timer is always cleared. */
async function withDeadline<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new PipelineError("timeout", `no answer within ${ms}ms`)), ms);
  });
  try {
    return await Promise.race([promise, deadline]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Run one request through the workflow and wait for the guide. Used by tests and scripts;
 * the API route answers at `startGeneration` and runs `work` after the response.
 */
export async function runGeneration(rawBody: unknown, deps: PipelineDeps): Promise<PipelineResult> {
  const { result, work } = await startGeneration(rawBody, deps);
  return work ? work() : result;
}

/** Everything up to the moment the guide has a URL. Never throws. */
export async function startGeneration(rawBody: unknown, deps: PipelineDeps): Promise<PipelineStart> {
  // 1. Validate the body, then the input itself.
  const body = generateRequestSchema.safeParse(rawBody);
  if (!body.success) return { result: failure("invalid_input") };
  const parsed = parseGenerateInput(body.data.input, body.data.website);
  if (!parsed.ok) {
    return { result: { status: 400, body: { error: { code: "invalid_input", message: parsed.message } } } };
  }
  const input = parsed.value;
  const force = body.data.force === true;

  // 2. A curated app is shown first unless the user explicitly asked for a fresh guide.
  const curatedSlug = matchCuratedApp(input.raw) ?? (input.website ? matchCuratedApp(input.website) : null);
  if (curatedSlug && !force) return { result: ok({ type: "curated", slug: curatedSlug }) };

  // 3. One guide per app. A fresh guide of a curated app gets its own slug, so the curated page stays.
  const slug = curatedSlug ? `${curatedSlug}-generated` : librarySlug(input);
  let existing: "generating" | "ready" | "none";
  try {
    existing = await deps.library.state(slug);
  } catch (error) {
    deps.log("Library lookup failed; request refused.", error);
    return { result: failure("service_unavailable") };
  }
  // A run already in progress is joined, never doubled. A saved guide opens unless this is a Regenerate.
  if (existing === "generating" || (existing === "ready" && !force)) {
    return { result: ok({ type: "generated", slug, status: existing }) };
  }

  // 4. Nothing to run research with: stop before an attempt is recorded.
  const researcher = deps.researcher;
  if (!researcher) return { result: failure("not_configured") };

  // 5. Atomic rate limit. If the database cannot answer, do not proceed (fail closed).
  let limit: RateLimitResult;
  try {
    limit = await deps.recordAttempt();
  } catch (error) {
    deps.log("Rate-limit check failed; request refused.", error);
    return { result: failure("service_unavailable") };
  }
  if (limit !== "ok") return { result: failure(limit) };

  // 6. The permanent URL exists from here on.
  const meta: LibraryMeta = {
    slug,
    status: "generating",
    name: body.data.input.trim(),
    website: body.data.website?.trim() || null,
    startedAt: deps.now().toISOString(),
  };
  let id: string;
  try {
    id = await deps.library.start(input.raw, meta);
  } catch (error) {
    deps.log("Saving the guide failed.", error);
    return { result: failure("service_unavailable") };
  }

  const work = async (): Promise<PipelineResult> => {
    const result = await research(input, curatedSlug, researcher, deps);
    try {
      if ("guide" in result) {
        await deps.library.finish(id, meta, result.guide);
        return ok({ type: "generated", slug, status: "ready" });
      }
      await deps.library.fail(id, meta, result.code);
    } catch (error) {
      deps.log("Saving the guide failed.", error);
      return failure("service_unavailable");
    }
    return failure(result.code);
  };
  return { result: ok({ type: "generated", slug, status: "generating" }), work };
}

/** The paid part: research, the evidence gate, one model call, verification. Never throws. */
async function research(
  input: ParsedAppInput,
  curatedSlug: string | null,
  researcher: Researcher,
  deps: PipelineDeps,
): Promise<{ guide: Guide } | { code: ErrorCode }> {
  try {
    const { researchMs, writeMs } = deps.timeouts ?? { researchMs: RESEARCH_TIMEOUT_MS, writeMs: WRITE_TIMEOUT_MS };

    // Research, then the evidence gate: no usable sources means no model call.
    const sources = await withDeadline(researcher.research(input), researchMs).catch((error) => {
      throw error instanceof PipelineError ? error : new PipelineError("research_failed", String(error));
    });
    if (sources.length === 0) return { code: "insufficient_evidence" };

    // One model call; its output is re-validated before anything else touches it.
    const rawOutput = await withDeadline(researcher.write(input, sources), writeMs).catch((error) => {
      throw error instanceof PipelineError ? error : new PipelineError("generation_failed", String(error));
    });
    const output = llmGuideOutputSchema.safeParse(rawOutput as LlmGuideOutput);
    if (!output.success) throw new PipelineError("generation_failed", "model output did not match the schema");

    // Verification. Official domains come from trusted inputs only, never from the model.
    const curated = curatedSlug ? getCuratedGuide(curatedSlug) : null;
    const guide = buildVerifiedGuide({
      output: output.data,
      sources,
      officialDomains: resolveOfficialDomains({
        appName: input.name,
        userDomain: input.domain,
        curatedDomains: curated?.guide.app.officialDomains,
        sourceUrls: sources.map((s) => s.url),
      }),
      appName: input.name,
      typedName: input.typedName,
      website: input.website,
      model: researcher.model,
      mock: researcher.mock,
      now: deps.now(),
    });
    return { guide };
  } catch (error) {
    const code: ErrorCode = error instanceof PipelineError ? error.code : "generation_failed";
    deps.log(`Generation failed (${code}).`, error);
    return { code };
  }
}
