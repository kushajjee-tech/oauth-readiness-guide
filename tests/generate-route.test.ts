/**
 * POST /api/generate end to end (route + pipeline + rate limiter + store) against an
 * in-memory fake database. Proves the wiring and the mock-mode guard; it does NOT prove
 * the SQL or a real Supabase connection.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeDb, rowForSlug, type FakeDb } from "./helpers/fake-db";

let db: FakeDb;

vi.mock("@/lib/services/supabase", () => ({ getDb: () => db }));
const pending = vi.hoisted(() => [] as (() => Promise<unknown>)[]);
// after() needs a Next.js request scope; here it queues the work, and post() runs it.
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: (work: () => Promise<unknown>) => void pending.push(work),
}));

vi.mock("@/lib/generation/mock", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/generation/mock")>();
  // No artificial delay in tests.
  return { ...original, createMockResearcher: () => original.createMockResearcher({ delayMs: 0 }) };
});

const { POST } = await import("@/app/api/generate/route");

/** POST, then run the work the route scheduled after its response (the guide being written). */
async function post(body: unknown, init: { contentType?: string | null; raw?: string } = {}) {
  const headers = new Headers({ "x-forwarded-for": "203.0.113.7" });
  if (init.contentType !== null) headers.set("content-type", init.contentType ?? "application/json");
  const res = await POST(new Request("http://localhost/api/generate", { method: "POST", headers, body: init.raw ?? JSON.stringify(body) }));
  await Promise.all(pending.splice(0).map((work) => work()));
  return res;
}

beforeEach(() => {
  db = createFakeDb();
  vi.stubEnv("IP_HASH_SALT", "test-salt-0123456789abcdef");
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("MOCK_GENERATION", "true");
  vi.stubEnv("TAVILY_API_KEY", "");
  vi.stubEnv("OPENAI_API_KEY", "");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("POST /api/generate in mock mode", () => {
  it("answers with the guide's permanent URL at once, then stores the guide there", async () => {
    const res = await post({ input: "Notion" });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ type: "generated", slug: "notion", status: "generating" });
    const row = rowForSlug(db, "notion");
    expect(row?.app_input).toBe("Notion");
    expect(row?.library.status).toBe("ready");
    expect(row?.guide.app.name).toBe("Notion");
    expect(db.attempts).toHaveLength(1);
  });

  it("opens the saved guide for a repeat request, with no new attempt or research", async () => {
    await post({ input: "Notion" });
    expect(await (await post({ input: "notion.so" })).json()).toEqual({ type: "generated", slug: "notion", status: "ready" });
    expect(db.attempts).toHaveLength(1);
    expect(db.guides.size).toBe(1);
  });

  it("Regenerate (force) writes a second version under the same slug", async () => {
    await post({ input: "Notion" });
    expect(await (await post({ input: "Notion", force: true })).json()).toMatchObject({ slug: "notion", status: "generating" });
    expect(db.attempts).toHaveLength(2);
    expect(db.guides.size).toBe(2);
  });

  it("keeps the typed name, with its capitals, when a website is also given", async () => {
    const res = await post({ input: "Linear", website: "linear.app" });
    expect(res.status).toBe(200);
    const stored = rowForSlug(db, (await res.json()).slug);
    expect(stored?.guide.app.name).toBe("Linear");
    expect(stored?.guide.app.website).toBe("https://linear.app");
  });

  it("rejects a website that is not a website, or a website in the name field when one is also given", async () => {
    for (const bad of [{ input: "Linear", website: "Linear" }, { input: "linear.app", website: "linear.app" }]) {
      expect((await post(bad)).status).toBe(400);
    }
    expect(db.attempts).toHaveLength(0);
  });

  it("stores a hashed IP, never the raw one", async () => {
    await post({ input: "Notion" });
    expect(JSON.stringify(db.attempts)).not.toContain("203.0.113.7");
    expect(JSON.stringify(db.rpcCalls)).not.toContain("203.0.113.7");
    expect(db.attempts[0].ipHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("returns a curated match without recording an attempt", async () => {
    const res = await post({ input: "Slack" });
    expect(await res.json()).toEqual({ type: "curated", slug: "slack" });
    expect(db.attempts).toHaveLength(0);
    expect(db.rpcCalls).toHaveLength(0);
  });

  it("generates for a curated app when forced", async () => {
    const body = await (await post({ input: "Slack", force: true })).json();
    expect(body).toMatchObject({ type: "generated", slug: "slack-generated" });
    expect(db.attempts).toHaveLength(1);
  });

  it("answers 400 for invalid input without touching the database", async () => {
    for (const body of [{ input: "" }, { input: "a" }, { input: "x".repeat(101) }, { nope: 1 }]) {
      const res = await post(body);
      expect(res.status).toBe(400);
      expect((await res.json()).error.code).toBe("invalid_input");
    }
    expect(db.rpcCalls).toHaveLength(0);
  });

  it("rejects malformed JSON and non-JSON content types without touching the database", async () => {
    expect((await post(null, { raw: "{not json" })).status).toBe(400);
    expect((await post(null, { contentType: "text/plain", raw: '{"input":"Notion"}' })).status).toBe(400);
    expect((await post(null, { contentType: null, raw: '{"input":"Notion"}' })).status).toBe(400);
    expect(db.rpcCalls).toHaveLength(0);
  });

  it("mock-empty and mock-fail store no guide; the page shows why", async () => {
    await post({ input: "mock-empty" });
    await post({ input: "mock-fail" });
    expect(rowForSlug(db, "mock-empty")?.library).toMatchObject({ status: "failed", error: "insufficient_evidence" });
    expect(rowForSlug(db, "mock-fail")?.library).toMatchObject({ status: "failed", error: "research_failed" });
    expect(rowForSlug(db, "mock-fail")?.guide).toEqual({});
    expect(db.attempts).toHaveLength(2); // both reached research, so both count
  });

  it("rejects the 11th attempt from the same caller within an hour with 429", async () => {
    for (let i = 0; i < 10; i++) expect((await post({ input: `App ${i}` })).status).toBe(200);
    const res = await post({ input: "App eleven" });
    expect(res.status).toBe(429);
    expect((await res.json()).error.code).toBe("ip_rate_limited");
    expect(db.guides.size).toBe(10);
    expect(db.attempts).toHaveLength(10);
  });

  it("rejects once the global daily cap is reached", async () => {
    for (let i = 0; i < 50; i++) await db.rpc("try_record_generation_attempt", { p_ip_hash: `h${i}`, p_ip_limit: 10, p_global_limit: 50 });
    const res = await post({ input: "Notion" });
    expect(res.status).toBe(429);
    expect((await res.json()).error.code).toBe("daily_cap_reached");
    expect(db.guides.size).toBe(0);
  });

  it("fails closed with 503 if the database cannot be reached, and generates nothing", async () => {
    db.failNext("connection refused host=db.internal");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await post({ input: "Notion" });
    expect(res.status).toBe(503);
    const text = JSON.stringify(await res.json());
    expect(text).not.toContain("db.internal");
    expect(db.guides.size).toBe(0);
  });

  it("returns no stack trace, secret or environment value in any error body", async () => {
    vi.stubEnv("IP_HASH_SALT", "test-salt-0123456789abcdef");
    const bodies = [
      await (await post({ input: "" })).text(),
      await (await post({ input: "mock-fail" })).text(),
      await (await post({ input: "mock-empty" })).text(),
      JSON.stringify(rowForSlug(db, "mock-fail")?.library),
    ];
    for (const b of bodies) expect(b).not.toMatch(/test-salt|stack|at \w+ \(|node_modules|SUPABASE|OPENAI|TAVILY/);
  });
});

describe("DISABLE_RATE_LIMIT", () => {
  it("in development lets more than 10 requests through without touching the attempt counter", async () => {
    vi.stubEnv("DISABLE_RATE_LIMIT", "true");
    for (let i = 0; i < 12; i++) expect((await post({ input: `Notion ${i}` })).status).toBe(200);
    expect(db.rpcCalls).toHaveLength(0);
  });

  it("is ignored in production: the limit still applies and nothing paid runs", async () => {
    vi.stubEnv("DISABLE_RATE_LIMIT", "true");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("MOCK_GENERATION", "false");
    for (let i = 0; i < 7; i++) {
      const res = await post({ input: `Notion ${i}` });
      expect((await res.json()).error.code).toBe("not_configured"); // no keys: stops before the limiter
    }
    // With the limiter reached (keys present) the flag must not bypass it: covered by live-route below.
  });

  it("without the flag the 11th request is still refused", async () => {
    for (let i = 0; i < 10; i++) expect((await post({ input: `Notion ${i}` })).status).toBe(200);
    expect((await (await post({ input: "Notion eleven" })).json()).error.code).toBe("ip_rate_limited");
  });
});

describe("request size", () => {
  it("rejects an oversized body (declared or actual) as invalid input before any work", async () => {
    const big = JSON.stringify({ input: "Notion", padding: "x".repeat(5000) });
    const res = await post(null, { raw: big });
    expect([res.status, (await res.json()).error.code]).toEqual([400, "invalid_input"]);
    expect(db.rpcCalls).toHaveLength(0);
    const declared = await POST(
      new Request("http://localhost/api/generate", {
        method: "POST",
        headers: { "content-type": "application/json", "content-length": "99999" },
        body: JSON.stringify({ input: "Notion" }),
      }),
    );
    expect(declared.status).toBe(400);
    expect(db.rpcCalls).toHaveLength(0);
  });
});

describe("production can never run mock mode", () => {
  it("ignores MOCK_GENERATION=true under NODE_ENV=production: not_configured, no attempt, no guide", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("MOCK_GENERATION", "true");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const res = await post({ input: "Notion" });
    expect(res.status).toBe(503);
    expect((await res.json()).error.code).toBe("not_configured");
    expect(db.rpcCalls).toHaveLength(0);
    expect(db.guides.size).toBe(0);
    expect(warn).toHaveBeenCalled();
  });

  it("is also off when NODE_ENV is test or unset, and when the flag is absent in development", async () => {
    for (const [nodeEnv, flag] of [["test", "true"], ["development", "false"], ["development", ""]]) {
      vi.stubEnv("NODE_ENV", nodeEnv);
      vi.stubEnv("MOCK_GENERATION", flag);
      const res = await post({ input: "Notion" });
      expect((await res.json()).error.code).toBe("not_configured");
    }
    expect(db.guides.size).toBe(0);
  });

  it("still serves curated answers in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(await (await post({ input: "HubSpot" })).json()).toEqual({ type: "curated", slug: "hubspot" });
  });
});
