import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MOCK_EMPTY_INPUT,
  MOCK_FAIL_INPUT,
  createMockResearcher,
  isMockMode,
  warnIfMockFlagIgnored,
} from "@/lib/generation/mock";
import { PipelineError } from "@/lib/generation/types";
import { llmGuideOutputSchema } from "@/lib/guide-schema";
import { parseAppInput, type ParsedAppInput } from "@/lib/utils";

const input = (text: string): ParsedAppInput => {
  const r = parseAppInput(text);
  if (!r.ok) throw new Error(r.message);
  return r.value;
};

afterEach(() => vi.restoreAllMocks());

describe("isMockMode", () => {
  it("is on only with the flag AND NODE_ENV=development", () => {
    expect(isMockMode({ MOCK_GENERATION: "true", NODE_ENV: "development" })).toBe(true);
  });

  it.each([
    ["production", "true"],
    ["test", "true"],
    [undefined, "true"],
    ["development", "false"],
    ["development", "TRUE"],
    ["development", "1"],
    ["development", ""],
    ["development", undefined],
    ["production", undefined],
  ])("is off for NODE_ENV=%s MOCK_GENERATION=%s", (nodeEnv, flag) => {
    expect(isMockMode({ NODE_ENV: nodeEnv, MOCK_GENERATION: flag })).toBe(false);
  });

  it("reads process.env by default, so production ignores the flag", () => {
    vi.stubEnv("MOCK_GENERATION", "true");
    vi.stubEnv("NODE_ENV", "production");
    expect(isMockMode()).toBe(false);
    vi.stubEnv("NODE_ENV", "development");
    expect(isMockMode()).toBe(true);
    vi.unstubAllEnvs();
  });
});

describe("warnIfMockFlagIgnored", () => {
  it("warns (once) when the flag is set outside development, and never prints the environment", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    warnIfMockFlagIgnored({ MOCK_GENERATION: "true", NODE_ENV: "production" });
    warnIfMockFlagIgnored({ MOCK_GENERATION: "true", NODE_ENV: "production" });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toContain("ignored");
  });

  it("stays quiet when the flag is not set", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    warnIfMockFlagIgnored({ NODE_ENV: "production" });
    warnIfMockFlagIgnored({ MOCK_GENERATION: "true", NODE_ENV: "development" });
    expect(warn).not.toHaveBeenCalled();
  });
});

describe("mock researcher", () => {
  const researcher = createMockResearcher({ delayMs: 0 });

  it("is labelled mock and has no model", () => {
    expect(researcher.mock).toBe(true);
    expect(researcher.model).toBeNull();
  });

  it("returns obviously fake sources on a reserved .example domain, named after the input", async () => {
    const sources = await researcher.research(input("Notion"));
    expect(sources.map((s) => s.id)).toEqual(["S1", "S2", "S3"]);
    for (const s of sources) expect(new URL(s.url).hostname.endsWith(".example")).toBe(true);
    expect(sources[0].url).toContain("notion");
    expect(sources[0].title).toContain("Notion");
  });

  it("produces output that satisfies the model-output schema", async () => {
    const out = await researcher.write(input("Notion"), []);
    expect(llmGuideOutputSchema.safeParse(out).success).toBe(true);
    expect(out.app.name).toBe("Notion");
  });

  it("copes with quotes and backslashes in the name, even though input validation already rejects them", async () => {
    const awkward: ParsedAppInput = { raw: 'Dr "Q" \\ Co', name: 'Dr "Q" \\ Co', kind: "name", domain: null, website: null, typedName: 'Dr "Q" \\ Co' };
    const out = await researcher.write(awkward, []);
    expect(out.app.name).toBe('Dr "Q" \\ Co');
    expect((await researcher.research(awkward)).length).toBe(3);
  });

  it("returns no evidence for mock-empty and fails research for mock-fail", async () => {
    expect(await researcher.research(input(MOCK_EMPTY_INPUT))).toEqual([]);
    await expect(researcher.research(input(MOCK_FAIL_INPUT))).rejects.toMatchObject({ code: "research_failed" });
    await expect(researcher.research(input(MOCK_FAIL_INPUT))).rejects.toBeInstanceOf(PipelineError);
    await expect(researcher.research(input("MOCK-FAIL"))).rejects.toBeInstanceOf(PipelineError);
  });

  it("never makes a network request", async () => {
    const fetchSpy = vi.fn(() => {
      throw new Error("network call attempted");
    });
    vi.stubGlobal("fetch", fetchSpy);
    await researcher.research(input("Notion"));
    await researcher.write(input("Notion"), []);
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
