/**
 * Tavily search (docs/TECHNICAL_DESIGN.md §3.3): one Advanced search per generation,
 * called with plain `fetch`. Server-only: the API key never leaves this process.
 *
 * Results become sources S1..S5. The URLs are the ones Tavily returned, so every
 * source the model can cite is a page that was actually retrieved.
 */
import "server-only";
import { z } from "zod";
import { PipelineError, type RetrievedSource } from "@/lib/generation/types";
import { normalizeName, type ParsedAppInput } from "@/lib/utils";

export const TAVILY_URL = "https://api.tavily.com/search";
export const TAVILY_TIMEOUT_MS = 20_000;
export const MAX_SOURCES = 5;
/** Per-source cap on excerpt text, keeping the whole prompt around 10-12k tokens. */
export const MAX_EXCERPT_CHARS = 2_400;
/** A result with less text than this has nothing the model could cite. */
export const MIN_EXCERPT_CHARS = 40;

const responseSchema = z.object({
  results: z.array(
    z.object({
      url: z.string(),
      title: z.string().nullish(),
      content: z.string().nullish(),
    }),
  ),
});

/** "<app> OAuth app setup developer documentation scopes app review verification" */
export function buildQuery(appName: string): string {
  return `${appName} OAuth app setup developer documentation scopes app review verification`;
}

/** The request body. `include_domains` is set only when the user gave a website. */
export function buildRequestBody(input: ParsedAppInput) {
  return {
    query: buildQuery(input.name),
    search_depth: "advanced",
    max_results: MAX_SOURCES,
    chunks_per_source: 3,
    include_raw_content: false,
    include_answer: false,
    ...(input.domain ? { include_domains: [input.domain] } : {}),
  };
}

function cleanExcerpt(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > MAX_EXCERPT_CHARS ? `${flat.slice(0, MAX_EXCERPT_CHARS).trimEnd()}…` : flat;
}

const NAME_STOPWORDS = new Set(["the", "app", "apps", "inc", "llc", "ltd", "and", "for", "com"]);

/**
 * True if the page is about the app: its title, URL or text contains the whole app name
 * or its first significant word (letters and digits only, so "Google Drive" matches
 * "google-drive"). A search engine always returns something, even for a name that does not
 * exist; pages that never mention the app must not count as evidence for it.
 */
export function mentionsApp(appName: string, ...texts: string[]): boolean {
  const haystack = normalizeName(texts.join(" "));
  const full = normalizeName(appName);
  if (full && haystack.includes(full)) return true;
  const first = appName.split(/\s+/).map(normalizeName).find((w) => w.length >= 3 && !NAME_STOPWORDS.has(w));
  return first !== undefined && haystack.includes(first);
}

/**
 * Keep only usable results: an http(s) URL, real text that mentions the app, and each
 * page once. Everything else is dropped, so an empty list means "no usable evidence".
 */
export function toSources(results: z.infer<typeof responseSchema>["results"], appName?: string): RetrievedSource[] {
  const seen = new Set<string>();
  const sources: RetrievedSource[] = [];
  for (const result of results) {
    let url: URL;
    try {
      url = new URL(result.url);
    } catch {
      continue;
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") continue;
    url.hash = "";
    const key = url.href;
    const excerpt = cleanExcerpt(result.content ?? "");
    if (seen.has(key) || excerpt.length < MIN_EXCERPT_CHARS) continue;
    if (appName && !mentionsApp(appName, result.title ?? "", key, excerpt)) continue;
    seen.add(key);
    sources.push({
      id: `S${sources.length + 1}`,
      url: key,
      title: (result.title ?? "").replace(/\s+/g, " ").trim().slice(0, 200) || url.hostname,
      excerpt,
    });
    if (sources.length === MAX_SOURCES) break;
  }
  return sources;
}

export type TavilyOptions = {
  apiKey: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  /** Server-side log of the call (counts and status only; never the key or the query). */
  log?: (message: string, detail?: unknown) => void;
};

/** One Tavily search. Throws PipelineError("timeout" | "research_failed"); returns [] for no usable results. */
export async function searchTavily(input: ParsedAppInput, options: TavilyOptions): Promise<RetrievedSource[]> {
  const { apiKey, fetchImpl = fetch, timeoutMs = TAVILY_TIMEOUT_MS, log } = options;
  let response: Response;
  try {
    response = await fetchImpl(TAVILY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(buildRequestBody(input)),
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    if (timedOut) throw new PipelineError("timeout", `Tavily did not answer within ${timeoutMs}ms`);
    // The message of a network error never contains the key, but keep it to the error name anyway.
    throw new PipelineError("research_failed", `Tavily request failed (${error instanceof Error ? error.name : "unknown"})`);
  }

  if (!response.ok) throw new PipelineError("research_failed", `Tavily answered HTTP ${response.status}`);

  let parsed: z.ZodSafeParseResult<z.infer<typeof responseSchema>>;
  try {
    parsed = responseSchema.safeParse(await response.json());
  } catch {
    throw new PipelineError("research_failed", "Tavily returned a body that is not JSON");
  }
  if (!parsed.success) throw new PipelineError("research_failed", "Tavily returned an unexpected response shape");

  const sources = toSources(parsed.data.results, input.name);
  log?.("Tavily search done.", { returned: parsed.data.results.length, usable: sources.length });
  return sources;
}
