# Supabase verification checklist

Checkpoint B is **not** met until every step below passes on a real Supabase project.
Phase 3 was tested only against an in-memory fake, which cannot show that the SQL, the
locking or the permissions work.

**Use a separate development project**, not the one you will deploy with. Several steps insert
test rows and one clears the attempts table.

**Secrets:** never paste a key into a file, commit, chat or issue. Keys stay in `.env.local`
(git-ignored) and in your shell session. The commands below only reference variable names.

Run each SQL block in the Supabase dashboard's **SQL editor**, one block at a time (a
multi-statement run may execute as a single transaction, which would blur the time-based tests).

Record results in the table at the end.

---

## 0. Prerequisites

1. Create a free Supabase project (development).
2. Dashboard > Project Settings > API: note the project URL (only `https://<ref>.supabase.co`,
   **without** a `/rest/v1/` ending), the **secret** key
   (`sb_secret_…`, or the legacy `service_role` key) and the **publishable** key
   (`sb_publishable_…`, or the legacy `anon` key).
3. Create `.env.local` from `.env.example` and fill in `SUPABASE_URL`, `SUPABASE_SECRET_KEY`,
   `IP_HASH_SALT` (`openssl rand -hex 32`) and `MOCK_GENERATION=true`.
4. Load the values into your current shell only (nothing is printed):
   ```bash
   set -a; source .env.local; set +a
   ```
5. For the permission tests, also export the publishable key **in the shell** (not in a file):
   ```bash
   read -r -s SUPABASE_PUBLISHABLE_KEY && export SUPABASE_PUBLISHABLE_KEY
   ```
   Paste the key, press Enter. Nothing is echoed.

> The `curl` examples send the key in the `apikey` header. If you use the **legacy** JWT keys
> and get a 401 where success is expected, add `-H "Authorization: Bearer $KEY"` as well.

---

## 1. Schema creation

1. Paste the whole of `supabase/schema.sql` into the SQL editor and run it.
   **Expect:** success, no errors.
2. Run it a second time. **Expect:** success again (it is safe to re-run).
3. Check the objects:
   ```sql
   select table_name from information_schema.tables
   where table_schema = 'public' and table_name in ('guides', 'generation_attempts');
   ```
   **Expect:** both tables.
   ```sql
   select indexname from pg_indexes
   where schemaname = 'public' and tablename = 'generation_attempts';
   ```
   **Expect:** `generation_attempts_ip_created_idx`, `generation_attempts_created_idx` (plus the primary key).
   ```sql
   select proname, prosecdef as security_definer, proconfig
   from pg_proc where proname = 'try_record_generation_attempt';
   ```
   **Expect:** one row, `security_definer = false`, `proconfig` containing `search_path=public, pg_temp`.
4. Newer Supabase projects do not grant table access to `service_role` automatically. `schema.sql`
   grants it explicitly. If the server gets `permission denied for table guides` (HTTP 403) with the
   secret key, the grants did not run: re-run `schema.sql`.
5. If a later `rpc` call returns 404, the API cache is stale. Run `notify pgrst, 'reload schema';` and retry.

---

## Running this without SQL-editor access

Everything except the catalog queries (1, 6a, 6b, 7a) can be run through the REST API with the secret
key: call the function through `/rest/v1/rpc/...`, insert back-dated rows with `POST
/rest/v1/generation_attempts`, count rows with `Prefer: count=exact`, and clean up with `DELETE`.
URL-encode `+` as `%2B` in timestamp filters, or the filter silently matches nothing.

## 2. The rate-limit function, branch by branch

All calls use the `verify-` prefix so they are easy to find and remove.
Each block returns exactly what is shown.

**2a. Per-IP limit (5 per rolling hour).** Seven calls for one IP:
```sql
select r, count(*)
from (select public.try_record_generation_attempt('verify-ip-a', 5, 1000) as r
      from generate_series(1, 7)) t
group by r order by r;
```
**Expect:** `ip_rate_limited` = 2, `ok` = 5. Then check the rejected calls recorded nothing:
```sql
select count(*) from public.generation_attempts where ip_hash = 'verify-ip-a';
```
**Expect:** 5.

**2b. A different IP is not affected:**
```sql
select public.try_record_generation_attempt('verify-ip-b', 5, 1000);
```
**Expect:** `ok`.

**2c. The hour is a rolling window.** Attempts older than an hour stop counting; recent ones count:
```sql
insert into public.generation_attempts (ip_hash, created_at)
select 'verify-ip-old', now() - interval '61 minutes' from generate_series(1, 5);
select public.try_record_generation_attempt('verify-ip-old', 5, 1000);
```
**Expect:** `ok`.
```sql
insert into public.generation_attempts (ip_hash, created_at)
select 'verify-ip-recent', now() - interval '59 minutes' from generate_series(1, 5);
select public.try_record_generation_attempt('verify-ip-recent', 5, 1000);
```
**Expect:** `ip_rate_limited`.

**2d. The daily cap uses the UTC day, and yesterday does not count.**
First note today's count (it is at least 1 after the steps above):
```sql
select count(*) as baseline from public.generation_attempts
where created_at >= date_trunc('day', now() at time zone 'UTC') at time zone 'UTC';
```
Add three rows from the last second of yesterday (UTC), then call with a limit of `baseline + 1`.
Replace `<BASELINE>` with the number you just read:
```sql
insert into public.generation_attempts (ip_hash, created_at)
select 'verify-yesterday',
       (date_trunc('day', now() at time zone 'UTC') at time zone 'UTC') - interval '1 second'
from generate_series(1, 3);

select public.try_record_generation_attempt('verify-day-1', 5, <BASELINE> + 1);
```
**Expect:** `ok` (if yesterday's rows were wrongly counted this would be `daily_cap_reached`).
```sql
select public.try_record_generation_attempt('verify-day-2', 5, <BASELINE> + 1);
```
**Expect:** `daily_cap_reached`.

**2e. Daily cap is checked before the IP limit.** `verify-ip-a` is already at its hourly limit:
```sql
select public.try_record_generation_attempt('verify-ip-a', 5, 1);
```
**Expect:** `daily_cap_reached` (not `ip_rate_limited`).

**2f. Bad arguments are refused:**
```sql
select public.try_record_generation_attempt('', 5, 50);
select public.try_record_generation_attempt('verify-x', 0, 50);
```
**Expect:** an error for each (`p_ip_hash is required`, `limits must be positive`).

---

## 3. Five per hour per IP, with the real limits (50 global)

The function takes the limits as arguments; the app always passes 5 and 50. Confirm with a
dry look at the call the app makes (`lib/rate-limit.ts`): `p_ip_limit: 5`, `p_global_limit: 50`.

Then test the real numbers, with a unique IP:
```sql
select r, count(*)
from (select public.try_record_generation_attempt('verify-real-ip', 5, 50) as r
      from generate_series(1, 6)) t
group by r order by r;
```
**Expect:** `ip_rate_limited` = 1, `ok` = 5.

---

## 4. Fifty per day, globally

First clear today's test data so the count is easy to reason about (**development project only**):
```sql
delete from public.generation_attempts;
```
Then 52 attempts from 52 different IPs with the real limits:
```sql
select r, count(*)
from (select public.try_record_generation_attempt('verify-global-' || g, 5, 50) as r
      from generate_series(1, 52) g) t
group by r order by r;
```
**Expect:** `daily_cap_reached` = 2, `ok` = 50.
```sql
select count(*) from public.generation_attempts
where created_at >= date_trunc('day', now() at time zone 'UTC') at time zone 'UTC';
```
**Expect:** 50.

Clear again before continuing: `delete from public.generation_attempts;`

---

## 5. Parallel requests (the atomicity test)

This is the test that shows the advisory lock works. Twenty simultaneous calls for one IP with a
limit of 5 must produce **exactly** five `ok`, never six or more.

```bash
seq 1 20 | xargs -P 20 -I{} curl -s -X POST "$SUPABASE_URL/rest/v1/rpc/try_record_generation_attempt" \
  -H "apikey: $SUPABASE_SECRET_KEY" -H "Content-Type: application/json" \
  -d '{"p_ip_hash":"verify-parallel","p_ip_limit":5,"p_global_limit":1000}' -w '\n' | sort | uniq -c
```
**Expect:**
```
   5 "ok"
  15 "ip_rate_limited"
```
Repeat the whole block three times after `delete from public.generation_attempts where ip_hash = 'verify-parallel';`.
The numbers must be identical each time.

**Global cap in parallel.** Read the baseline (SQL from 2d), then run 30 callers with distinct
IPs and a global limit of `baseline + 10`:
```bash
BASELINE=0   # set to the number from the SQL above (0 after the clean-up in section 4)
seq 1 30 | xargs -P 30 -I{} curl -s -X POST "$SUPABASE_URL/rest/v1/rpc/try_record_generation_attempt" \
  -H "apikey: $SUPABASE_SECRET_KEY" -H "Content-Type: application/json" \
  -d "{\"p_ip_hash\":\"verify-par-global-{}\",\"p_ip_limit\":5,\"p_global_limit\":$((BASELINE + 10))}" -w '\n' | sort | uniq -c
```
**Expect:** `10 "ok"` and `20 "daily_cap_reached"`.

Clean up: `delete from public.generation_attempts;`

---

## 6. Row Level Security and table permissions

**6a. Catalog checks (SQL editor):**
```sql
select c.relname, c.relrowsecurity
from pg_class c where c.oid in ('public.guides'::regclass, 'public.generation_attempts'::regclass);
```
**Expect:** both `relrowsecurity = true`.
```sql
select count(*) from pg_policies where schemaname = 'public';
```
**Expect:** 0 (no policies at all).
```sql
select grantee, table_name, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name in ('guides', 'generation_attempts')
  and grantee in ('anon', 'authenticated', 'PUBLIC');
```
**Expect:** no rows.

**6b. Behaviour as each browser-facing role (SQL editor).** Run each of the four lines below as its own run:
```sql
begin; set local role anon;          select * from public.guides;              rollback;
begin; set local role anon;          select * from public.generation_attempts; rollback;
begin; set local role authenticated; select * from public.guides;              rollback;
begin; set local role authenticated; insert into public.guides (app_input, guide) values ('x', '{}'); rollback;
```
**Expect:** `permission denied for table …` every time, never rows.

**6c. Through the public REST API with the publishable key** (what a browser could do):
```bash
curl -s -i "$SUPABASE_URL/rest/v1/guides?select=*" -H "apikey: $SUPABASE_PUBLISHABLE_KEY" | head -20
curl -s -i "$SUPABASE_URL/rest/v1/generation_attempts?select=*" -H "apikey: $SUPABASE_PUBLISHABLE_KEY" | head -20
curl -s -i -X POST "$SUPABASE_URL/rest/v1/guides" -H "apikey: $SUPABASE_PUBLISHABLE_KEY" \
  -H "Content-Type: application/json" -d '{"app_input":"x","guide":{}}' | head -20
```
**Expect:** an error response (HTTP 401 or 403, code `42501`, "permission denied for table …"). It must
**never** return rows, and the third call must not create one. After these calls:
`select count(*) from public.guides where app_input = 'x';` **Expect:** 0.

---

## 7. Function execution permissions

**7a. Catalog:**
```sql
select has_function_privilege('anon',         'public.try_record_generation_attempt(text,integer,integer)', 'execute') as anon,
       has_function_privilege('authenticated','public.try_record_generation_attempt(text,integer,integer)', 'execute') as authenticated,
       has_function_privilege('service_role', 'public.try_record_generation_attempt(text,integer,integer)', 'execute') as service_role;
```
**Expect:** `false`, `false`, `true`.
```sql
select proacl from pg_proc where proname = 'try_record_generation_attempt';
```
**Expect:** only `postgres` and `service_role` listed, for example `{postgres=X/postgres,service_role=X/postgres}`.
An entry that starts with `=X/` (empty name before `=`) means PUBLIC can still execute it: **fail**.

**7b. Through the REST API with the publishable key:**
```bash
curl -s -i -X POST "$SUPABASE_URL/rest/v1/rpc/try_record_generation_attempt" \
  -H "apikey: $SUPABASE_PUBLISHABLE_KEY" -H "Content-Type: application/json" \
  -d '{"p_ip_hash":"verify-anon","p_ip_limit":5,"p_global_limit":50}' | head -20
```
**Expect:** an error (HTTP 401 or 403, code `42501`, "permission denied for function …"), not `"ok"`.
```sql
select count(*) from public.generation_attempts where ip_hash = 'verify-anon';
```
**Expect:** 0.

**7c. The same call with the secret key works** (this is how the app calls it): see the commands in
section 5. **Expect:** `"ok"`.

---

## 8. Successful mock generation and persistence (the real app)

1. Clear test data: `delete from public.generation_attempts; delete from public.guides;`
2. Start the app: `npm run dev` (needs the `.env.local` from step 0).
3. Open <http://localhost:3000/generate>, enter `Notion`, press Generate.
   **Expect:** staged progress, then a guide at `/generated/<uuid>` with the "AI-generated" badge,
   a generation date and the "Sample data, mock mode" banner.
4. In the SQL editor:
   ```sql
   select id, app_input, guide->>'kind' as kind, guide->'meta'->>'mock' as mock,
          jsonb_array_length(guide->'sources') as sources, created_at
   from public.guides order by created_at desc limit 5;
   ```
   **Expect:** one row: `app_input = Notion`, `kind = generated`, `mock = true`, the same `id` as the URL.
5. ```sql
   select ip_hash, length(ip_hash) as len from public.generation_attempts;
   ```
   **Expect:** one row, `len = 64`, a hex string. It must **not** be `local`, `127.0.0.1`, `::1` or any readable IP.
6. **Persistence:** stop the dev server, start it again, reload the same `/generated/<uuid>` URL.
   **Expect:** the same guide. Then open the URL in a private window. **Expect:** the same guide.
7. **Unknown guide:** open `/generated/00000000-0000-4000-8000-000000000000`.
   **Expect:** the not-found page and HTTP 404:
   `curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/generated/00000000-0000-4000-8000-000000000000`
8. **Error paths:** generate `mock-empty` (**expect** "Not enough documentation found", no new row in `guides`)
   and `mock-fail` (**expect** "Research failed" with Retry; Retry adds another row to
   `generation_attempts`).
9. **Curated app:** generate `Slack`. **Expect:** the curated notice and **no** new `generation_attempts` row.
10. **Limit through the app:** run five more distinct generations (`Linear`, `Asana`, …) until the
    table holds five rows for the hash, then a sixth. **Expect:** "Hourly limit reached", no new
    attempt row, no new guide.
11. **Parallel through the app.** Clear attempts (`delete from public.generation_attempts;`), then:
    ```bash
    seq 1 10 | xargs -P 10 -I{} curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:3000/api/generate \
      -H "Content-Type: application/json" -d '{"input":"verify-app-{}"}' | sort | uniq -c
    ```
    **Expect:** `5 200` and `5 429`, and exactly 5 rows in `generation_attempts`.
12. **No data leak to the browser:** with the app open, search the page source and network tab for your
    Supabase URL host and for `sb_`. **Expect:** no match.

---

## 9. Clean up

On the development project:
```sql
delete from public.generation_attempts;
delete from public.guides;
```
Then delete `.env.local` if it was only for this check, and close the shell session (or `unset
SUPABASE_SECRET_KEY SUPABASE_PUBLISHABLE_KEY`).

---

## Sign-off

| # | Check | Pass / fail | Notes |
|---|---|---|---|
| 1 | Schema runs, and re-runs, without error; objects exist | | |
| 2a–2f | Function branches: per-IP, other IP, rolling hour, UTC day, order of checks, bad arguments | | |
| 3 | Real limits: 5th ok, 6th `ip_rate_limited` | | |
| 4 | 50 ok then `daily_cap_reached` | | |
| 5 | 20 parallel calls: exactly 5 `ok` (three runs); global parallel: exactly 10 `ok` | | |
| 6 | RLS on, no policies, no anon/authenticated grants; REST with publishable key denied | | |
| 7 | Function executable by `service_role` only; publishable key denied | | |
| 8 | Mock generation persisted, reloadable after restart, hashed IP only, 404 for unknown id | | |
| 8.10–8.11 | Limit and parallel behaviour through the app | | |

Checkpoint B is met only when every row is **pass**.

## When deployed on Vercel (later)

The IP rule in `lib/rate-limit.ts` trusts `x-forwarded-for` only when `VERCEL=1`. After the first
deploy, generate once and check that `generation_attempts.ip_hash` differs from the hash seen in
local development, and that two different networks (for example Wi-Fi and a phone) get separate
limits. If everyone shares one limit, **Enable access to System Environment Variables** is probably off
in the Vercel project settings.
