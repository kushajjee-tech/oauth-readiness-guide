import { describe, expect, it, vi } from "vitest";
import {
  isRateLimitDisabled,
  GLOBAL_LIMIT_PER_DAY,
  IP_LIMIT_PER_HOUR,
  getClientIp,
  hashIp,
  tryRecordAttempt,
} from "@/lib/rate-limit";
import { createFakeDb } from "./helpers/fake-db";

const headers = (value?: string) => new Headers(value === undefined ? {} : { "x-forwarded-for": value });

describe("limits", () => {
  it("are 10 per IP per hour and 50 per day, as approved", () => {
    expect(IP_LIMIT_PER_HOUR).toBe(10);
    expect(GLOBAL_LIMIT_PER_DAY).toBe(50);
  });
});

describe("getClientIp", () => {
  const vercel = { NODE_ENV: "production", VERCEL: "1" };
  const elsewhere = { NODE_ENV: "production" };

  it("on Vercel, uses the client IP in x-forwarded-for (leftmost value)", () => {
    expect(getClientIp(headers("203.0.113.9"), vercel)).toBe("203.0.113.9");
    expect(getClientIp(headers("203.0.113.9, 10.0.0.1"), vercel)).toBe("203.0.113.9");
    expect(getClientIp(headers("  203.0.113.9  "), vercel)).toBe("203.0.113.9");
    expect(getClientIp(headers("2001:db8::1"), vercel)).toBe("2001:db8::1");
  });

  it("off Vercel, ignores x-forwarded-for entirely, so a client cannot choose its own bucket", () => {
    for (const spoof of ["203.0.113.9", "198.51.100.1", "10.0.0.1, 203.0.113.9"]) {
      expect(getClientIp(headers(spoof), elsewhere)).toBe("unknown");
    }
    expect(getClientIp(headers("203.0.113.9"), { NODE_ENV: "test" })).toBe("unknown");
    expect(getClientIp(headers("203.0.113.9"), {})).toBe("unknown");
  });

  it("does not treat a look-alike VERCEL value as Vercel", () => {
    for (const v of ["", "0", "true", "yes", " 1"]) {
      expect(getClientIp(headers("203.0.113.9"), { NODE_ENV: "production", VERCEL: v })).toBe("unknown");
    }
  });

  it("the request cannot make itself look like Vercel", () => {
    const h = new Headers({ "x-forwarded-for": "203.0.113.9", "x-vercel-id": "iad1::abc", "x-vercel-forwarded-for": "203.0.113.9", VERCEL: "1" });
    expect(getClientIp(h, elsewhere)).toBe("unknown");
  });

  it("on Vercel, a missing or malformed value goes to the shared 'unknown' bucket", () => {
    expect(getClientIp(headers(), vercel)).toBe("unknown");
    expect(getClientIp(headers(""), vercel)).toBe("unknown");
    expect(getClientIp(headers("not-an-ip"), vercel)).toBe("unknown");
    expect(getClientIp(headers("<script>"), vercel)).toBe("unknown");
    expect(getClientIp(headers("999.1.1.1"), vercel)).toBe("unknown");
  });

  it("on Vercel, trusts no header other than x-forwarded-for", () => {
    const h = new Headers({ "x-real-ip": "198.51.100.1", "x-client-ip": "198.51.100.2", forwarded: "for=198.51.100.3" });
    expect(getClientIp(h, vercel)).toBe("unknown");
  });

  it("uses one 'local' bucket in development, whatever the headers say", () => {
    expect(getClientIp(headers("203.0.113.9"), { NODE_ENV: "development" })).toBe("local");
    expect(getClientIp(headers("203.0.113.9"), { NODE_ENV: "development", VERCEL: "1" })).toBe("local");
    expect(getClientIp(headers(), { NODE_ENV: "development" })).toBe("local");
  });

  it("reads process.env by default", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL", "");
    expect(getClientIp(headers("203.0.113.9"))).toBe("unknown");
    vi.stubEnv("VERCEL", "1");
    expect(getClientIp(headers("203.0.113.9"))).toBe("203.0.113.9");
    vi.unstubAllEnvs();
  });
});

describe("hashIp", () => {
  it("is a stable 64-character hex digest that does not contain the IP", () => {
    const h = hashIp("203.0.113.9", "a-long-enough-salt-value");
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(h).toBe(hashIp("203.0.113.9", "a-long-enough-salt-value"));
    expect(h).not.toContain("203");
  });

  it("differs by IP and by salt", () => {
    const salt = "a-long-enough-salt-value";
    expect(hashIp("203.0.113.9", salt)).not.toBe(hashIp("203.0.113.10", salt));
    expect(hashIp("203.0.113.9", salt)).not.toBe(hashIp("203.0.113.9", "another-long-salt-value"));
  });
});

describe("tryRecordAttempt", () => {
  it("calls the database function with the approved limits and the hashed IP", async () => {
    const db = createFakeDb();
    await tryRecordAttempt(db, "hash-a");
    expect(db.rpcCalls).toEqual([{ p_ip_hash: "hash-a", p_ip_limit: 10, p_global_limit: 50 }]);
  });

  it("allows 10 attempts per IP, rejects the 11th, and records nothing for the rejection", async () => {
    const db = createFakeDb();
    const results = [];
    for (let i = 0; i < 11; i++) results.push(await tryRecordAttempt(db, "hash-a"));
    expect(results).toEqual([...Array(10).fill("ok"), "ip_rate_limited"]);
    expect(db.attempts).toHaveLength(10);
  });

  it("limits each IP separately", async () => {
    const db = createFakeDb();
    for (let i = 0; i < 5; i++) await tryRecordAttempt(db, "hash-a");
    expect(await tryRecordAttempt(db, "hash-b")).toBe("ok");
  });

  it("frees an IP after the rolling hour", async () => {
    let now = Date.UTC(2026, 11, 5, 10, 0, 0);
    const db = createFakeDb(() => now);
    for (let i = 0; i < 10; i++) await tryRecordAttempt(db, "hash-a");
    expect(await tryRecordAttempt(db, "hash-a")).toBe("ip_rate_limited");
    now += 3_600_001;
    expect(await tryRecordAttempt(db, "hash-a")).toBe("ok");
  });

  it("stops everyone at 50 per UTC day and resets at midnight UTC", async () => {
    let now = Date.UTC(2026, 11, 5, 23, 0, 0);
    const db = createFakeDb(() => now);
    for (let i = 0; i < 50; i++) expect(await tryRecordAttempt(db, `hash-${i}`)).toBe("ok");
    expect(await tryRecordAttempt(db, "hash-new")).toBe("daily_cap_reached");
    now = Date.UTC(2026, 11, 6, 0, 0, 1);
    expect(await tryRecordAttempt(db, "hash-new")).toBe("ok");
  });

  it("reports the daily cap before the IP limit", async () => {
    const db = createFakeDb();
    for (let i = 0; i < 10; i++) await tryRecordAttempt(db, "hash-a");
    for (let i = 0; i < 40; i++) await tryRecordAttempt(db, `other-${i}`);
    expect(await tryRecordAttempt(db, "hash-a")).toBe("daily_cap_reached");
  });

  it("throws, rather than allowing the request, when the database fails or answers oddly", async () => {
    const db = createFakeDb();
    db.failNext("connection refused");
    await expect(tryRecordAttempt(db, "hash-a")).rejects.toThrow(/Rate-limit check failed/);
    await expect(
      tryRecordAttempt({ rpc: async () => ({ data: "maybe", error: null }) }, "hash-a"),
    ).rejects.toThrow(/unexpected value/);
    await expect(tryRecordAttempt({ rpc: async () => ({ data: null, error: null }) }, "hash-a")).rejects.toThrow();
  });
});

describe("DISABLE_RATE_LIMIT is a development-only switch", () => {
  it("is on only for the flag set to true under development", () => {
    expect(isRateLimitDisabled({ NODE_ENV: "development", DISABLE_RATE_LIMIT: "true" })).toBe(true);
    for (const env of [
      { NODE_ENV: "production", DISABLE_RATE_LIMIT: "true" },
      { NODE_ENV: "test", DISABLE_RATE_LIMIT: "true" },
      { NODE_ENV: undefined, DISABLE_RATE_LIMIT: "true" },
      { NODE_ENV: "development", DISABLE_RATE_LIMIT: "false" },
      { NODE_ENV: "development", DISABLE_RATE_LIMIT: "" },
      { NODE_ENV: "development" },
    ]) {
      expect(isRateLimitDisabled(env), JSON.stringify(env)).toBe(false);
    }
  });
});
