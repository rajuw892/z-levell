-- ═══════════════════════════════════════════════════════════════════════
-- HARDEN FUNCTION GRANTS (Sprint 5 follow-up — surfaced by the Supabase
-- security advisor after applying the credit RPCs).
--
-- These SECURITY DEFINER functions are invoked ONLY by the app via the service
-- role (createAdminSupabase). Supabase's default privileges grant EXECUTE to
-- anon/authenticated on new functions, so the creation migrations' "revoke from
-- public" did NOT cover them — meaning a signed-in user could call e.g.
-- credit_add over PostgREST (/rest/v1/rpc/credit_add) to grant themselves
-- credits. Revoke the API roles; keep service_role.
-- ═══════════════════════════════════════════════════════════════════════

revoke execute on function public.credit_deduct(uuid,int,text,text) from anon, authenticated;
revoke execute on function public.credit_add(uuid,int,text,text) from anon, authenticated;
revoke execute on function public.credit_refund(uuid,int,text,text,text) from anon, authenticated;
revoke execute on function public.consume_ip_rate_limit(text,text,timestamptz,int) from anon, authenticated;
revoke execute on function public.consume_rate_limit(uuid,text,timestamptz,int) from anon, authenticated;
revoke execute on function public.claim_job(text,int) from anon, authenticated;

-- Keep the worker/app working + pin claim_job's search_path (advisor warning).
grant execute on function public.claim_job(text,int) to service_role;
alter function public.claim_job(text,int) set search_path = public;
