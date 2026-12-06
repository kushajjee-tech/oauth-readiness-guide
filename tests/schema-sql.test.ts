/**
 * Static checks on supabase/schema.sql. They guard the security-relevant lines against
 * accidental edits. They do NOT run the SQL: that needs a real Supabase project.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const sql = readFileSync(new URL("../supabase/schema.sql", import.meta.url), "utf8");
const code = sql
  .split("\n")
  .filter((line) => !line.trim().startsWith("--"))
  .join("\n")
  .toLowerCase();

describe("supabase/schema.sql", () => {
  it("creates both tables with the designed columns", () => {
    expect(code).toMatch(/create table if not exists public\.guides[\s\S]*?id\s+uuid\s+primary key default gen_random_uuid\(\)/);
    expect(code).toMatch(/guide\s+jsonb\s+not null/);
    expect(code).toMatch(/create table if not exists public\.generation_attempts[\s\S]*?ip_hash\s+text\s+not null/);
    expect(code).toContain("generation_attempts_ip_created_idx");
    expect(code).toContain("generation_attempts_created_idx");
  });

  it("enables Row Level Security on both tables and defines no policies", () => {
    expect(code).toContain("alter table public.guides              enable row level security".toLowerCase());
    expect(code).toContain("alter table public.generation_attempts enable row level security".toLowerCase());
    expect(code).not.toContain("create policy");
  });

  it("revokes table access from anon and authenticated", () => {
    expect(code).toMatch(/revoke all on public\.guides\s+from anon, authenticated/);
    expect(code).toMatch(/revoke all on public\.generation_attempts\s+from anon, authenticated/);
  });

  it("grants the server's service_role access to both tables, and only that role", () => {
    expect(code).toMatch(/grant all on public\.guides\s+to service_role/);
    expect(code).toMatch(/grant all on public\.generation_attempts\s+to service_role/);
    expect(code).not.toMatch(/grant [^;]*on (table )?public\.(guides|generation_attempts)[^;]*to (public|anon|authenticated)/);
  });

  it("serialises the rate-limit check with a transaction-scoped advisory lock", () => {
    expect(code).toContain("pg_advisory_xact_lock");
    expect(code.indexOf("pg_advisory_xact_lock")).toBeLessThan(code.indexOf("insert into public.generation_attempts"));
  });

  it("counts the UTC day globally and a rolling hour per IP, then inserts, in that order", () => {
    const daily = code.indexOf("'daily_cap_reached'");
    const ip = code.indexOf("'ip_rate_limited'");
    const insert = code.indexOf("insert into public.generation_attempts");
    expect(code).toContain("date_trunc('day', now() at time zone 'utc') at time zone 'utc'");
    expect(code).toContain("interval '1 hour'");
    expect(daily).toBeGreaterThan(-1);
    expect(daily).toBeLessThan(ip);
    expect(ip).toBeLessThan(insert);
    expect(code).toMatch(/return 'ok'/);
  });

  it("limits who can execute the function to service_role", () => {
    const sig = "public.try_record_generation_attempt(text, integer, integer)";
    expect(code).toContain(`revoke all on function ${sig} from public`);
    expect(code).toContain(`revoke all on function ${sig} from anon, authenticated`);
    expect(code).toContain(`grant execute on function ${sig} to service_role`);
    expect(code).not.toMatch(/grant [^;]*to (public|anon|authenticated)/);
  });

  it("pins the function's search_path and runs it as the caller", () => {
    expect(code).toContain("security invoker");
    expect(code).toContain("set search_path = public, pg_temp");
  });
});
