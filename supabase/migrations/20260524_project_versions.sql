-- Version history for the editor (Phase 4A).
--
-- Every chat edit snapshots the *pre-edit* websiteCode here so the user can
-- revert. We keep the last 10 versions per project (a trigger trims older
-- rows after each insert) — enough to undo any session of mistakes without
-- letting the table balloon.
--
-- Used by:
--   apps/web/lib/versions.ts
--   apps/web/app/api/project/[id]/edit/route.ts        (snapshot on edit)
--   apps/web/app/api/project/[id]/versions/route.ts    (list)
--   apps/web/app/api/project/[id]/versions/[versionId]/revert/route.ts

CREATE TABLE IF NOT EXISTS public.project_versions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id  text NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  files       jsonb NOT NULL,
  message     text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS project_versions_project_idx
  ON public.project_versions (project_id, created_at DESC);

ALTER TABLE public.project_versions ENABLE ROW LEVEL SECURITY;

-- Owner-only read. Writes go through the service role (api routes).
DROP POLICY IF EXISTS "owners can read their versions" ON public.project_versions;
CREATE POLICY "owners can read their versions"
  ON public.project_versions
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_versions.project_id
        AND p.user_id = auth.uid()
    )
  );

-- Keep at most 10 versions per project. Trigger runs after each insert and
-- prunes the tail. Cheaper than a periodic job for our edit volume.
CREATE OR REPLACE FUNCTION public.trim_project_versions()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.project_versions
  WHERE project_id = NEW.project_id
    AND id NOT IN (
      SELECT id FROM public.project_versions
      WHERE project_id = NEW.project_id
      ORDER BY created_at DESC
      LIMIT 10
    );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS project_versions_trim_after_insert ON public.project_versions;
CREATE TRIGGER project_versions_trim_after_insert
  AFTER INSERT ON public.project_versions
  FOR EACH ROW EXECUTE FUNCTION public.trim_project_versions();
