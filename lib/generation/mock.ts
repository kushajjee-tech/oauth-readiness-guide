/**
 * Mock generation (docs/TECHNICAL_DESIGN.md §7). Replaces ONLY the two paid steps
 * (Tavily search and the OpenAI call). Validation, curated matching, rate limiting,
 * verification, persistence and the share link all run for real.
 *
 * Mock mode can only be on under `next dev`: both MOCK_GENERATION=true and
 * NODE_ENV=development are required. Production builds and `next start` always run with
 * NODE_ENV=production, so the flag has no effect there.
 */
import "server-only";
import sample from "@/content/mock/sample-guide.json";
import { llmGuideOutputSchema, type LlmGuideOutput } from "@/lib/guide-schema";
import { normalizeName, type ParsedAppInput } from "@/lib/utils";
import { PipelineError, type Researcher, type RetrievedSource } from "./types";

/** Inputs that trigger the failure paths in mock mode, at no cost. */
export const MOCK_EMPTY_INPUT = "mock-empty";
export const MOCK_FAIL_INPUT = "mock-fail";

type Env = Record<string, string | undefined>;

/** The only definition of "mock mode is on". */
export function isMockMode(env: Env = process.env): boolean {
  return env.MOCK_GENERATION === "true" && env.NODE_ENV === "development";
}

let warned = false;

/** Logs (once) if the flag is set where it cannot work. The flag is otherwise ignored. */
export function warnIfMockFlagIgnored(env: Env = process.env): void {
  if (env.MOCK_GENERATION === "true" && env.NODE_ENV !== "development" && !warned) {
    warned = true;
    console.warn("[generate] MOCK_GENERATION is set but ignored: mock mode only works under `next dev`.");
  }
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Fill {{name}} and {{label}} (a safe hostname label) into the fixture. */
function fill(template: unknown, name: string): unknown {
  const label = normalizeName(name) || "sample";
  const json = JSON.stringify(template)
    .replaceAll("{{label}}", label)
    .replaceAll("{{name}}", JSON.stringify(name).slice(1, -1));
  return JSON.parse(json);
}

/** The mock researcher. `delayMs` makes staged progress visible in the browser; tests pass 0. */
export function createMockResearcher(options: { delayMs?: number } = {}): Researcher {
  const delay = options.delayMs ?? 1500;
  return {
    mock: true,
    model: null,

    async research(input: ParsedAppInput): Promise<RetrievedSource[]> {
      await sleep(delay);
      const key = input.raw.toLowerCase();
      if (key === MOCK_FAIL_INPUT) throw new PipelineError("research_failed", "mock research failure");
      if (key === MOCK_EMPTY_INPUT) return []; // no usable evidence
      const filled = fill(sample, input.name) as { sources: RetrievedSource[] };
      return filled.sources;
    },

    async write(input: ParsedAppInput): Promise<LlmGuideOutput> {
      await sleep(delay);
      const filled = fill(sample, input.name) as { output: unknown };
      return llmGuideOutputSchema.parse(filled.output);
    },
  };
}
