-- OAuth Readiness Guide: database schema (docs/TECHNICAL_DESIGN.md §4).
--
-- Run this ONCE per Supabase project, in the SQL editor. It is safe to run again
-- (create ... if not exists / create or replace).
--
-- Security model: the browser never talks to Supabase. Only the server, using the
-- secret (service_role) key, reads and writes these tables. Row Level Security is on
-- with NO policies, so the publishable/anon key can do nothing.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.guides (
  id          uuid        primary key default gen_random_uuid(),
  app_input   text        not null check (char_length(app_input) between 1 and 200), -- what the user typed
  guide       jsonb       not null check (jsonb_typeof(guide) = 'object'),           -- full verified guide document
  created_at  timestamptz not null default now()
);

create table if not exists public.generation_attempts (
  id          bigint      generated always as identity primary key,
  ip_hash     text        not null check (char_length(ip_hash) between 1 and 128),   -- salted SHA-256; never the raw IP
  created_at  timestamptz not null default now()
);

create index if not exists generation_attempts_ip_created_idx on public.generation_attempts (ip_hash, created_at);
create index if not exists generation_attempts_created_idx    on public.generation_attempts (created_at);

-- ---------------------------------------------------------------------------
-- Row Level Security: enabled, no policies = no access for anon/authenticated.
-- The table privileges are also revoked, as a second lock.
-- ---------------------------------------------------------------------------

alter table public.guides              enable row level security;
alter table public.generation_attempts enable row level security;

revoke all on public.guides              from anon, authenticated;
revoke all on public.generation_attempts from anon, authenticated;

-- The server connects as service_role. It bypasses RLS but still needs table privileges,
-- and newer Supabase projects do not grant them automatically on new tables.
grant all on public.guides              to service_role;
grant all on public.generation_attempts to service_role;

-- ---------------------------------------------------------------------------
-- Atomic rate limiting
--
-- try_record_generation_attempt(ip_hash, per-IP hourly limit, global daily limit)
--   returns 'ok'                 attempt recorded, the caller may proceed
--           'daily_cap_reached'  too many attempts since 00:00 UTC today (all callers)
--           'ip_rate_limited'    too many attempts from this IP in the last rolling hour
--
-- The advisory lock makes the check-then-insert one serial step, so two simultaneous
-- requests cannot both pass a limit. Rejected calls record nothing.
-- ---------------------------------------------------------------------------

create or replace function public.try_record_generation_attempt(
  p_ip_hash      text,
  p_ip_limit     integer,
  p_global_limit integer
)
returns text
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_day_start   timestamptz;
  v_global_used integer;
  v_ip_used     integer;
begin
  if p_ip_hash is null or char_length(p_ip_hash) = 0 then
    raise exception 'p_ip_hash is required';
  end if;
  if p_ip_limit is null or p_ip_limit < 1 or p_global_limit is null or p_global_limit < 1 then
    raise exception 'limits must be positive';
  end if;

  -- One lock for the whole function; released automatically at the end of the transaction.
  perform pg_advisory_xact_lock(7301001);

  -- Start of the current UTC day.
  v_day_start := date_trunc('day', now() at time zone 'UTC') at time zone 'UTC';

  select count(*) into v_global_used
  from public.generation_attempts
  where created_at >= v_day_start;
  if v_global_used >= p_global_limit then
    return 'daily_cap_reached';
  end if;

  select count(*) into v_ip_used
  from public.generation_attempts
  where ip_hash = p_ip_hash
    and created_at > now() - interval '1 hour';
  if v_ip_used >= p_ip_limit then
    return 'ip_rate_limited';
  end if;

  insert into public.generation_attempts (ip_hash) values (p_ip_hash);
  return 'ok';
end;
$$;

-- Postgres grants EXECUTE to PUBLIC by default and Supabase exposes functions over its
-- Data API, so this revoke is required: only the server (service_role) may call it.
revoke all on function public.try_record_generation_attempt(text, integer, integer) from public;
revoke all on function public.try_record_generation_attempt(text, integer, integer) from anon, authenticated;
grant execute on function public.try_record_generation_attempt(text, integer, integer) to service_role;
