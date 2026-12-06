/**
 * POST /api/generate with live generation: route -> live researcher -> pipeline -> rate
 * limiter -> store, against the in-memory fake database. Tavily is a stubbed global fetch
 * and OpenAI a stubbed client, so no network or paid call happens.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeDb, rowForSlug, type FakeDb } from "./helpers/fake-db";
import { llmOutput } from "./helpers/builders";

let db: FakeDb;
const parse = vi.fn();

vi.mock("@/lib/services/supabase", () => ({ getDb: () => db }));
const pending = vi.hoisted(() => [] as (() => Promise<unknown>)[]);
// after() needs a Next.js request scope; here it queues the work, and post() runs it.
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: (work: () => Promise<unknown>) => void pending.push(work),
}));

vi.mock("@/lib/services/openai", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/services/openai")>();
  return { ...original, createOpenAiClient: () => ({ responses: { parse } }) };
});

const { POST } = await import("@/app/api/generate/route");

const KEYS = { tavily: "tvly-route-test-key", openai: "sk-route-test-key" };
const results = [
  { url: "https://developers.notion.com/docs/authorization", title: "Authorization", content: "OAuth setup and scopes for Notion integrations. ".repeat(4) },
];

/** POST, then run the work the route scheduled after its response (the guide being written). */
async function post(body: unknown) {
  const res = await POST(
    new Request("http://localhost/api/generate", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.7" },
      body: JSON.stringify(body),
    }),
  );
  await Promise.all(pending.splice(0).map((work) => work()));
  return res;
}

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  db = createFakeDb();
  vi.stubEnv("IP_HASH_SALT", "test-salt-0123456789abcdef");
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("MOCK_GENERATION", "false");
  vi.stubEnv("TAVILY_API_KEY", KEYS.tavily);
  vi.stubEnv("OPENAI_API_KEY", KEYS.openai);
  vi.stubEnv("OPENAI_MODEL", "route-test-model");
  fetchMock = vi.fn(async () => new Response(JSON.stringify({ results }), { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  parse.mockReset();
  parse.mockResolvedValue({ status: "completed", output_parsed: llmOutput(), output: [], usage: { input_tokens: 1, output_tokens: 1 } });
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("POST /api/generate with live keys", () => {
  it("generates with one Tavily and one OpenAI call, persists, and returns only the slug", async () => {
    const res = await post({ input: "Notion" });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ type: "generated", slug: "notion", status: "generating" });
    expect(rowForSlug(db, "notion")?.library.status).toBe("ready");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(parse).toHaveBeenCalledTimes(1);
    expect((parse.mock.calls[0][0] as { model: string }).model).toBe("route-test-model");
    expect(db.guides.size).toBe(1);
    const text = JSON.stringify(body);
    expect(text).not.toContain(KEYS.tavily);
    expect(text).not.toContain(KEYS.openai);
  });

  it("sends the Tavily key only as an Authorization header to api.tavily.com", async () => {
    await post({ input: "Notion" });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(new URL(url).host).toBe("api.tavily.com");
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${KEYS.tavily}`);
    expect(String(init.body)).not.toContain(KEYS.tavily);
  });

  it("is not_configured, with no attempt recorded and no paid call, when a key is missing", async () => {
    for (const missing of ["TAVILY_API_KEY", "OPENAI_API_KEY"]) {
      vi.stubEnv(missing, "");
      const res = await post({ input: "Notion" });
      expect([res.status, (await res.json()).error.code]).toEqual([503, "not_configured"]);
      vi.stubEnv(missing, missing === "TAVILY_API_KEY" ? KEYS.tavily : KEYS.openai);
    }
    expect(fetchMock).not.toHaveBeenCalled();
    expect(parse).not.toHaveBeenCalled();
    expect(db.rpcCalls).toHaveLength(0);
  });

  it("11th request from one caller in an hour is rejected before any paid call", async () => {
    for (let i = 0; i < 10; i++) expect((await post({ input: `Notion ${i}` })).status).toBe(200);
    const paidBefore = [fetchMock.mock.calls.length, parse.mock.calls.length];
    const res = await post({ input: "Notion eleven" });
    expect([res.status, (await res.json()).error.code]).toEqual([429, "ip_rate_limited"]);
    expect([fetchMock.mock.calls.length, parse.mock.calls.length]).toEqual(paidBefore);
  });

  it("DISABLE_RATE_LIMIT=true is ignored in production: the 11th request is still refused before any paid call", async () => {
    vi.stubEnv("DISABLE_RATE_LIMIT", "true");
    for (let i = 0; i < 10; i++) expect((await post({ input: `Notion ${i}` })).status).toBe(200);
    const paidBefore = [fetchMock.mock.calls.length, parse.mock.calls.length];
    const res = await post({ input: "Notion eleven" });
    expect([res.status, (await res.json()).error.code]).toEqual([429, "ip_rate_limited"]);
    expect([fetchMock.mock.calls.length, parse.mock.calls.length]).toEqual(paidBefore);
  });

  it("no evidence -> run marked insufficient_evidence, no OpenAI call, no guide saved", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ results: [] }), { status: 200 }));
    await post({ input: "Zzyzx" });
    expect(rowForSlug(db, "zzyzx")?.library).toMatchObject({ status: "failed", error: "insufficient_evidence" });
    expect(rowForSlug(db, "zzyzx")?.guide).toEqual({});
    expect(parse).not.toHaveBeenCalled();
  });

  it("does not log keys or request bodies when a call fails", async () => {
    const errors = vi.mocked(console.error);
    fetchMock.mockResolvedValue(new Response("{}", { status: 401 }));
    await post({ input: "Notion" });
    const logged = JSON.stringify(errors.mock.calls);
    expect(logged).not.toContain(KEYS.tavily);
    expect(logged).not.toContain(KEYS.openai);
    expect(logged).not.toContain("203.0.113.7");
  });

  it("mock mode (development + flag) still bypasses both paid APIs even with keys present", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("MOCK_GENERATION", "true");
    await post({ input: "mock-empty" });
    expect(rowForSlug(db, "mock-empty")?.library.error).toBe("insufficient_evidence");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(parse).not.toHaveBeenCalled();
  });
});
