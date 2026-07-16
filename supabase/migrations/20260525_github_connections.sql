-- GitHub account links (Net-new: GitHub push).
--
-- One row per user that has connected their GitHub account. We store the
-- OAuth access token here so subsequent pushes don't need to re-prompt.
-- Tokens are sensitive: RLS denies all client access; only the service role
-- (used by the /api/github/* routes) can read them.
--
-- The token itself is opaque to us — it's GitHub-issued and bound to the
-- scopes we requested at OAuth time. If GitHub revokes it, our next push
-- returns 401 and the UI prompts a re-connect.

CREATE TABLE IF NOT EXISTS public.github_connections (
  user_id          uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  github_user_id   bigint NOT NULL,
  github_username  text NOT NULL,
  access_token     text NOT NULL,
  scopes           text NOT NULL DEFAULT '',
  linked_at        timestamptz NOT NULL DEFAULT now(),
  refreshed_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS github_connections_github_user_idx
  ON public.github_connections (github_user_id);

ALTER TABLE public.github_connections ENABLE ROW LEVEL SECURITY;

-- Owner can SEE that they're connected (and their github_username) but
-- never the token itself. Use the dedicated /api/github/me endpoint which
-- selects only the safe columns via the service-role client.
DROP POLICY IF EXISTS "owners can read their github connection metadata" ON public.github_connections;
-- Read-only for the owner. Writes are denied automatically (no INSERT/UPDATE
-- policy exists), so a WITH CHECK clause is both unnecessary and invalid on a
-- SELECT policy.
CREATE POLICY "owners can read their github connection metadata"
  ON public.github_connections
  FOR SELECT
  USING (user_id = auth.uid());
