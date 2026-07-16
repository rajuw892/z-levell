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
