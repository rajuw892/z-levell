-- ════════════════════════════════════════════════════════════
-- Z-LEVEL — full DB setup for a fresh Supabase project.
-- Paste this whole file into the Supabase SQL Editor and Run.
-- (base schema + all feature migrations, in dependency order)
-- ════════════════════════════════════════════════════════════

-- ╔═══ 20260101_base_schema ═══╗
-- ═══════════════════════════════════════════════════════════════════════
-- BASE SCHEMA — profiles, projects, credit_transactions.
--
-- These three tables were originally created in the Supabase dashboard of the
-- first project, so they were never captured as a repo migration. This file
-- recreates them so a fresh Supabase project can be fully provisioned with
-- `supabase db push`. It is timestamped BEFORE every feature migration
-- (20260522+) because publish_routing ALTERs projects, email_state ALTERs
-- profiles, and project_versions / jobs / site_views reference projects(id).
-- ═══════════════════════════════════════════════════════════════════════

-- ── profiles ───────────────────────────────────────────────────────────
-- One row per auth user. `credits` is the spend balance (see lib/credits.ts).
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  email      text,
  credits    int  not null default 0,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
drop policy if exists "owner reads own profile" on public.profiles;
create policy "owner reads own profile" on public.profiles
  for select using (id = auth.uid());

-- Auto-provision a profile (with demo credits) for every new signup, so users
-- can generate immediately. 500 credits ≈ 25 full sites at current pricing.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, credits)
  values (new.id, new.email, 500)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ── projects ───────────────────────────────────────────────────────────
-- One row per generated site. Driven by the pipeline (status/progress/phase)
-- and holds the full spec/assets/scene/code blobs + publishing fields.
-- (publish_routing later ADDs slug + custom_domain columns.)
create table if not exists public.projects (
  id              text primary key,
  user_id         uuid references auth.users(id) on delete cascade,
  status          text not null default 'idle',
  progress        int  not null default 0,
  current_phase   text,
  input           jsonb,
  style_preset_id text,
  spec            jsonb,
  assets          jsonb,
  scene_config    jsonb,
  website_code    jsonb,
  error           text,
  is_public       boolean not null default false,
  published_url   text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists projects_user_idx on public.projects (user_id, created_at desc);

alter table public.projects enable row level security;
-- Owner can read their own projects; published ones are world-readable.
-- (All writes go through the service role, which bypasses RLS.)
drop policy if exists "owner reads own projects" on public.projects;
create policy "owner reads own projects" on public.projects
  for select using (user_id = auth.uid());
drop policy if exists "anyone reads public projects" on public.projects;
create policy "anyone reads public projects" on public.projects
  for select using (is_public = true);

-- ── credit_transactions ────────────────────────────────────────────────
-- Append-only ledger of credit grants/charges/refunds (see lib/credits.ts).
create table if not exists public.credit_transactions (
  id         text primary key,
  user_id    uuid references auth.users(id) on delete cascade,
  amount     int  not null,
  action     text not null,
  project_id text,
  created_at timestamptz not null default now()
);

create index if not exists credit_tx_user_idx on public.credit_transactions (user_id, created_at desc);

alter table public.credit_transactions enable row level security;
drop policy if exists "owner reads own tx" on public.credit_transactions;
create policy "owner reads own tx" on public.credit_transactions
  for select using (user_id = auth.uid());

-- ╔═══ 20260522_rate_limits ═══╗
-- Postgres-based per-user rate limits (Phase 0).
--
-- Fixed-window counter: (user_id, bucket, window_start) → request count.
-- The bucket string encodes both action and window granularity, e.g.
-- 'generate:minute' or 'edit:day'. Caller is responsible for truncating
-- now() to the window boundary and passing it as window_start.
--
-- Used by: apps/web/lib/rate-limit.ts

CREATE TABLE IF NOT EXISTS public.rate_limits (
  user_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  bucket       text NOT NULL,
  window_start timestamptz NOT NULL,
  count        int  NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, bucket, window_start)
);

CREATE INDEX IF NOT EXISTS rate_limits_window_start_idx
  ON public.rate_limits (window_start);

ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;
-- No policies: service role only.

-- Atomic increment-and-check. Returns true if the request is allowed (the
-- caller's quota for this window is not yet exceeded), false otherwise.
-- The counter is incremented regardless so that bursts above the limit are
-- still recorded — useful for abuse detection later.
CREATE OR REPLACE FUNCTION public.consume_rate_limit(
  p_user_id      uuid,
  p_bucket       text,
  p_window_start timestamptz,
  p_limit        int
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new_count int;
BEGIN
  INSERT INTO public.rate_limits (user_id, bucket, window_start, count)
  VALUES (p_user_id, p_bucket, p_window_start, 1)
  ON CONFLICT (user_id, bucket, window_start) DO UPDATE
    SET count = public.rate_limits.count + 1
  RETURNING count INTO v_new_count;

  RETURN v_new_count <= p_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_rate_limit(uuid, text, timestamptz, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.consume_rate_limit(uuid, text, timestamptz, int) TO service_role;

-- ╔═══ 20260522_webhook_events ═══╗
-- Idempotency log for incoming webhooks (Phase 0).
--
-- Every webhook delivery is recorded here by its provider event id BEFORE the
-- side effect runs. A duplicate delivery (same id) hits the primary-key
-- conflict and is skipped, so credits, profile flags, etc. are granted at most
-- once per event.
--
-- Used by: apps/web/app/api/webhooks/dodo/route.ts

CREATE TABLE IF NOT EXISTS public.webhook_events (
  id              text PRIMARY KEY,
  source          text NOT NULL DEFAULT 'dodo',
  event_type      text NOT NULL,
  payload         jsonb,
  user_id         uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  credits_granted int,
  processed_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS webhook_events_processed_at_idx
  ON public.webhook_events (processed_at DESC);

CREATE INDEX IF NOT EXISTS webhook_events_user_id_idx
  ON public.webhook_events (user_id)
  WHERE user_id IS NOT NULL;

ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY;

-- No policies: only the service role can read or write this table. End users
-- must never see other users' webhook payloads.

-- ╔═══ 20260523_publish_routing ═══╗
-- Subdomain + custom domain publishing (Phase 3).
--
-- Every project that publishes gets a unique slug, served at
-- https://{slug}.zlevel.app via host-based middleware rewriting. Paid users
-- can additionally point a custom domain at us (DNS-validated via TXT).
--
-- Used by:
--   apps/web/middleware.ts
--   apps/web/app/_sites/[slug]/[[...path]]/route.ts
--   apps/web/app/api/project/[id]/slug/route.ts
--   apps/web/app/api/project/[id]/domain/route.ts (Commit B)

ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS slug                     text,
  ADD COLUMN IF NOT EXISTS custom_domain            text,
  ADD COLUMN IF NOT EXISTS custom_domain_verified   boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS custom_domain_dns_token  text;

-- Slugs are case-insensitive unique. Use a functional unique index so two
-- projects can't claim "Acme" and "acme".
CREATE UNIQUE INDEX IF NOT EXISTS projects_slug_lower_unique
  ON public.projects (lower(slug))
  WHERE slug IS NOT NULL;

-- Custom domains are case-insensitive unique.
CREATE UNIQUE INDEX IF NOT EXISTS projects_custom_domain_lower_unique
  ON public.projects (lower(custom_domain))
  WHERE custom_domain IS NOT NULL;

-- Speed up middleware host → project lookup. Verified domains only — an
-- unverified domain shouldn't resolve.
CREATE INDEX IF NOT EXISTS projects_custom_domain_verified_idx
  ON public.projects (lower(custom_domain))
  WHERE custom_domain IS NOT NULL AND custom_domain_verified = true;

-- Constraint: slug must be kebab-case (3–48 chars, lowercase, no leading/
-- trailing hyphen, no double-hyphen).
ALTER TABLE public.projects
  DROP CONSTRAINT IF EXISTS projects_slug_format_check;

ALTER TABLE public.projects
  ADD CONSTRAINT projects_slug_format_check
    CHECK (slug IS NULL OR slug ~ '^[a-z0-9]([a-z0-9-]{1,46}[a-z0-9])?$');

-- ╔═══ 20260524_project_versions ═══╗
-- Version history for the editor (Phase 4A).
--
-- Every chat edit snapshots the *pre-edit* websiteCode here so the user can
-- revert. We keep the last 10 versions per project (a trigger trims older
-- rows after each insert) — enough to undo any session of mistakes without
-- letting the table balloon.
--
-- Used by:
--   apps/web/lib/versions.ts
--   apps/web/app/api/project/[id]/edit/route.ts        (snapshot on edit)
--   apps/web/app/api/project/[id]/versions/route.ts    (list)
--   apps/web/app/api/project/[id]/versions/[versionId]/revert/route.ts

CREATE TABLE IF NOT EXISTS public.project_versions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id  text NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  files       jsonb NOT NULL,
  message     text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS project_versions_project_idx
  ON public.project_versions (project_id, created_at DESC);

ALTER TABLE public.project_versions ENABLE ROW LEVEL SECURITY;

-- Owner-only read. Writes go through the service role (api routes).
DROP POLICY IF EXISTS "owners can read their versions" ON public.project_versions;
CREATE POLICY "owners can read their versions"
  ON public.project_versions
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_versions.project_id
        AND p.user_id = auth.uid()
    )
  );

-- Keep at most 10 versions per project. Trigger runs after each insert and
-- prunes the tail. Cheaper than a periodic job for our edit volume.
CREATE OR REPLACE FUNCTION public.trim_project_versions()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.project_versions
  WHERE project_id = NEW.project_id
    AND id NOT IN (
      SELECT id FROM public.project_versions
      WHERE project_id = NEW.project_id
      ORDER BY created_at DESC
      LIMIT 10
    );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS project_versions_trim_after_insert ON public.project_versions;
CREATE TRIGGER project_versions_trim_after_insert
  AFTER INSERT ON public.project_versions
  FOR EACH ROW EXECUTE FUNCTION public.trim_project_versions();

-- ╔═══ 20260525_github_connections ═══╗
-- GitHub account links (Net-new: GitHub push).
--
-- One row per user that has connected their GitHub account. We store the
-- OAuth access token here so subsequent pushes don't need to re-prompt.
-- Tokens are sensitive: RLS denies all client access; only the service role
-- (used by the /api/github/* routes) can read them.
--
-- The token itself is opaque to us — it's GitHub-issued and bound to the
-- scopes we requested at OAuth time. If GitHub revokes it, our next push
-- returns 401 and the UI prompts a re-connect.

CREATE TABLE IF NOT EXISTS public.github_connections (
  user_id          uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  github_user_id   bigint NOT NULL,
  github_username  text NOT NULL,
  access_token     text NOT NULL,
  scopes           text NOT NULL DEFAULT '',
  linked_at        timestamptz NOT NULL DEFAULT now(),
  refreshed_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS github_connections_github_user_idx
  ON public.github_connections (github_user_id);

ALTER TABLE public.github_connections ENABLE ROW LEVEL SECURITY;

-- Owner can SEE that they're connected (and their github_username) but
-- never the token itself. Use the dedicated /api/github/me endpoint which
-- selects only the safe columns via the service-role client.
DROP POLICY IF EXISTS "owners can read their github connection metadata" ON public.github_connections;
-- Read-only for the owner. Writes are denied automatically (no INSERT/UPDATE
-- policy exists), so a WITH CHECK clause is both unnecessary and invalid on a
-- SELECT policy.
CREATE POLICY "owners can read their github connection metadata"
  ON public.github_connections
  FOR SELECT
  USING (user_id = auth.uid());

-- ╔═══ 20260603_jobs_queue ═══╗
-- Durable job queue for long-running generation work (Veo / ffmpeg), so jobs
-- survive process restarts on a long-lived server / container instead of being
-- lost when a fire-and-forget setImmediate handler dies.
--
-- Jobs are claimed atomically with FOR UPDATE SKIP LOCKED. A 'running' job whose
-- worker has gone silent for longer than p_stale_seconds (a crashed/restarted
-- worker) is re-claimed for crash recovery. Server-only: RLS is enabled with no
-- policies, so only the service role (the worker / API routes) can touch it.

create table if not exists public.jobs (
  id           uuid        primary key default gen_random_uuid(),
  project_id   text        not null references public.projects(id) on delete cascade,
  type         text        not null check (type in ('spec','generate','video-build','regenerate-image')),
  status       text        not null default 'queued' check (status in ('queued','running','done','failed')),
  attempts     int         not null default 0,
  max_attempts int         not null default 3,
  last_error   text,
  locked_at    timestamptz,
  locked_by    text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists jobs_runnable_idx on public.jobs (created_at) where status in ('queued','running');
create index if not exists jobs_project_idx  on public.jobs (project_id);

alter table public.jobs enable row level security;

-- Atomically claim the next runnable job: a queued job, or a 'running' job whose
-- worker has been silent past the stale window (crash recovery). Returns 0 or 1 rows.
create or replace function public.claim_job(p_worker text, p_stale_seconds int default 1800)
returns setof public.jobs
language plpgsql
as $$
begin
  return query
  update public.jobs j
     set status     = 'running',
         locked_at  = now(),
         locked_by  = p_worker,
         attempts   = j.attempts + 1,
         updated_at = now()
   where j.id = (
     select id
       from public.jobs
      where status = 'queued'
         or (status = 'running' and locked_at < now() - make_interval(secs => p_stale_seconds))
      order by created_at
       for update skip locked
      limit 1
   )
  returning j.*;
end;
$$;

-- ╔═══ 20260604_email_state ═══╗
-- Per-user email state tracking (Phase 6).
--
-- We send a welcome email once per user and throttle low-credit alerts to at
-- most one per 24h. Keep those flags on the profiles row so the API routes
-- and the worker can check/update with one UPDATE … WHERE … each.
--
-- Used by: apps/web/lib/email.ts

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS welcomed_at           timestamptz,
  ADD COLUMN IF NOT EXISTS low_credit_emailed_at timestamptz;

-- ╔═══ 20260604_jobs_payload ═══╗
-- Phase 5: per-job payload so regenerate jobs can carry user adjustments
-- (tweakNote / duration / motion). Without this column the worker has no way
-- to pass options through to the pipeline call.
--
-- Used by:
--   apps/web/lib/jobs.ts        (dispatchJob + executeProjectJob read/write)
--   apps/web/app/api/project/[id]/action/route.ts (sends tweak/duration/motion)

ALTER TABLE public.jobs
  ADD COLUMN IF NOT EXISTS payload jsonb;

-- ╔═══ 20260604_site_views ═══╗
-- Per-site view counts (Phase 6).
--
-- Every page load on a published Z-Level site fires a 1-pixel POST to
-- /api/sites/{slug}/view. We store the bare minimum: timestamp, optional
-- referrer + country (from CDN headers when available), and a short user-agent
-- fragment. No cookies, no IP — keeps GDPR concerns minimal.
--
-- Used by:
--   apps/web/app/api/sites/[slug]/view/route.ts (writer)
--   apps/web/app/api/project/[id]/analytics/route.ts (reader, owner-only)

CREATE TABLE IF NOT EXISTS public.site_views (
  id          bigserial PRIMARY KEY,
  project_id  text NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  ts          timestamptz NOT NULL DEFAULT now(),
  referrer    text,
  country     text,
  ua_short    text
);

CREATE INDEX IF NOT EXISTS site_views_project_ts_idx
  ON public.site_views (project_id, ts DESC);

ALTER TABLE public.site_views ENABLE ROW LEVEL SECURITY;
-- No policies: writes go through the service role from /api/sites/[slug]/view
-- (no user auth on that endpoint — it's a public site visitor); reads are
-- aggregated server-side in /api/project/[id]/analytics with an owner check.

-- ╔═══ 20260607_credits_atomic ═══╗
-- Atomic credit ops (Sprint 0): conditional decrement, atomic add, and an
-- idempotent refund keyed on the ledger row id. Replaces the old read-modify-
-- write in lib/credits.ts that could double-spend on concurrent requests.
create or replace function public.credit_deduct(
  p_user_id uuid, p_cost int, p_action text, p_project_id text default null
) returns int language plpgsql security definer set search_path = public as $$
declare v_remaining int;
begin
  if p_cost <= 0 then
    select credits into v_remaining from public.profiles where id = p_user_id;
    return v_remaining;
  end if;
  update public.profiles set credits = credits - p_cost
   where id = p_user_id and credits >= p_cost
  returning credits into v_remaining;
  if not found then return null; end if;
  insert into public.credit_transactions (id, user_id, amount, action, project_id)
  values (gen_random_uuid()::text, p_user_id, -p_cost, p_action, p_project_id);
  return v_remaining;
end; $$;

create or replace function public.credit_add(
  p_user_id uuid, p_amount int, p_action text, p_project_id text default null
) returns int language plpgsql security definer set search_path = public as $$
declare v_balance int;
begin
  update public.profiles set credits = credits + p_amount
   where id = p_user_id returning credits into v_balance;
  if not found then return null; end if;
  insert into public.credit_transactions (id, user_id, amount, action, project_id)
  values (gen_random_uuid()::text, p_user_id, p_amount, p_action, p_project_id);
  return v_balance;
end; $$;

create or replace function public.credit_refund(
  p_user_id uuid, p_amount int, p_action text, p_project_id text, p_key text
) returns int language plpgsql security definer set search_path = public as $$
declare v_balance int; v_rows int;
begin
  if p_amount <= 0 then
    select credits into v_balance from public.profiles where id = p_user_id;
    return v_balance;
  end if;
  insert into public.credit_transactions (id, user_id, amount, action, project_id)
  values (p_key, p_user_id, p_amount, p_action, p_project_id)
  on conflict (id) do nothing;
  get diagnostics v_rows = row_count;
  if v_rows > 0 then
    update public.profiles set credits = credits + p_amount
     where id = p_user_id returning credits into v_balance;
  else
    select credits into v_balance from public.profiles where id = p_user_id;
  end if;
  return v_balance;
end; $$;

revoke all on function public.credit_deduct(uuid, int, text, text) from public;
revoke all on function public.credit_add(uuid, int, text, text)    from public;
revoke all on function public.credit_refund(uuid, int, text, text, text) from public;
grant execute on function public.credit_deduct(uuid, int, text, text) to service_role;
grant execute on function public.credit_add(uuid, int, text, text)    to service_role;
grant execute on function public.credit_refund(uuid, int, text, text, text) to service_role;

-- ╔═══ 20260607_schema_unify ═══╗
-- chat_messages (queried by api/project/[id]/route.ts) + profiles billing/tier
-- columns. Previously only in the non-applied lib/supabase/*.sql files.
create table if not exists public.chat_messages (
  id            text primary key,
  project_id    text not null references public.projects(id) on delete cascade,
  role          text not null check (role in ('user','assistant')),
  content       text not null,
  files_changed jsonb,
  created_at    timestamptz not null default now()
);
create index if not exists chat_messages_project_idx
  on public.chat_messages (project_id, created_at);
alter table public.chat_messages enable row level security;
drop policy if exists "owner reads own chat" on public.chat_messages;
create policy "owner reads own chat" on public.chat_messages
  for select using (exists (
    select 1 from public.projects p
     where p.id = chat_messages.project_id and p.user_id = auth.uid()
  ));
alter table public.profiles add column if not exists dodo_customer_id text;
alter table public.profiles add column if not exists plan text not null default 'free';

-- ╔═══ 20260607_signup_grant ═══╗
-- Cut the new-signup grant from 500 (≈25 sites) to 25 (≈1 trial site) to close
-- the credit-farm vector. Runs AFTER base's handle_new_user so this wins.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, credits)
  values (new.id, new.email, 25)
  on conflict (id) do nothing;
  return new;
end; $$;

-- ╔═══ 20260607_signup_guard ═══╗
-- IP-keyed rate limit for /api/auth/signup (no user_id FK, unlike rate_limits).
create table if not exists public.ip_rate_limits (
  ip           text        not null,
  bucket       text        not null,
  window_start timestamptz not null,
  count        int         not null default 0,
  primary key (ip, bucket, window_start)
);
create index if not exists ip_rate_limits_window_start_idx on public.ip_rate_limits (window_start);
alter table public.ip_rate_limits enable row level security;

create or replace function public.consume_ip_rate_limit(
  p_ip text, p_bucket text, p_window_start timestamptz, p_limit int
) returns boolean language plpgsql security definer set search_path = public as $$
declare v_new_count int;
begin
  insert into public.ip_rate_limits (ip, bucket, window_start, count)
  values (p_ip, p_bucket, p_window_start, 1)
  on conflict (ip, bucket, window_start) do update
    set count = public.ip_rate_limits.count + 1
  returning count into v_new_count;
  return v_new_count <= p_limit;
end; $$;

revoke all on function public.consume_ip_rate_limit(text, text, timestamptz, int) from public;
grant execute on function public.consume_ip_rate_limit(text, text, timestamptz, int) to service_role;

-- ╔═══ 20260608_referrals ═══╗
alter table public.profiles add column if not exists referral_code text;
update public.profiles set referral_code = substr(replace(id::text, '-', ''), 1, 8) where referral_code is null;
create unique index if not exists profiles_referral_code_idx on public.profiles (referral_code);
create table if not exists public.referrals (
  referee_id  uuid primary key references auth.users(id) on delete cascade,
  referrer_id uuid not null references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now()
);
create index if not exists referrals_referrer_idx on public.referrals (referrer_id);
alter table public.referrals enable row level security;

-- ╔═══ 20260608_lifecycle ═══╗
alter table public.projects add column if not exists nudged_at timestamptz;

-- handle_new_user (final): 25-credit trial grant + a referral_code. Runs last so
-- it supersedes the base/ signup_grant definitions above.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, credits, referral_code)
  values (new.id, new.email, 25, substr(replace(new.id::text, '-', ''), 1, 8))
  on conflict (id) do nothing;
  return new;
end; $$;

-- ╔═══ 20260609_harden_function_grants + trigger_fn_grants ═══╗
-- SECURITY DEFINER functions are app-only (service role). Supabase's default
-- privileges grant EXECUTE to anon/authenticated on new functions, so without
-- this a signed-in user could call e.g. credit_add over PostgREST to grant
-- themselves credits. Revoke the API roles; keep service_role.
revoke execute on function public.credit_deduct(uuid,int,text,text) from anon, authenticated;
revoke execute on function public.credit_add(uuid,int,text,text) from anon, authenticated;
revoke execute on function public.credit_refund(uuid,int,text,text,text) from anon, authenticated;
revoke execute on function public.consume_ip_rate_limit(text,text,timestamptz,int) from anon, authenticated;
revoke execute on function public.consume_rate_limit(uuid,text,timestamptz,int) from anon, authenticated;
revoke execute on function public.claim_job(text,int) from anon, authenticated;
grant execute on function public.claim_job(text,int) to service_role;
alter function public.claim_job(text,int) set search_path = public;
-- Trigger / event-trigger functions are never RPC-called; revoke fully.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.trim_project_versions() from public, anon, authenticated;
