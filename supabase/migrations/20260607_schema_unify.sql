-- ═══════════════════════════════════════════════════════════════════════
-- SCHEMA UNIFY (Sprint 0 — single source of truth)
--
-- The code referenced two things that were only ever defined in the NON-applied
-- apps/web/lib/supabase/{schema,migration-launch}.sql (now deleted):
--   • chat_messages — queried by api/project/[id]/route.ts; on a fresh DB that
--     query errored and chat history silently came back empty.
--   • profiles.dodo_customer_id — written by the Dodo billing webhook.
-- This migration adds them to the canonical supabase/migrations/ set, plus a
-- `plan` column the Sprint 5 tiers / model-router entitlements will read.
-- All writes go through the service role (RLS denies client writes), matching
-- every other table in this schema.
-- ═══════════════════════════════════════════════════════════════════════

-- ── chat_messages ───────────────────────────────────────────────────────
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
-- Owner can read their project's chat; writes are service-role only.
drop policy if exists "owner reads own chat" on public.chat_messages;
create policy "owner reads own chat" on public.chat_messages
  for select using (exists (
    select 1 from public.projects p
     where p.id = chat_messages.project_id
       and p.user_id = auth.uid()
  ));

-- ── profiles: billing + tier columns ────────────────────────────────────
-- dodo_customer_id is set by api/webhooks/dodo (it UPDATEs this column today;
-- without it that write silently errors on the deployed schema). `plan` is the
-- tier column Sprint 5 entitlements + the model router read; left as free-text
-- (default 'free') so the tier set can change without a constraint migration.
alter table public.profiles add column if not exists dodo_customer_id text;
alter table public.profiles add column if not exists plan text not null default 'free';
