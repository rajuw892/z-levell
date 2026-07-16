-- ═══════════════════════════════════════════════════════════════════════
-- REFERRALS (Sprint 4 — 4.3): give-a-credit / get-a-credit.
--
-- Each user gets a short, shareable referral_code (first 8 hex of their uuid —
-- not the full id). A new signup that arrives with ?ref=<code> credits both the
-- referrer and the new user once (the referrals PK on referee_id makes the
-- grant idempotent). Service-role only.
-- ═══════════════════════════════════════════════════════════════════════

alter table public.profiles add column if not exists referral_code text;
update public.profiles set referral_code = substr(replace(id::text, '-', ''), 1, 8)
  where referral_code is null;
create unique index if not exists profiles_referral_code_idx on public.profiles (referral_code);

create table if not exists public.referrals (
  referee_id  uuid primary key references auth.users(id) on delete cascade,
  referrer_id uuid not null references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now()
);
create index if not exists referrals_referrer_idx on public.referrals (referrer_id);
alter table public.referrals enable row level security;
-- No policies: only the service role reads/writes referral grants.

-- Re-define the signup trigger to also mint a referral_code (keeps the 25-credit
-- trial grant from 20260607_signup_grant).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, credits, referral_code)
  values (new.id, new.email, 25, substr(replace(new.id::text, '-', ''), 1, 8))
  on conflict (id) do nothing;
  return new;
end;
$$;
