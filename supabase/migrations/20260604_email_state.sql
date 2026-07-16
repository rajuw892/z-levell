-- Per-user email state tracking (Phase 6).
--
-- We send a welcome email once per user and throttle low-credit alerts to at
-- most one per 24h. Keep those flags on the profiles row so the API routes
-- and the worker can check/update with one UPDATE … WHERE … each.
--
-- Used by: apps/web/lib/email.ts

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS welcomed_at           timestamptz,
  ADD COLUMN IF NOT EXISTS low_credit_emailed_at timestamptz;
