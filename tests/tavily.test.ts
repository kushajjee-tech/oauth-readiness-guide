import { describe, expect, it, vi } from "vitest";
import { PipelineError } from "@/lib/generation/types";
import {
  MAX_EXCERPT_CHARS,
  mentionsApp,
  MAX_SOURCES,
  TAVILY_URL,
  buildQuery,
  buildRequestBody,
  searchTavily,
  toSources,
} from "@/lib/services/tavily";
import { parseAppInput } from "@/lib/utils";

const input = (text: string) => {
  const r = parseAppInput(text);
  if (!r.ok) throw new Error(r.message);
  return r.value;
};
const text = "This page explains how to register an OAuth app and request scopes. ".repeat(3);
const result = (url: string, over: Record<string, unknown> = {}) => ({ url, title: "Title", content: text, ...over });
const reply = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

describe("Tavily request", () => {
  it("matches the design: Advanced, 5 results, 3 chunks, no raw content, no answer", () => {
    expect(buildRequestBody(input("Notion"))).toEqual({
      query: "Notion OAuth app setup developer documentation scopes app review verification",
      search_depth: "advanced",
      max_results: 5,
      chunks_per_source: 3,
      include_raw_content: false,
      include_answer: false,
    });
    expect(buildQuery("Slack")).toContain("Slack OAuth");
  });

  it("restricts to the user's website domain only when one was given", () => {
    expect(buildRequestBody(input("https://developers.hubspot.com/x")).include_domains).toEqual(["hubspot.com"]);
    expect("include_domains" in buildRequestBody(input("Notion"))).toBe(false);
  });

  it("sends one POST to Tavily with the key in the Authorization header only", async () => {
    const fetchImpl = reply({ results: [result("https://developers.notion.com/docs")] });
    await searchTavily(input("Notion"), { apiKey: "tvly-secret-key", fetchImpl });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(TAVILY_URL);
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tvly-secret-key");
    expect(init.body as string).not.toContain("tvly-secret-key");
    expect(url).not.toContain("tvly-secret-key");
    expect(init.signal).toBeDefined();
  });
});

describe("mapping results to sources", () => {
  it("numbers usable sources S1.. in order and uses the URLs Tavily returned", async () => {
    const fetchImpl = reply({
      results: [result("https://developers.notion.com/docs/a", { title: "A" }), result("https://www.notion.so/b", { title: "B" })],
    });
    const sources = await searchTavily(input("Notion"), { apiKey: "k", fetchImpl });
    expect(sources.map((s) => [s.id, s.url, s.title])).toEqual([
      ["S1", "https://developers.notion.com/docs/a", "A"],
      ["S2", "https://www.notion.so/b", "B"],
    ]);
  });

  it("caps the excerpt length and collapses whitespace", () => {
    const [s] = toSources([result("https://a.example/x", { content: `${"word  \n ".repeat(2000)}` })]);
    expect(s.excerpt.length).toBeLessThanOrEqual(MAX_EXCERPT_CHARS + 1);
    expect(s.excerpt).not.toMatch(/\s{2}/);
  });

  it("keeps at most five sources", () => {
    const many = Array.from({ length: 9 }, (_, i) => result(`https://a.example/${i}`));
    const sources = toSources(many);
    expect(sources).toHaveLength(MAX_SOURCES);
    expect(sources.map((s) => s.id)).toEqual(["S1", "S2", "S3", "S4", "S5"]);
  });

  it("drops irrelevant or unusable results: empty or tiny text, bad or non-http URLs, duplicates", () => {
    const sources = toSources([
      result("https://a.example/empty", { content: "" }),
      result("https://a.example/null", { content: null }),
      result("https://a.example/tiny", { content: "Login" }),
      result("not a url"),
      result("javascript:alert(1)"),
      result("ftp://a.example/file"),
      result("https://a.example/ok#top"),
      result("https://a.example/ok#other"),
    ]);
    expect(sources.map((s) => s.url)).toEqual(["https://a.example/ok"]);
    expect(sources[0].id).toBe("S1");
  });

  it("falls back to the hostname when a result has no title", () => {
    expect(toSources([result("https://docs.a.example/x", { title: null })])[0].title).toBe("docs.a.example");
  });

  it("returns an empty list (no usable evidence) for zero results or only unusable ones", async () => {
    expect(await searchTavily(input("Zzyzx"), { apiKey: "k", fetchImpl: reply({ results: [] }) })).toEqual([]);
    expect(await searchTavily(input("Zzyzx"), { apiKey: "k", fetchImpl: reply({ results: [result("https://a.example", { content: "x" })] }) })).toEqual([]);
  });
});

describe("failures map to pipeline errors without leaking secrets", () => {
  const run = (fetchImpl: typeof fetch) => searchTavily(input("Notion"), { apiKey: "tvly-secret-key", fetchImpl });
  const failure = async (promise: Promise<unknown>) => promise.then(() => null, (e: unknown) => e as PipelineError);

  it.each([401, 429, 432, 500, 503])("HTTP %i -> research_failed", async (status) => {
    const err = await failure(run(reply({ detail: "tvly-secret-key rejected" }, status)));
    expect(err).toBeInstanceOf(PipelineError);
    expect(err?.code).toBe("research_failed");
    expect(err?.message).not.toContain("tvly-secret-key");
  });

  it("network error -> research_failed", async () => {
    const err = await failure(run(vi.fn(async () => { throw new TypeError("fetch failed tvly-secret-key"); })));
    expect(err?.code).toBe("research_failed");
    expect(err?.message).not.toContain("tvly-secret-key");
  });

  it("timeout -> timeout", async () => {
    const err = await failure(run(vi.fn(async () => { throw new DOMException("timed out", "TimeoutError"); })));
    expect(err?.code).toBe("timeout");
  });

  it("really aborts a slow response when the timeout passes", async () => {
    const slow = vi.fn((_url: unknown, init?: RequestInit) =>
      new Promise<Response>((_, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal!.reason))),
    ) as unknown as typeof fetch;
    const err = await failure(searchTavily(input("Notion"), { apiKey: "k", fetchImpl: slow, timeoutMs: 20 }));
    expect(err?.code).toBe("timeout");
  });

  it("non-JSON or wrongly shaped bodies -> research_failed", async () => {
    expect((await failure(run(vi.fn(async () => new Response("<html>", { status: 200 })))))?.code).toBe("research_failed");
    expect((await failure(run(reply({ nope: true }))))?.code).toBe("research_failed");
    expect((await failure(run(reply({ results: [{ title: "no url" }] }))))?.code).toBe("research_failed");
  });
});

describe("relevance: pages that never mention the app are not evidence", () => {
  const generic = (url: string, title: string) => result(url, { title, content: "How to configure an OAuth consent screen, request scopes and pass app verification. ".repeat(3) });

  it("matches the whole name or its first significant word, ignoring case and punctuation", () => {
    expect(mentionsApp("Google Drive", "", "https://x.example/google-drive/oauth", "")).toBe(true);
    expect(mentionsApp("HubSpot CRM", "HubSpot OAuth", "https://x.example", "")).toBe(true);
    expect(mentionsApp("The Trade Desk", "", "https://x.example", "Trade Desk API docs")).toBe(true);
    expect(mentionsApp("Notion", "", "https://developers.notion.com/x", "")).toBe(true);
    expect(mentionsApp("Zqxwvkjh Plomtrab", "Google OAuth verification", "https://developers.google.com/x", "Consent screen and scopes")).toBe(false);
    expect(mentionsApp("The App", "anything", "https://x.example", "the app")).toBe(true);
  });

  it("drops generic OAuth pages for an app that does not exist, leaving no evidence", async () => {
    const fetchImpl = reply({
      results: [
        generic("https://developers.google.com/workspace/marketplace/configure-oauth-consent-screen", "Configure OAuth consent screen"),
        generic("https://support.google.com/cloud/answer/13463073", "OAuth app verification"),
        generic("https://docs.carta.com/api-platform/docs/adding-new-oauth-scopes", "Adding new OAuth scopes"),
      ],
    });
    expect(await searchTavily(input("Zqxwvkjh Plomtrab"), { apiKey: "k", fetchImpl })).toEqual([]);
  });

  it("keeps the relevant pages and numbers them from S1", async () => {
    const fetchImpl = reply({
      results: [
        generic("https://developers.google.com/oauth", "Google OAuth"),
        result("https://developers.notion.com/docs/authorization", { title: "Authorization", content: "Notion integrations use OAuth 2.0 for public integrations. ".repeat(3) }),
      ],
    });
    const sources = await searchTavily(input("Notion"), { apiKey: "k", fetchImpl });
    expect(sources.map((s) => [s.id, s.url])).toEqual([["S1", "https://developers.notion.com/docs/authorization"]]);
  });
});
