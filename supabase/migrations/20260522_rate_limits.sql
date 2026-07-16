-- Postgres-based per-user rate limits (Phase 0).
--
-- Fixed-window counter: (user_id, bucket, window_start) → request count.
-- The bucket string encodes both action and window granularity, e.g.
-- 'generate:minute' or 'edit:day'. Caller is responsible for truncating
-- now() to the window boundary and passing it as window_start.
--
-- Used by: apps/web/lib/rate-limit.ts

CREATE TABLE IF NOT EXISTS public.rate_limits (
  user_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  bucket       text NOT NULL,
  window_start timestamptz NOT NULL,
  count        int  NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, bucket, window_start)
);

CREATE INDEX IF NOT EXISTS rate_limits_window_start_idx
  ON public.rate_limits (window_start);

ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;
-- No policies: service role only.

-- Atomic increment-and-check. Returns true if the request is allowed (the
-- caller's quota for this window is not yet exceeded), false otherwise.
-- The counter is incremented regardless so that bursts above the limit are
-- still recorded — useful for abuse detection later.
CREATE OR REPLACE FUNCTION public.consume_rate_limit(
  p_user_id      uuid,
  p_bucket       text,
  p_window_start timestamptz,
  p_limit        int
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new_count int;
BEGIN
  INSERT INTO public.rate_limits (user_id, bucket, window_start, count)
  VALUES (p_user_id, p_bucket, p_window_start, 1)
  ON CONFLICT (user_id, bucket, window_start) DO UPDATE
    SET count = public.rate_limits.count + 1
  RETURNING count INTO v_new_count;

  RETURN v_new_count <= p_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_rate_limit(uuid, text, timestamptz, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.consume_rate_limit(uuid, text, timestamptz, int) TO service_role;
