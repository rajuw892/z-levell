-- ═══════════════════════════════════════════════════════════════════════
-- PLAN-PREVIEW JOB TYPE (Sprint 2 — 2.3, see-it-before-you-pay)
--
-- Generation now has a free "spec" step that runs BEFORE any paid work: the
-- spec (the plan) is generated, the user reviews it, and only approval triggers
-- the paid keyframe job. Widen the jobs.type CHECK to allow the new 'spec' type.
-- ═══════════════════════════════════════════════════════════════════════

alter table public.jobs drop constraint if exists jobs_type_check;
alter table public.jobs add constraint jobs_type_check
  check (type in ('spec','generate','video-build','regenerate-image'));
