import { createServerSupabase, createAdminSupabase } from '@/lib/supabase/server'

/**
 * Authorization for reading a project's stored files (frames, video, site,
 * the user-uploaded product image). Only the owner may read a private project;
 * a published (`is_public`) project is world-readable.
 *
 * Used by the asset + preview routes, which otherwise served any project's
 * private files — and 302'd a signed URL — to anyone holding the id (a Broken
 * Access Control / IDOR issue). Callers return 404 (not 403) on `false` so a
 * project id's existence isn't confirmed to a stranger.
 */
export async function canReadProject(id: string): Promise<boolean> {
  const admin = createAdminSupabase()
  const { data: proj } = await admin
    .from('projects')
    .select('user_id, is_public')
    .eq('id', id)
    .single()
  if (!proj) return false
  if (proj.is_public) return true
  const supabase = await createServerSupabase()
  const { data: { user } } = await supabase.auth.getUser()
  return !!user && proj.user_id === user.id
}
