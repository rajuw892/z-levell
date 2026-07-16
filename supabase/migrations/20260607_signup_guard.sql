-- ═══════════════════════════════════════════════════════════════════════
-- SIGNUP GUARD (Sprint 0 — 0.1, IP rate limit for unauthenticated endpoints)
--
-- consume_rate_limit is keyed by user_id (FK to auth.users), so it can't guard
-- /api/auth/signup — there's no user yet. This is the same fixed-window counter
-- keyed by a free-text identifier (the client IP) with no FK, so the signup
-- route can throttle floods before any account (and its credit grant) exists.
-- Service-role only.
-- ═══════════════════════════════════════════════════════════════════════

create table if not exists public.ip_rate_limits (
  ip           text        not null,
  bucket       text        not null,
  window_start timestamptz not null,
  count        int         not null default 0,
  primary key (ip, bucket, window_start)
);

create index if not exists ip_rate_limits_window_start_idx
  on public.ip_rate_limits (window_start);

alter table public.ip_rate_limits enable row level security;
-- No policies: service role only.

create or replace function public.consume_ip_rate_limit(
  p_ip           text,
  p_bucket       text,
  p_window_start timestamptz,
  p_limit        int
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_new_count int;
begin
  insert into public.ip_rate_limits (ip, bucket, window_start, count)
  values (p_ip, p_bucket, p_window_start, 1)
  on conflict (ip, bucket, window_start) do update
    set count = public.ip_rate_limits.count + 1
  returning count into v_new_count;

  return v_new_count <= p_limit;
end;
$$;

revoke all on function public.consume_ip_rate_limit(text, text, timestamptz, int) from public;
grant execute on function public.consume_ip_rate_limit(text, text, timestamptz, int) to service_role;
