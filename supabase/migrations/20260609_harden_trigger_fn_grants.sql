-- ═══════════════════════════════════════════════════════════════════════
-- HARDEN TRIGGER-FUNCTION GRANTS (security advisor follow-up).
--
-- handle_new_user / trim_project_versions / rls_auto_enable are trigger /
-- event-trigger functions — they're never meant to be called over PostgREST.
-- Revoke EXECUTE from PUBLIC (anon/authenticated inherit via PUBLIC) so they're
-- not exposed as RPC. Triggers still fire regardless of EXECUTE grants, so this
-- is safe.
-- ═══════════════════════════════════════════════════════════════════════

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.trim_project_versions() from public, anon, authenticated;

-- rls_auto_enable exists on the original project (origin predates these
-- migrations) but not on a fresh DB — guard so a fresh apply doesn't error.
do $$ begin
  execute 'revoke execute on function public.rls_auto_enable() from public, anon, authenticated';
exception when undefined_function then null;
end $$;
