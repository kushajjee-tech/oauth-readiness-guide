import { describe, expect, it, vi } from "vitest";
import { ERROR_INFO } from "@/lib/api-errors";
import { requestGuide } from "@/lib/generate-client";

const reply = (body: unknown, status = 200) =>
  vi.fn(async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status })) as unknown as typeof fetch;

describe("requestGuide", () => {
  it("posts JSON with the input and force flag to /api/generate", async () => {
    const fetchImpl = reply({ type: "generated", slug: "abc", status: "generating" });
    await requestGuide("Notion", true, fetchImpl);
    const [url, init] = vi.mocked(fetchImpl).mock.calls[0];
    expect(url).toBe("/api/generate");
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("content-type")).toBe("application/json");
    expect(JSON.parse(String(init?.body))).toEqual({ input: "Notion", force: true });
  });

  it("returns the guide's slug and status", async () => {
    expect(await requestGuide("Notion", false, reply({ type: "generated", slug: "abc", status: "generating" }))).toEqual({ type: "generated", slug: "abc", status: "generating" });
  });

  it("returns the curated slug", async () => {
    expect(await requestGuide("Slack", false, reply({ type: "curated", slug: "slack" }))).toEqual({ type: "curated", slug: "slack" });
  });

  it.each(Object.entries(ERROR_INFO))("maps the %s error and its retryable flag", async (code, info) => {
    const outcome = await requestGuide("x", false, reply({ error: { code, message: info.message } }, info.status));
    expect(outcome).toEqual({ type: "error", code, message: info.message, retryable: info.retryable });
  });

  it("only offers Retry for errors that may pass", () => {
    const retryable = Object.entries(ERROR_INFO).filter(([, i]) => i.retryable).map(([c]) => c);
    expect(retryable.sort()).toEqual(["generation_failed", "research_failed", "service_unavailable", "timeout"]);
  });

  it("treats a network failure as service_unavailable (retryable)", async () => {
    const outcome = await requestGuide("x", false, vi.fn(async () => { throw new TypeError("Failed to fetch"); }) as unknown as typeof fetch);
    expect(outcome).toMatchObject({ type: "error", code: "service_unavailable", retryable: true });
  });

  it("treats a client-side timeout as timeout (retryable)", async () => {
    const outcome = await requestGuide("x", false, vi.fn(async () => { throw new DOMException("timed out", "TimeoutError"); }) as unknown as typeof fetch);
    expect(outcome).toMatchObject({ code: "timeout", retryable: true });
  });

  it("does not trust an unexpected response", async () => {
    for (const fetchImpl of [
      reply("<html>502 Bad Gateway</html>", 502),
      reply("null"),
      reply({}),
      reply({ type: "generated" }),
      reply({ type: "generated", slug: 5, status: "ready" }),
      reply({ type: "generated", slug: "abc", status: "done" }),
      reply({ error: { code: "made_up", message: "x" } }, 500),
      reply({ type: "generated", slug: "abc", status: "ready" }, 500),
    ]) {
      expect(await requestGuide("x", false, fetchImpl)).toMatchObject({ type: "error", code: "service_unavailable" });
    }
  });

  it("falls back to the fixed message when the server sends none", async () => {
    const outcome = await requestGuide("x", false, reply({ error: { code: "timeout" } }, 504));
    expect(outcome).toMatchObject({ code: "timeout", message: ERROR_INFO.timeout.message });
  });
});

describe("requestGuide with a name and a website", () => {
  it("sends the name as input and the website separately", async () => {
    const fetchImpl = vi.fn(async (_url: unknown, init?: RequestInit) => {
      void init;
      return new Response(JSON.stringify({ type: "generated", slug: "abc", status: "ready" }), { status: 200 });
    });
    await requestGuide({ name: "Linear", website: "linear.app" }, false, fetchImpl as unknown as typeof fetch);
    const body = JSON.parse(String(fetchImpl.mock.calls[0][1]?.body));
    expect(body).toEqual({ input: "Linear", website: "linear.app", force: false });
    await requestGuide({ name: "Linear", website: null }, false, fetchImpl as unknown as typeof fetch);
    expect(JSON.parse(String(fetchImpl.mock.calls[1][1]?.body))).toEqual({ input: "Linear", force: false });
  });
});
