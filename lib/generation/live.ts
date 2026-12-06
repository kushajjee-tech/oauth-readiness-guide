/**
 * The live researcher: one Tavily search and one OpenAI call (docs/TECHNICAL_DESIGN.md §3.2
 * steps 6-8). It plugs into the same pipeline as the mock researcher, so validation,
 * curated matching, rate limiting, verification and persistence are identical.
 */
import "server-only";
import { getOpenAiModel, getResearchKeys, hasResearchKeys } from "@/lib/env";
import { createOpenAiClient, writeGuide, type ResponsesClient } from "@/lib/services/openai";
import { searchTavily } from "@/lib/services/tavily";
import type { Researcher } from "./types";

export type LiveDeps = {
  tavilyApiKey: string;
  model: string;
  client: ResponsesClient;
  fetchImpl?: typeof fetch;
  log?: (message: string, detail?: unknown) => void;
};

export function createLiveResearcherWith(deps: LiveDeps): Researcher {
  return {
    mock: false,
    model: deps.model,
    research: (input) => searchTavily(input, { apiKey: deps.tavilyApiKey, fetchImpl: deps.fetchImpl, log: deps.log }),
    write: (input, sources) => writeGuide(input, sources, { client: deps.client, model: deps.model, log: deps.log }),
  };
}

/** The live researcher, or null when the API keys are not configured ("not_configured"). */
export function createLiveResearcher(log?: LiveDeps["log"]): Researcher | null {
  if (!hasResearchKeys()) return null;
  const { tavilyApiKey, openAiApiKey } = getResearchKeys();
  return createLiveResearcherWith({
    tavilyApiKey,
    model: getOpenAiModel(),
    client: createOpenAiClient(openAiApiKey) as unknown as ResponsesClient,
    log,
  });
}
