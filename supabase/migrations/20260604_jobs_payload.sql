-- Phase 5: per-job payload so regenerate jobs can carry user adjustments
-- (tweakNote / duration / motion). Without this column the worker has no way
-- to pass options through to the pipeline call.
--
-- Used by:
--   apps/web/lib/jobs.ts        (dispatchJob + executeProjectJob read/write)
--   apps/web/app/api/project/[id]/action/route.ts (sends tweak/duration/motion)

ALTER TABLE public.jobs
  ADD COLUMN IF NOT EXISTS payload jsonb;
