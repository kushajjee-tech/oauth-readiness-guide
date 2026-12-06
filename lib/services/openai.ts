/**
 * OpenAI structured generation (docs/TECHNICAL_DESIGN.md §3.4): one Responses API call
 * whose output must match the Zod schema. Server-only: the API key never leaves this process.
 *
 * Automatic retries are off (`maxRetries: 0`; the SDK default is 2), so one generation
 * can never cost more than one model call. No reasoning or temperature parameter is sent,
 * so the call works across models.
 */
import "server-only";
import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { llmGuideOutputSchema, type LlmGuideOutput } from "@/lib/guide-schema";
import { buildInput, INSTRUCTIONS } from "@/lib/generation/prompt";
import { PipelineError, type RetrievedSource } from "@/lib/generation/types";
import type { ParsedAppInput } from "@/lib/utils";

export const OPENAI_TIMEOUT_MS = 60_000;
export const MAX_OUTPUT_TOKENS = 6_000;

/** The slice of the SDK this module uses, so tests can pass a stub. */
export type ResponsesClient = {
  responses: { parse: (body: never, options?: never) => Promise<unknown> };
};

export function createOpenAiClient(apiKey: string): OpenAI {
  return new OpenAI({ apiKey, maxRetries: 0, timeout: OPENAI_TIMEOUT_MS });
}

type ParsedResponse = {
  status?: string;
  incomplete_details?: { reason?: string } | null;
  output_parsed?: unknown;
  output?: { type?: string; content?: { type?: string }[] }[];
  usage?: { input_tokens?: number; output_tokens?: number; total_tokens?: number } | null;
};

export type WriteOptions = {
  client: ResponsesClient;
  model: string;
  log?: (message: string, detail?: unknown) => void;
};

/** One model call. Throws PipelineError("generation_failed" | "timeout"); never returns unvalidated output. */
export async function writeGuide(
  input: ParsedAppInput,
  sources: RetrievedSource[],
  options: WriteOptions,
): Promise<LlmGuideOutput> {
  const { client, model, log } = options;
  let response: ParsedResponse;
  try {
    response = (await client.responses.parse({
      model,
      instructions: INSTRUCTIONS,
      input: buildInput(input, sources),
      text: { format: zodTextFormat(llmGuideOutputSchema, "oauth_readiness_guide") },
      max_output_tokens: MAX_OUTPUT_TOKENS,
      store: false,
    } as never)) as ParsedResponse;
  } catch (error) {
    const name = error instanceof Error ? error.name : "unknown";
    if (name === "APIConnectionTimeoutError" || name === "TimeoutError" || name === "AbortError") {
      throw new PipelineError("timeout", "OpenAI did not answer in time");
    }
    // Status only: SDK error messages can echo request details.
    const status = (error as { status?: number } | null)?.status;
    throw new PipelineError("generation_failed", `OpenAI request failed (${status ?? name})`);
  }

  // Token usage for cost tracking: counts only, no content.
  log?.("OpenAI call done.", { model, status: response.status, usage: response.usage ?? null });

  if (response.status === "incomplete") {
    throw new PipelineError("generation_failed", `OpenAI response incomplete (${response.incomplete_details?.reason ?? "unknown"})`);
  }
  if (response.status && response.status !== "completed") {
    throw new PipelineError("generation_failed", `OpenAI response status ${response.status}`);
  }
  const refused = response.output?.some((item) => item.content?.some((part) => part.type === "refusal"));
  if (refused) throw new PipelineError("generation_failed", "OpenAI refused the request");

  const parsed = llmGuideOutputSchema.safeParse(response.output_parsed);
  if (!parsed.success) throw new PipelineError("generation_failed", "OpenAI output did not match the schema");
  return parsed.data;
}
