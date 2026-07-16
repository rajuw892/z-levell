-- Idempotency log for incoming webhooks (Phase 0).
--
-- Every webhook delivery is recorded here by its provider event id BEFORE the
-- side effect runs. A duplicate delivery (same id) hits the primary-key
-- conflict and is skipped, so credits, profile flags, etc. are granted at most
-- once per event.
--
-- Used by: apps/web/app/api/webhooks/dodo/route.ts

CREATE TABLE IF NOT EXISTS public.webhook_events (
  id              text PRIMARY KEY,
  source          text NOT NULL DEFAULT 'dodo',
  event_type      text NOT NULL,
  payload         jsonb,
  user_id         uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  credits_granted int,
  processed_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS webhook_events_processed_at_idx
  ON public.webhook_events (processed_at DESC);

CREATE INDEX IF NOT EXISTS webhook_events_user_id_idx
  ON public.webhook_events (user_id)
  WHERE user_id IS NOT NULL;

ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY;

-- No policies: only the service role can read or write this table. End users
-- must never see other users' webhook payloads.
