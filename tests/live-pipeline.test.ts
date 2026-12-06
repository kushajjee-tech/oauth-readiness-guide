/**
 * Live pipeline (Tavily -> evidence gate -> OpenAI -> verification -> save) with both
 * paid APIs stubbed: call counts, the evidence gate, and that nothing the model says can
 * make a claim look better sourced than the retrieved pages allow.
 */
import { describe, expect, it, vi } from "vitest";
import { createLiveResearcherWith } from "@/lib/generation/live";
import { runGeneration, type PipelineDeps } from "@/lib/generation/pipeline";
import { allClaims, guideSchema, type Guide, type LlmGuideOutput } from "@/lib/guide-schema";
import type { RateLimitResult } from "@/lib/rate-limit";
import { claim, llmOutput } from "./helpers/builders";
import { libraryStub } from "./helpers/builders";

const page = (url: string, title = "Page") => ({
  url,
  title,
  content: "How to register an OAuth app, which scopes to request and how app review works. ".repeat(3),
});
const OFFICIAL = page("https://developers.notion.com/docs/authorization", "Authorization");
const BLOG = page("https://medium.com/@someone/notion-oauth", "A blog post");

function setup(over: { results?: unknown[]; httpStatus?: number; output?: unknown; limit?: RateLimitResult; openAiError?: Error; fetchError?: Error } = {}) {
  const stub = libraryStub();
  const saved: Guide[] = [];
  const logs: unknown[][] = [];
  const fetchImpl = vi.fn(async () => {
    if (over.fetchError) throw over.fetchError;
    return new Response(JSON.stringify({ results: over.results ?? [OFFICIAL, BLOG] }), { status: over.httpStatus ?? 200 });
  });
  const parse = vi.fn(async () => {
    if (over.openAiError) throw over.openAiError;
    return { status: "completed", output_parsed: "output" in over ? over.output : llmOutput(), output: [], usage: { input_tokens: 1, output_tokens: 1 } };
  });
  const researcher = createLiveResearcherWith({
    tavilyApiKey: "tvly-test",
    model: "test-model",
    client: { responses: { parse } } as never,
    fetchImpl: fetchImpl as unknown as typeof fetch,
  });
  const recordAttempt = vi.fn(async () => over.limit ?? "ok");
  const deps: PipelineDeps = {
    researcher,
    recordAttempt,
    library: { ...stub.library, finish: async (id, meta, guide) => void saved.push(guide) },
    now: () => new Date("2026-12-05T10:00:00.000Z"),
    log: (...args) => logs.push(args),
    timeouts: { researchMs: 500, writeMs: 500 },
  };
  return { deps, fetchImpl, parse, recordAttempt, saved, logs };
}
const code = (r: { body: unknown }) => (r.body as { error?: { code: string } }).error?.code;

describe("successful live generation", () => {
  it("makes exactly one Tavily call and one OpenAI call, then saves a valid guide", async () => {
    const t = setup({ output: llmOutput({ prerequisites: [claim({ sourceIds: ["S1"] })] }) });
    const result = await runGeneration({ input: "Notion" }, t.deps);
    expect(result).toEqual({ status: 200, body: { type: "generated", slug: "notion", status: "ready" } });
    expect(t.fetchImpl).toHaveBeenCalledTimes(1);
    expect(t.parse).toHaveBeenCalledTimes(1);
    expect(t.saved).toHaveLength(1);
    const guide = t.saved[0];
    expect(guideSchema.safeParse(guide).success).toBe(true);
    expect(guide.kind).toBe("generated");
    expect(guide.meta).toMatchObject({ model: "test-model", mock: false });
  });

  it("lists sources by the URLs Tavily returned, tagged official only for the app's own domain", async () => {
    const out = llmOutput({ prerequisites: [claim({ sourceIds: ["S1"] }), claim({ confidence: "inferred", sourceIds: ["S2"] })] });
    const t = setup({ output: out });
    await runGeneration({ input: "Notion" }, t.deps);
    const byUrl = Object.fromEntries(t.saved[0].sources.map((s) => [s.url, s.isOfficial]));
    expect(byUrl["https://developers.notion.com/docs/authorization"]).toBe(true);
    expect(byUrl["https://medium.com/@someone/notion-oauth"]).toBe(false);
  });
});

describe("nothing paid before validation and rate limiting", () => {
  it("invalid input: no attempt, no Tavily, no OpenAI", async () => {
    const t = setup();
    expect((await runGeneration({ input: "x" }, t.deps)).status).toBe(400);
    expect((await runGeneration({ input: "http://127.0.0.1" }, t.deps)).status).toBe(400);
    expect(t.recordAttempt).not.toHaveBeenCalled();
    expect(t.fetchImpl).not.toHaveBeenCalled();
    expect(t.parse).not.toHaveBeenCalled();
  });

  it("curated app without force: no attempt, no Tavily, no OpenAI", async () => {
    const t = setup();
    expect((await runGeneration({ input: "Slack" }, t.deps)).body).toEqual({ type: "curated", slug: "slack" });
    expect(t.recordAttempt).not.toHaveBeenCalled();
    expect(t.fetchImpl).not.toHaveBeenCalled();
    expect(t.parse).not.toHaveBeenCalled();
  });

  it.each(["ip_rate_limited", "daily_cap_reached"] as const)("%s: no Tavily, no OpenAI", async (limit) => {
    const t = setup({ limit });
    const result = await runGeneration({ input: "Notion" }, t.deps);
    expect(result.status).toBe(429);
    expect(code(result)).toBe(limit);
    expect(t.fetchImpl).not.toHaveBeenCalled();
    expect(t.parse).not.toHaveBeenCalled();
  });

  it("a curated app with force does run live research", async () => {
    const t = setup({ results: [page("https://docs.slack.dev/authentication/installing-with-oauth", "Installing with OAuth | Slack")] });
    await runGeneration({ input: "Slack", force: true }, t.deps);
    expect(t.fetchImpl).toHaveBeenCalledTimes(1);
    expect(t.parse).toHaveBeenCalledTimes(1);
  });
});

describe("evidence gate", () => {
  it.each([
    ["zero results", []],
    ["only empty or tiny results", [{ url: "https://a.example", title: "x", content: "" }, { url: "https://b.example", title: "y", content: "Login" }]],
    ["only invalid URLs", [page("not a url"), page("javascript:alert(1)")]],
    ["only pages that never mention the app", [page("https://developers.google.com/oauth", "Google OAuth"), page("https://docs.carta.com/scopes", "Carta scopes")]],
  ])("%s -> 422, OpenAI skipped, nothing saved", async (_name, results) => {
    const t = setup({ results });
    const result = await runGeneration({ input: "Zzyzx" }, t.deps);
    expect(result.status).toBe(422);
    expect(code(result)).toBe("insufficient_evidence");
    expect(t.fetchImpl).toHaveBeenCalledTimes(1);
    expect(t.parse).not.toHaveBeenCalled();
    expect(t.saved).toHaveLength(0);
  });
});

describe("errors from the paid APIs", () => {
  it.each([401, 429, 500])("Tavily HTTP %i -> 502 research_failed, OpenAI skipped, nothing saved", async (httpStatus) => {
    const t = setup({ httpStatus });
    const result = await runGeneration({ input: "Notion" }, t.deps);
    expect([result.status, code(result)]).toEqual([502, "research_failed"]);
    expect(t.fetchImpl).toHaveBeenCalledTimes(1);
    expect(t.parse).not.toHaveBeenCalled();
    expect(t.saved).toHaveLength(0);
  });

  it("Tavily timeout -> 504, OpenAI skipped", async () => {
    const t = setup({ fetchError: new DOMException("timed out", "TimeoutError") });
    const result = await runGeneration({ input: "Notion" }, t.deps);
    expect([result.status, code(result)]).toEqual([504, "timeout"]);
    expect(t.parse).not.toHaveBeenCalled();
  });

  it("OpenAI API error -> 502 generation_failed, one call only (no retry), nothing saved", async () => {
    const t = setup({ openAiError: Object.assign(new Error("boom"), { status: 500 }) });
    const result = await runGeneration({ input: "Notion" }, t.deps);
    expect([result.status, code(result)]).toEqual([502, "generation_failed"]);
    expect(t.parse).toHaveBeenCalledTimes(1);
    expect(t.fetchImpl).toHaveBeenCalledTimes(1);
    expect(t.saved).toHaveLength(0);
  });

  it("OpenAI timeout -> 504", async () => {
    const t = setup({ openAiError: Object.assign(new Error("slow"), { name: "APIConnectionTimeoutError" }) });
    expect(code(await runGeneration({ input: "Notion" }, t.deps))).toBe("timeout");
  });

  it.each([[null], [{}], [{ app: { name: "x" } }], ["not json"]])("malformed model output %j -> 502, nothing saved", async (output) => {
    const t = setup({ output });
    const result = await runGeneration({ input: "Notion" }, t.deps);
    expect([result.status, code(result)]).toEqual([502, "generation_failed"]);
    expect(t.saved).toHaveLength(0);
  });

  it("never puts upstream detail or the API key in the response", async () => {
    const t = setup({ httpStatus: 401 });
    const text = JSON.stringify(await runGeneration({ input: "Notion" }, t.deps));
    expect(text).not.toMatch(/tvly-test|Bearer|HTTP 401/);
  });
});

describe("model output is never trusted", () => {
  const generate = async (output: LlmGuideOutput, results?: unknown[]) => {
    const t = setup({ output, results });
    const result = await runGeneration({ input: "Notion" }, t.deps);
    expect(result.status).toBe(200);
    return t.saved[0];
  };

  it("removes invented sources: ids that were not retrieved, URLs and domains", async () => {
    const guide = await generate(
      llmOutput({
        prerequisites: [claim({ sourceIds: ["S1", "S9", "https://evil.example/fake", "notion.so"] })],
        nextAction: claim({ sourceIds: ["S7"] }),
      }),
    );
    const ids = new Set(guide.sources.map((s) => s.id));
    for (const c of allClaims(guide)) for (const id of c.sourceIds) expect(ids.has(id)).toBe(true);
    expect(guide.sources.map((s) => s.url)).not.toContain("https://evil.example/fake");
    expect(JSON.stringify(guide)).not.toContain("evil.example");
  });

  it("downgrades Verified claims that cite no source, an unknown id, or only a non-official source", async () => {
    const guide = await generate(
      llmOutput({
        prerequisites: [
          claim({ text: "No sources.", confidence: "verified", sourceIds: [] }),
          claim({ text: "Invented source.", confidence: "verified", sourceIds: ["S9"] }),
          claim({ text: "Blog only.", confidence: "verified", sourceIds: ["S2"] }),
          claim({ text: "Official.", confidence: "verified", sourceIds: ["S1"] }),
        ],
      }),
    );
    const level = Object.fromEntries(guide.prerequisites.map((c) => [c.text, c.confidence]));
    expect(level).toEqual({ "No sources.": "inferred", "Invented source.": "inferred", "Blog only.": "inferred", "Official.": "verified" });
  });

  it("calls a source official only when its domain matches the app, not because the model said so", async () => {
    const guide = await generate(
      llmOutput({ prerequisites: [claim({ confidence: "verified", sourceIds: ["S1"] })] }),
      [page("https://notion-oauth-tips.example/guide", "Notion OAuth tips"), BLOG],
    );
    expect(guide.sources.every((s) => !s.isOfficial)).toBe(true);
    expect(guide.prerequisites[0].confidence).toBe("inferred");
  });

  it("marks a documented time basis as inferred when its claim is not Verified", async () => {
    const guide = await generate(
      llmOutput({
        timeEstimate: {
          activeSetup: { range: "1 hour", basis: "documented", claim: claim({ confidence: "verified", sourceIds: ["S2"] }) },
          externalWaiting: { range: "Unknown", basis: "inferred", claim: claim({ confidence: "unknown", sourceIds: [] }) },
        },
      }),
    );
    expect(guide.timeEstimate.activeSetup.basis).toBe("inferred");
    expect(guide.timeEstimate.activeSetup.claim.confidence).toBe("inferred");
  });

  it("fills empty sections with explicit Unknown claims", async () => {
    const guide = await generate(llmOutput({ prerequisites: [], blockers: [], scopes: [], setupSteps: [] }));
    expect(guide.prerequisites[0].confidence).toBe("unknown");
    expect(guide.blockers[0].confidence).toBe("unknown");
    expect(guideSchema.safeParse(guide).success).toBe(true);
  });
});
