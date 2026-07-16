-- ═══════════════════════════════════════════════════════════════════════
-- LIFECYCLE EMAIL (Sprint 4 — 4.4): nudged_at marks a project that has had its
-- abandoned-generation nudge sent, so the lifecycle cron (/api/cron/lifecycle)
-- never re-nudges the same project.
-- ═══════════════════════════════════════════════════════════════════════

alter table public.projects add column if not exists nudged_at timestamptz;
