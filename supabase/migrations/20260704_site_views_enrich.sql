-- Analytics sprint: per-page views + privacy-preserving daily uniques.
--
-- page          which path was viewed (multi-page sites shipped July 2026)
-- visitor_hash  sha256(ip | user-agent | utc-day), truncated — counts unique
--               visitors per day without storing anything reversible; the
--               hash input rotates at midnight UTC so it can't track anyone
--               across days.

alter table public.site_views add column if not exists page text;
alter table public.site_views add column if not exists visitor_hash text;
