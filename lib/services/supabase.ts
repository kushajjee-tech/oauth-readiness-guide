/**
 * Server-side Supabase client, using the secret key (bypasses Row Level Security).
 * Created on first use, so pages and routes that never touch the database need no
 * Supabase settings. Never import this from a client component: it is server-only.
 */
import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "@/lib/env";
import type { GuideDb } from "@/lib/guide-store";
import type { RpcClient } from "@/lib/rate-limit";

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (!client) {
    const { SUPABASE_URL, SUPABASE_SECRET_KEY } = getSupabaseEnv();
    client = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
      // A server-side client with no user sessions: nothing to persist or refresh.
      auth: { persistSession: false, autoRefreshToken: false },
      // Next.js caches fetch results by default; database reads must always be fresh.
      global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
    });
  }
  return client;
}

/**
 * The database as the small interfaces the app actually uses (guide-store, rate-limit).
 * Narrowing here keeps those modules testable with plain fakes; the real client has
 * exactly these methods (from/insert/select/eq/maybeSingle/single and rpc).
 */
export function getDb(): GuideDb & RpcClient {
  return getSupabase() as unknown as GuideDb & RpcClient;
}
