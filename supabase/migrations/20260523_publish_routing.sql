-- Subdomain + custom domain publishing (Phase 3).
--
-- Every project that publishes gets a unique slug, served at
-- https://{slug}.zlevel.app via host-based middleware rewriting. Paid users
-- can additionally point a custom domain at us (DNS-validated via TXT).
--
-- Used by:
--   apps/web/middleware.ts
--   apps/web/app/_sites/[slug]/[[...path]]/route.ts
--   apps/web/app/api/project/[id]/slug/route.ts
--   apps/web/app/api/project/[id]/domain/route.ts (Commit B)

ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS slug                     text,
  ADD COLUMN IF NOT EXISTS custom_domain            text,
  ADD COLUMN IF NOT EXISTS custom_domain_verified   boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS custom_domain_dns_token  text;

-- Slugs are case-insensitive unique. Use a functional unique index so two
-- projects can't claim "Acme" and "acme".
CREATE UNIQUE INDEX IF NOT EXISTS projects_slug_lower_unique
  ON public.projects (lower(slug))
  WHERE slug IS NOT NULL;

-- Custom domains are case-insensitive unique.
CREATE UNIQUE INDEX IF NOT EXISTS projects_custom_domain_lower_unique
  ON public.projects (lower(custom_domain))
  WHERE custom_domain IS NOT NULL;

-- Speed up middleware host → project lookup. Verified domains only — an
-- unverified domain shouldn't resolve.
CREATE INDEX IF NOT EXISTS projects_custom_domain_verified_idx
  ON public.projects (lower(custom_domain))
  WHERE custom_domain IS NOT NULL AND custom_domain_verified = true;

-- Constraint: slug must be kebab-case (3–48 chars, lowercase, no leading/
-- trailing hyphen, no double-hyphen).
ALTER TABLE public.projects
  DROP CONSTRAINT IF EXISTS projects_slug_format_check;

ALTER TABLE public.projects
  ADD CONSTRAINT projects_slug_format_check
    CHECK (slug IS NULL OR slug ~ '^[a-z0-9]([a-z0-9-]{1,46}[a-z0-9])?$');
