-- ═══════════════════════════════════════════════════════════════════════
-- ATOMIC CREDIT OPERATIONS (Sprint 0 — money correctness)
--
-- lib/credits.ts previously did a read-modify-write (SELECT credits → UPDATE),
-- so two concurrent requests (a double-clicked "Approve", two tabs) could both
-- read balance N and both write N−cost — charging once but running two ~$0.95
-- Veo jobs, or drifting the balance. Refunds could also double-credit because
-- two code paths (the job catch + failExhaustedJob) both refund.
--
-- These SECURITY DEFINER functions move the math into single atomic statements:
--   credit_deduct  — conditional decrement; returns the new balance, or NULL if
--                    the balance is insufficient (the caller maps NULL → 402).
--   credit_add     — atomic increment (purchases); returns the new balance.
--   credit_refund  — idempotent atomic increment keyed on the ledger row id, so
--                    a repeated refund for the same charge credits nothing.
-- All write the append-only credit_transactions ledger in the same statement.
-- Service-role only, matching consume_rate_limit / claim_job.
-- ═══════════════════════════════════════════════════════════════════════

-- ── deduct (atomic, conditional) ────────────────────────────────────────
create or replace function public.credit_deduct(
  p_user_id    uuid,
  p_cost       int,
  p_action     text,
  p_project_id text default null
) returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_remaining int;
begin
  if p_cost <= 0 then
    select credits into v_remaining from public.profiles where id = p_user_id;
    return v_remaining;
  end if;

  -- The WHERE guard makes the decrement conditional and atomic: concurrent
  -- callers can't both pass the balance check, because only one UPDATE wins.
  update public.profiles
     set credits = credits - p_cost
   where id = p_user_id
     and credits >= p_cost
  returning credits into v_remaining;

  if not found then
    return null;  -- insufficient balance (or no profile) — caller returns 402
  end if;

  insert into public.credit_transactions (id, user_id, amount, action, project_id)
  values (gen_random_uuid()::text, p_user_id, -p_cost, p_action, p_project_id);

  return v_remaining;
end;
$$;

-- ── add (atomic; purchases / grants) ────────────────────────────────────
create or replace function public.credit_add(
  p_user_id    uuid,
  p_amount     int,
  p_action     text,
  p_project_id text default null
) returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_balance int;
begin
  update public.profiles
     set credits = credits + p_amount
   where id = p_user_id
  returning credits into v_balance;

  if not found then
    return null;
  end if;

  insert into public.credit_transactions (id, user_id, amount, action, project_id)
  values (gen_random_uuid()::text, p_user_id, p_amount, p_action, p_project_id);

  return v_balance;
end;
$$;

-- ── refund (atomic + idempotent on p_key) ───────────────────────────────
-- The ledger row id IS the idempotency key. A repeat refund for the same
-- charge (job retry, or both the job-catch and failExhaustedJob paths firing
-- with the same `refund:job:<id>` key) hits the PK conflict and credits nothing.
create or replace function public.credit_refund(
  p_user_id    uuid,
  p_amount     int,
  p_action     text,
  p_project_id text,
  p_key        text
) returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_balance int;
  v_rows    int;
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
    update public.profiles
       set credits = credits + p_amount
     where id = p_user_id
    returning credits into v_balance;
  else
    select credits into v_balance from public.profiles where id = p_user_id;
  end if;

  return v_balance;
end;
$$;

-- Service-role only (the app calls these via the admin client).
revoke all on function public.credit_deduct(uuid, int, text, text) from public;
revoke all on function public.credit_add(uuid, int, text, text)    from public;
revoke all on function public.credit_refund(uuid, int, text, text, text) from public;
grant execute on function public.credit_deduct(uuid, int, text, text) to service_role;
grant execute on function public.credit_add(uuid, int, text, text)    to service_role;
grant execute on function public.credit_refund(uuid, int, text, text, text) to service_role;
