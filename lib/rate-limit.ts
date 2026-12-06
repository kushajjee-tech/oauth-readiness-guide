/**
 * Rate limiting (docs/TECHNICAL_DESIGN.md §4.3, §6.4). The counting itself is one
 * PostgreSQL function (supabase/schema.sql) so two simultaneous requests cannot both
 * pass a limit; this file holds the limits, works out who the caller is and calls it.
 */
import "server-only";
import { createHash } from "node:crypto";
import { isIP } from "node:net";

/** Attempts one IP may start per rolling hour. */
export const IP_LIMIT_PER_HOUR = 10;
/** Attempts everyone together may start per UTC day. */
export const GLOBAL_LIMIT_PER_DAY = 50;

export type RateLimitResult = "ok" | "ip_rate_limited" | "daily_cap_reached";

/** The one Supabase method used here, so tests can pass a small fake. */
export type RpcClient = {
  rpc(
    fn: string,
    args: Record<string, unknown>,
  ): PromiseLike<{ data: unknown; error: { message: string } | null }>;
};

type IpEnv = { NODE_ENV?: string; VERCEL?: string };

/**
 * The caller's IP, taken only from a header the hosting platform sets itself.
 *
 * x-forwarded-for is client-controlled on any server that is not behind a trusted proxy:
 * anyone could send a different value with every request and dodge the limit. So it is
 * read ONLY when running on Vercel (`VERCEL=1`, which Vercel sets and a client cannot),
 * where Vercel's documentation says it overwrites the header and does not forward
 * external values. Everywhere else (`next start` locally, a self-hosted server, a
 * different proxy) every caller shares one "unknown" bucket: the limit becomes stricter,
 * never weaker. No other header is read.
 *
 *  - development: one "local" bucket
 *  - Vercel: the first valid IP in x-forwarded-for (Vercel sets a single client IP)
 *  - anything else, or a missing or malformed value: the shared "unknown" bucket
 *
 * See "Client IP and rate limiting" in the README for the production configuration.
 */
export function getClientIp(headers: Pick<Headers, "get">, env: IpEnv = process.env): string {
  if (env.NODE_ENV === "development") return "local";
  if (env.VERCEL !== "1") return "unknown";
  const first = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return first && isIP(first) !== 0 ? first : "unknown";
}

/** Salted SHA-256 of the IP. The raw IP is never stored or logged. */
/**
 * Development convenience: DISABLE_RATE_LIMIT=true skips the limit (and the attempt record)
 * so a developer can try many generations locally. It works only under `next dev`: in a
 * production build or `next start` the flag is ignored and the limits always apply.
 */
export function isRateLimitDisabled(env: { NODE_ENV?: string; DISABLE_RATE_LIMIT?: string } = process.env): boolean {
  return env.DISABLE_RATE_LIMIT === "true" && env.NODE_ENV === "development";
}

export function hashIp(ip: string, salt: string): string {
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex");
}

/**
 * Atomically count and record one generation attempt. Throws if the database cannot
 * answer: the caller must treat that as "do not proceed" (fail closed), never as "allowed".
 */
export async function tryRecordAttempt(client: RpcClient, ipHash: string): Promise<RateLimitResult> {
  const { data, error } = await client.rpc("try_record_generation_attempt", {
    p_ip_hash: ipHash,
    p_ip_limit: IP_LIMIT_PER_HOUR,
    p_global_limit: GLOBAL_LIMIT_PER_DAY,
  });
  if (error) throw new Error(`Rate-limit check failed: ${error.message}`);
  if (data === "ok" || data === "ip_rate_limited" || data === "daily_cap_reached") return data;
  throw new Error("Rate-limit check returned an unexpected value.");
}
