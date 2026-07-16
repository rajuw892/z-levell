-- Per-site view counts (Phase 6).
--
-- Every page load on a published Z-Level site fires a 1-pixel POST to
-- /api/sites/{slug}/view. We store the bare minimum: timestamp, optional
-- referrer + country (from CDN headers when available), and a short user-agent
-- fragment. No cookies, no IP — keeps GDPR concerns minimal.
--
-- Used by:
--   apps/web/app/api/sites/[slug]/view/route.ts (writer)
--   apps/web/app/api/project/[id]/analytics/route.ts (reader, owner-only)

CREATE TABLE IF NOT EXISTS public.site_views (
  id          bigserial PRIMARY KEY,
  project_id  text NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  ts          timestamptz NOT NULL DEFAULT now(),
  referrer    text,
  country     text,
  ua_short    text
);

CREATE INDEX IF NOT EXISTS site_views_project_ts_idx
  ON public.site_views (project_id, ts DESC);

ALTER TABLE public.site_views ENABLE ROW LEVEL SECURITY;
-- No policies: writes go through the service role from /api/sites/[slug]/view
-- (no user auth on that endpoint — it's a public site visitor); reads are
-- aggregated server-side in /api/project/[id]/analytics with an owner check.
