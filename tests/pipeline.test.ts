import { describe, expect, it, vi } from "vitest";
import { ERROR_INFO } from "@/lib/api-errors";
import { createMockResearcher } from "@/lib/generation/mock";
import { runGeneration, startGeneration, type PipelineDeps } from "@/lib/generation/pipeline";
import { PipelineError, type Researcher } from "@/lib/generation/types";
import { guideSchema } from "@/lib/guide-schema";
import type { RateLimitResult } from "@/lib/rate-limit";
import { libraryStub, llmOutput, sources } from "./helpers/builders";

type Calls = string[];

/** Stubbed outside world that records the order of calls. */
function setup(
  over: {
    researcher?: Researcher | null;
    limit?: RateLimitResult | Error;
    saveError?: Error;
    state?: "generating" | "ready" | "none";
  } = {},
) {
  const calls: Calls = [];
  const stub = libraryStub({ calls, saveError: over.saveError, state: over.state });
  const saved = stub.saved;
  const logs: unknown[][] = [];
  const researcher: Researcher =
    over.researcher === undefined
      ? {
          mock: false,
          model: "test-model",
          research: vi.fn(async () => {
            calls.push("research");
            return sources();
          }),
          write: vi.fn(async () => {
            calls.push("write");
            return llmOutput();
          }),
        }
      : (over.researcher as Researcher);
  const deps: PipelineDeps = {
    researcher: over.researcher === null ? null : researcher,
    recordAttempt: vi.fn(async () => {
      calls.push("attempt");
      if (over.limit instanceof Error) throw over.limit;
      return over.limit ?? "ok";
    }),
    library: stub.library,
    now: () => new Date("2026-12-05T10:00:00.000Z"),
    log: (...args) => logs.push(args),
    timeouts: { researchMs: 200, writeMs: 200 },
  };
  return { deps, calls, saved, logs, researcher, stub };
}

const errorCode = (r: { body: unknown }) => (r.body as { error?: { code: string } }).error?.code;

describe("request validation", () => {
  it.each([
    [undefined],
    [null],
    ["hubspot"],
    [{}],
    [{ input: 42 }],
    [{ input: "x" }],
    [{ input: "hubspot", extra: true }],
    [{ input: "hubspot", force: "yes" }],
  ])("rejects body %j with 400, no attempt, no research", async (body) => {
    const { deps, calls } = setup();
    const result = await runGeneration(body, deps);
    expect(result.status).toBe(400);
    expect(errorCode(result)).toBe("invalid_input");
    expect(calls).toEqual([]);
  });

  it("gives a specific message for bad input and records no attempt", async () => {
    const { deps, calls } = setup();
    const result = await runGeneration({ input: "http://192.168.0.1" }, deps);
    expect(result.status).toBe(400);
    expect(JSON.stringify(result.body)).toContain("IP address");
    expect(calls).toEqual([]);
  });
});

describe("curated matching", () => {
  it.each(["Slack", "slack", "slack.com", "https://api.slack.com/x", "gdrive", "Google Drive", "hubspot", "HubSpot CRM"])(
    "answers %s with its curated guide and records no attempt",
    async (input) => {
      const { deps, calls } = setup();
      const result = await runGeneration({ input }, deps);
      expect(result.status).toBe(200);
      expect(result.body).toMatchObject({ type: "curated" });
      expect(calls).toEqual([]);
    },
  );

  it("returns the right slug", async () => {
    const { deps } = setup();
    expect((await runGeneration({ input: "gdrive" }, deps)).body).toEqual({ type: "curated", slug: "google-drive" });
  });

  it("generates anyway when force is true, using the curated guide's official domains", async () => {
    const { deps, calls, saved } = setup();
    const result = await runGeneration({ input: "HubSpot", force: true }, deps);
    expect(result.body).toMatchObject({ type: "generated" });
    expect(calls).toEqual(["attempt", "start", "research", "write", "save"]);
    expect(saved[0].guide.app.officialDomains).toEqual(["hubspot.com"]);
  });
});

describe("cost control order", () => {
  it("runs attempt -> research -> write -> save, once each, on success", async () => {
    const { deps, calls, researcher, saved } = setup();
    const result = await runGeneration({ input: "Notion" }, deps);
    expect(result).toEqual({ status: 200, body: { type: "generated", slug: "notion", status: "ready" } });
    expect(calls).toEqual(["attempt", "start", "research", "write", "save"]);
    expect(researcher.research).toHaveBeenCalledTimes(1);
    expect(researcher.write).toHaveBeenCalledTimes(1);
    expect(saved[0].appInput).toBe("Notion");
    expect(guideSchema.safeParse(saved[0].guide).success).toBe(true);
  });

  it.each([
    ["ip_rate_limited", 429],
    ["daily_cap_reached", 429],
  ] as const)("on %s: answers %i and never researches, writes or saves", async (limit, status) => {
    const { deps, calls, researcher } = setup({ limit });
    const result = await runGeneration({ input: "Notion" }, deps);
    expect(result.status).toBe(status);
    expect(errorCode(result)).toBe(limit);
    expect(calls).toEqual(["attempt"]);
    expect(researcher.research).not.toHaveBeenCalled();
    expect(researcher.write).not.toHaveBeenCalled();
  });

  it("fails closed when the rate limiter cannot answer", async () => {
    const { deps, calls, logs } = setup({ limit: new Error("db down password=hunter2") });
    const result = await runGeneration({ input: "Notion" }, deps);
    expect(result.status).toBe(503);
    expect(errorCode(result)).toBe("service_unavailable");
    expect(calls).toEqual(["attempt"]);
    expect(logs).toHaveLength(1);
    expect(JSON.stringify(result.body)).not.toContain("hunter2");
  });

  it("answers not_configured before recording an attempt when there is no researcher", async () => {
    const { deps, calls } = setup({ researcher: null });
    const result = await runGeneration({ input: "Notion" }, deps);
    expect(result.status).toBe(503);
    expect(errorCode(result)).toBe("not_configured");
    expect(calls).toEqual([]);
  });
});

describe("evidence gate and failures", () => {
  it("returns 422 with no model call and nothing saved when research finds nothing", async () => {
    const { deps, calls, researcher } = setup();
    vi.mocked(researcher.research).mockResolvedValueOnce([]);
    const result = await runGeneration({ input: "Notion" }, deps);
    expect(result.status).toBe(422);
    expect(errorCode(result)).toBe("insufficient_evidence");
    expect(researcher.write).not.toHaveBeenCalled();
    expect(calls).not.toContain("save");
  });

  it("maps a research failure to 502 research_failed, once, with no retry", async () => {
    const { deps, researcher, calls } = setup();
    vi.mocked(researcher.research).mockRejectedValue(new Error("Tavily 401 key=tvly-SECRET"));
    const result = await runGeneration({ input: "Notion" }, deps);
    expect(result.status).toBe(502);
    expect(errorCode(result)).toBe("research_failed");
    expect(researcher.research).toHaveBeenCalledTimes(1);
    expect(calls).not.toContain("write");
    expect(JSON.stringify(result.body)).not.toContain("tvly");
  });

  it("maps a model failure to 502 generation_failed, once, with no retry or save", async () => {
    const { deps, researcher, calls } = setup();
    vi.mocked(researcher.write).mockRejectedValue(new Error("OpenAI 500 sk-SECRET stack at line 1"));
    const result = await runGeneration({ input: "Notion" }, deps);
    expect(result.status).toBe(502);
    expect(errorCode(result)).toBe("generation_failed");
    expect(researcher.write).toHaveBeenCalledTimes(1);
    expect(calls).not.toContain("save");
    expect(JSON.stringify(result.body)).not.toMatch(/sk-SECRET|stack/);
  });

  it("treats model output that does not match the schema as generation_failed", async () => {
    const { deps, researcher, calls } = setup();
    vi.mocked(researcher.write).mockResolvedValue({ app: { name: "x" } } as never);
    const result = await runGeneration({ input: "Notion" }, deps);
    expect(errorCode(result)).toBe("generation_failed");
    expect(calls).not.toContain("save");
  });

  it("keeps a typed error code raised by a researcher", async () => {
    const { deps, researcher } = setup();
    vi.mocked(researcher.research).mockRejectedValue(new PipelineError("timeout"));
    expect(errorCode(await runGeneration({ input: "Notion" }, deps))).toBe("timeout");
  });

  it("answers 504 timeout when research takes too long", async () => {
    const { deps, researcher } = setup();
    vi.mocked(researcher.research).mockImplementation(() => new Promise(() => {}));
    const result = await runGeneration({ input: "Notion" }, deps);
    expect(result.status).toBe(504);
    expect(errorCode(result)).toBe("timeout");
  });

  it("answers 504 timeout when writing takes too long", async () => {
    const { deps, researcher, calls } = setup();
    vi.mocked(researcher.write).mockImplementation(() => new Promise(() => {}));
    const result = await runGeneration({ input: "Notion" }, deps);
    expect(result.status).toBe(504);
    expect(calls).not.toContain("save");
  });

  it("answers 503 and hides the detail when saving fails", async () => {
    const { deps, logs } = setup({ saveError: new Error("insert failed: secret-key-xyz") });
    const result = await runGeneration({ input: "Notion" }, deps);
    expect(result.status).toBe(503);
    expect(errorCode(result)).toBe("service_unavailable");
    expect(logs).toHaveLength(1);
    expect(JSON.stringify(result.body)).not.toContain("secret-key-xyz");
  });

  it("every error response uses the fixed message for its code", async () => {
    const { deps, researcher } = setup();
    vi.mocked(researcher.research).mockRejectedValue(new Error("anything"));
    const result = await runGeneration({ input: "Notion" }, deps);
    expect(result.body).toEqual({ error: { code: "research_failed", message: ERROR_INFO.research_failed.message } });
  });
});

describe("verification inside the pipeline", () => {
  it("ignores domains and claims the model makes about itself", async () => {
    const { deps, researcher, saved } = setup();
    vi.mocked(researcher.research).mockResolvedValue([
      { id: "S1", url: "https://evil.example/hubspot-oauth", title: "Totally official docs", excerpt: "x" },
    ]);
    vi.mocked(researcher.write).mockResolvedValue({
      ...llmOutput(),
      app: { name: "HubSpot", description: "d", category: "CRM & Sales", officialDomains: ["evil.example"] },
    } as never);
    await runGeneration({ input: "HubSpot CRM tool" }, deps);
    const guide = saved[0].guide;
    expect(guide.app.officialDomains).toEqual([]);
    expect(guide.sources[0].isOfficial).toBe(false);
    expect(JSON.stringify(guide)).not.toContain('"confidence":"verified"');
    expect(guide.agentAssessment.counts.verified).toBe(0);
  });

  it("treats a website the user typed as the official domain", async () => {
    const { deps, researcher, saved } = setup();
    vi.mocked(researcher.research).mockResolvedValue([
      { id: "S1", url: "https://developers.notion.so/docs", title: "Docs", excerpt: "x" },
    ]);
    await runGeneration({ input: "https://www.notion.so/pricing" }, deps);
    expect(saved[0].guide.app).toMatchObject({ website: "https://notion.so", officialDomains: ["notion.so"] });
    expect(saved[0].guide.sources[0].isOfficial).toBe(true);
  });

  it("records the model id and mock flag from the researcher", async () => {
    const { deps, saved } = setup();
    await runGeneration({ input: "Notion" }, deps);
    expect(saved[0].guide.meta).toMatchObject({ model: "test-model", mock: false });
  });
});

describe("with the mock researcher", () => {
  const withMock = () => setup({ researcher: createMockResearcher({ delayMs: 0 }) });

  it("generates a labelled, verified sample guide", async () => {
    const { deps, saved, calls } = withMock();
    const result = await runGeneration({ input: "Notion" }, deps);
    expect(result.body).toMatchObject({ type: "generated" });
    expect(calls).toEqual(["attempt", "start", "save"]);
    const guide = saved[0].guide;
    expect(guide.meta).toMatchObject({ mock: true, model: null, generatedAt: "2026-12-05T10:00:00.000Z" });
    expect(guide.kind).toBe("generated");
    expect(guide.app.officialDomains).toEqual(["notion.example"]);
    // The fixture's deliberate flaws are corrected by the real verification code.
    expect(JSON.stringify(guide)).not.toContain("S9");
    expect(guide.timeEstimate.externalWaiting).toMatchObject({ basis: "inferred" });
    expect(guide.timeEstimate.externalWaiting.claim.confidence).toBe("inferred");
    expect(guide.sources.find((s) => s.id === "S3")?.isOfficial).toBe(false);
    expect(guide.sources.find((s) => s.id === "S1")?.isOfficial).toBe(true);
    expect(guide.agentAssessment.counts.verified).toBeGreaterThan(0);
    expect(guide.agentAssessment.counts.unknown).toBeGreaterThan(0);
  });

  it("downgrades everything when the user supplies a website the mock sources are not on", async () => {
    const { deps, saved } = withMock();
    await runGeneration({ input: "notion.so" }, deps);
    expect(saved[0].guide.agentAssessment.counts.verified).toBe(0);
  });

  it("mock-empty: 422 insufficient evidence, nothing saved, attempt still counted", async () => {
    const { deps, calls, stub } = withMock();
    const result = await runGeneration({ input: "mock-empty" }, deps);
    expect(result.status).toBe(422);
    expect(errorCode(result)).toBe("insufficient_evidence");
    // The page existed from the start; the run is marked failed, and no guide is stored.
    expect(calls).toEqual(["attempt", "start"]);
    expect(stub.failed).toEqual(["insufficient_evidence"]);
    expect(stub.saved).toHaveLength(0);
  });

  it("mock-fail: 502 research failure, nothing saved", async () => {
    const { deps, calls, stub } = withMock();
    const result = await runGeneration({ input: "mock-fail" }, deps);
    expect(result.status).toBe(502);
    expect(errorCode(result)).toBe("research_failed");
    expect(calls).toEqual(["attempt", "start"]);
    expect(stub.failed).toEqual(["research_failed"]);
  });

  it("a retry of mock-fail is a new attempt", async () => {
    const { deps, calls } = withMock();
    await runGeneration({ input: "mock-fail" }, deps);
    await runGeneration({ input: "mock-fail" }, deps);
    expect(calls.filter((c) => c === "attempt")).toHaveLength(2);
  });
});

describe("the guide library", () => {
  it("opens a saved guide instead of researching again, at no cost", async () => {
    const { deps, calls } = setup({ state: "ready" });
    const result = await runGeneration({ input: "Pendo", website: "pendo.io" }, deps);
    expect(result).toEqual({ status: 200, body: { type: "generated", slug: "pendo", status: "ready" } });
    expect(calls).toEqual([]); // no attempt recorded, nothing researched
  });

  it("joins a run already in progress instead of starting a second one, even on Regenerate", async () => {
    for (const force of [false, true]) {
      const { deps, calls } = setup({ state: "generating" });
      const result = await runGeneration({ input: "Pendo", force }, deps);
      expect(result.body).toEqual({ type: "generated", slug: "pendo", status: "generating" });
      expect(calls).toEqual([]);
    }
  });

  it("Regenerate writes a new version and counts as an attempt", async () => {
    const { deps, calls } = setup({ state: "ready" });
    const result = await runGeneration({ input: "Pendo", force: true }, deps);
    expect(result.body).toEqual({ type: "generated", slug: "pendo", status: "ready" });
    expect(calls).toEqual(["attempt", "start", "research", "write", "save"]);
  });

  it("answers with the URL before any research, and stores the request for Regenerate", async () => {
    const { deps, calls, stub } = setup();
    const { result, work } = await startGeneration({ input: "Pendo", website: "https://www.pendo.io/" }, deps);
    expect(result.body).toEqual({ type: "generated", slug: "pendo", status: "generating" });
    expect(calls).toEqual(["attempt", "start"]);
    expect(stub.started[0].meta).toMatchObject({
      slug: "pendo",
      status: "generating",
      name: "Pendo",
      website: "https://www.pendo.io/",
      startedAt: "2026-12-05T10:00:00.000Z",
    });
    expect(await work!()).toEqual({ status: 200, body: { type: "generated", slug: "pendo", status: "ready" } });
    expect(calls).toEqual(["attempt", "start", "research", "write", "save"]);
  });

  it("keys a name-only request by the name, and a website by its domain", async () => {
    const slugOf = async (body: object) => {
      const { deps } = setup();
      const { result } = await startGeneration(body, deps);
      return (result.body as { slug: string }).slug;
    };
    expect(await slugOf({ input: "Notion" })).toBe("notion");
    expect(await slugOf({ input: "notion.so" })).toBe("notion");
    expect(await slugOf({ input: "Google Drive" })).toBe("google-drive");
  });

  it("gives a fresh guide of a curated app its own slug, so the curated page stays", async () => {
    const { deps } = setup();
    const { result } = await startGeneration({ input: "Slack", force: true }, deps);
    expect(result.body).toEqual({ type: "generated", slug: "slack-generated", status: "generating" });
  });

  it("answers 503 and starts nothing when the library cannot be read", async () => {
    const { deps, calls } = setup();
    deps.library.state = async () => {
      throw new Error("db down");
    };
    const result = await runGeneration({ input: "Pendo" }, deps);
    expect(errorCode(result)).toBe("service_unavailable");
    expect(calls).toEqual([]);
  });
});
