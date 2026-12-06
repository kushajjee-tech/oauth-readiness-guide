import type { ErrorCode } from "@/lib/api-errors";
import type { LlmGuideOutput } from "@/lib/guide-schema";
import type { ParsedAppInput } from "@/lib/utils";

/** One piece of research, with the short id (S1..S5) the model cites. */
export type RetrievedSource = {
  id: string;
  url: string;
  title: string;
  /** Relevant text from the page. Trimmed before it is sent to the model. */
  excerpt: string;
};

/**
 * The two paid steps of generation, behind one interface. Phase 3 has only the mock
 * implementation; Phase 4 adds the live one (Tavily search + one OpenAI call).
 */
export type Researcher = {
  /** True for the mock researcher. Mock guides are labelled and never produced in production. */
  mock: boolean;
  /** Model id stored with the guide; null for mock. */
  model: string | null;
  /** Find sources for the app. An empty list means "no usable evidence". */
  research(input: ParsedAppInput): Promise<RetrievedSource[]>;
  /** Write the guide from the sources. Must cite sources by id only. */
  write(input: ParsedAppInput, sources: RetrievedSource[]): Promise<LlmGuideOutput>;
};

/** A failure with a known API error code. Its message is for logs, never for the browser. */
export class PipelineError extends Error {
  constructor(
    readonly code: ErrorCode,
    detail?: string,
  ) {
    super(detail ?? code);
    this.name = "PipelineError";
  }
}
