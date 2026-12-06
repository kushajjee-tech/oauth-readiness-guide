import { afterEach, describe, expect, it, vi } from "vitest";
import { ConfigError, getIpHashSalt, getOpenAiModel, getResearchKeys, getSupabaseEnv, hasResearchKeys } from "@/lib/env";

afterEach(() => vi.unstubAllEnvs());

describe("server env", () => {
  it("names the missing variables but never prints a value", () => {
    vi.stubEnv("SUPABASE_URL", "");
    vi.stubEnv("SUPABASE_SECRET_KEY", "");
    const error = (() => {
      try {
        getSupabaseEnv();
      } catch (e) {
        return e as Error;
      }
    })();
    expect(error).toBeInstanceOf(ConfigError);
    expect(error!.message).toContain("SUPABASE_URL");
    expect(error!.message).toContain("SUPABASE_SECRET_KEY");
  });

  it("does not echo a bad value in its message", () => {
    vi.stubEnv("SUPABASE_URL", "not-a-url-secret-ish");
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_abc123");
    expect(() => getSupabaseEnv()).toThrowError(/SUPABASE_URL/);
    try {
      getSupabaseEnv();
    } catch (e) {
      expect((e as Error).message).not.toContain("not-a-url-secret-ish");
      expect((e as Error).message).not.toContain("sb_secret_abc123");
    }
  });

  it("returns valid Supabase settings", () => {
    vi.stubEnv("SUPABASE_URL", "https://abc.supabase.co");
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_x");
    expect(getSupabaseEnv()).toEqual({ SUPABASE_URL: "https://abc.supabase.co", SUPABASE_SECRET_KEY: "sb_secret_x" });
  });

  it("requires a salt of at least 16 characters", () => {
    vi.stubEnv("IP_HASH_SALT", "short");
    expect(() => getIpHashSalt()).toThrow(ConfigError);
    vi.stubEnv("IP_HASH_SALT", "0123456789abcdef");
    expect(getIpHashSalt()).toBe("0123456789abcdef");
  });

  it("reads the OpenAI model here, with the documented default", () => {
    vi.stubEnv("OPENAI_MODEL", "");
    expect(getOpenAiModel()).toBe("gpt-5.4-mini");
    vi.stubEnv("OPENAI_MODEL", "custom-model");
    expect(getOpenAiModel()).toBe("custom-model");
  });
});

describe("live-generation keys", () => {
  it("are reported present only when both are set, without exposing them", () => {
    vi.stubEnv("TAVILY_API_KEY", "");
    vi.stubEnv("OPENAI_API_KEY", "sk-x");
    expect(hasResearchKeys()).toBe(false);
    vi.stubEnv("TAVILY_API_KEY", "   ");
    expect(hasResearchKeys()).toBe(false);
    vi.stubEnv("TAVILY_API_KEY", "tvly-x");
    expect(hasResearchKeys()).toBe(true);
    expect(getResearchKeys()).toEqual({ tavilyApiKey: "tvly-x", openAiApiKey: "sk-x" });
  });

  it("names the missing variable but never a value", () => {
    vi.stubEnv("TAVILY_API_KEY", "tvly-secret");
    vi.stubEnv("OPENAI_API_KEY", "");
    try {
      getResearchKeys();
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(ConfigError);
      expect((e as Error).message).toContain("OPENAI_API_KEY");
      expect((e as Error).message).not.toContain("tvly-secret");
    }
  });
});
