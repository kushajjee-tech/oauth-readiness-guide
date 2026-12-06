/**
 * An in-memory stand-in for the Supabase client, used ONLY by automated tests.
 *
 * It models the behaviour the app relies on (the rate-limit function's three results and
 * the guides table) but it is TypeScript, not PostgreSQL. It cannot prove that
 * supabase/schema.sql works: that needs a real Supabase project.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { randomUUID } from "node:crypto";
import type { GuideDb } from "@/lib/guide-store";
import type { RpcClient } from "@/lib/rate-limit";

export type FakeDb = GuideDb &
  RpcClient & {
    attempts: { ipHash: string; at: number }[];
    guides: Map<string, { app_input: string; guide: unknown; created_at: string }>;
    rpcCalls: Record<string, unknown>[];
    /** Make the next database call fail with this message. */
    failNext(message: string): void;
  };

export function createFakeDb(now: () => number = Date.now): FakeDb {
  const attempts: FakeDb["attempts"] = [];
  const guides: FakeDb["guides"] = new Map();
  const rpcCalls: Record<string, unknown>[] = [];
  let failure: string | null = null;
  const takeFailure = () => {
    const f = failure;
    failure = null;
    return f ? { message: f } : null;
  };

  const startOfUtcDay = (t: number) => {
    const d = new Date(t);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  };

  return {
    attempts,
    guides,
    rpcCalls,
    failNext(message) {
      failure = message;
    },

    async rpc(fn, args) {
      rpcCalls.push(args);
      const error = takeFailure();
      if (error) return { data: null, error };
      if (fn !== "try_record_generation_attempt") return { data: null, error: { message: "unknown function" } };
      const t = now();
      const ipHash = String(args.p_ip_hash);
      if (attempts.filter((a) => a.at >= startOfUtcDay(t)).length >= Number(args.p_global_limit)) {
        return { data: "daily_cap_reached", error: null };
      }
      if (attempts.filter((a) => a.ipHash === ipHash && a.at > t - 3_600_000).length >= Number(args.p_ip_limit)) {
        return { data: "ip_rate_limited", error: null };
      }
      attempts.push({ ipHash, at: t });
      return { data: "ok", error: null };
    },

    from() {
      const rowsBySlug = (slug: string) =>
        [...guides.entries()]
          .map(([id, row]) => ({ id, row }))
          .filter(({ row }) => (row.guide as { library?: { slug?: string } }).library?.slug === slug)
          .reverse() // newest first: Map keeps insertion order
          .map(({ id, row }) => ({
            id,
            created_at: row.created_at,
            library: (row.guide as { library?: unknown }).library ?? null,
          }));
      return {
        insert: (row: { app_input: string; guide: unknown }) => ({
          select: () => ({
            single: async () => {
              const error = takeFailure();
              if (error) return { data: null, error };
              const id = randomUUID();
              guides.set(id, { ...row, created_at: new Date(now()).toISOString() });
              return { data: { id }, error: null };
            },
          }),
        }),
        update: (values: { guide: unknown }) => ({
          eq: async (_column: "id", id: string) => {
            const error = takeFailure();
            if (error) return { error };
            const row = guides.get(id);
            if (row) guides.set(id, { ...row, guide: values.guide });
            return { error: null };
          },
        }),
        select: (columns: string) => ({
          // The home page listing: every row with a library record, newest first, with JSON paths picked out.
          not: () => ({
            order: () => ({
              limit: async (count: number) => {
                const error = takeFailure();
                if (error) return { data: null, error };
                const rows = [...guides.entries()]
                  .filter(([, row]) => (row.guide as { library?: unknown }).library)
                  .reverse()
                  .slice(0, count)
                  .map(([id, row]) => {
                    const g = row.guide as Record<string, any>;
                    return {
                      id,
                      created_at: row.created_at,
                      library: g.library,
                      app: g.app ?? null,
                      difficulty: g.readiness?.difficulty ?? null,
                      approval: g.approval?.required ?? null,
                      setup: g.timeEstimate?.activeSetup ?? null,
                      generatedAt: g.meta?.generatedAt ?? null,
                    };
                  });
                return { data: columns.includes("app:guide->app") ? rows : null, error: null };
              },
            }),
          }),
          eq: (_column: string, value: string) => ({
            maybeSingle: async () => {
              const error = takeFailure();
              if (error) return { data: null, error };
              const row = guides.get(value);
              return { data: row ? { guide: row.guide } : null, error: null };
            },
            order: () => ({
              limit: async (count: number) => {
                const error = takeFailure();
                if (error) return { data: null, error };
                if (columns !== "id, created_at, library:guide->library") return { data: null, error: { message: "unexpected select" } };
                return { data: rowsBySlug(value).slice(0, count), error: null };
              },
            }),
          }),
        }),
      } as unknown as ReturnType<GuideDb["from"]>;
    },
  };
}

/** The newest row stored for a library slug, with its library record and guide. */
export function rowForSlug(db: FakeDb, slug: string) {
  const rows = [...db.guides.values()].filter((r) => (r.guide as { library?: { slug?: string } }).library?.slug === slug);
  const row = rows.at(-1);
  if (!row) return undefined;
  const { library, ...guide } = row.guide as { library: { slug: string; status: string; error?: string } } & Record<string, unknown>;
  return { app_input: row.app_input, library, guide: guide as unknown as import("@/lib/guide-schema").Guide };
}
