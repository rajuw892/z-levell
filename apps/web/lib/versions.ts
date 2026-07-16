import { createAdminSupabase } from './supabase/server'
import { getStorage } from '@zlevel/pipeline'
import * as path from 'path'

/**
 * Version history for the editor (Phase 4A).
 *
 * The website is just `websiteCode.files` on the projects row — an array
 * of { path, content, type }. Every chat edit overwrites this in place,
 * which is fast but unforgiving. This module snapshots the prior state
 * before each edit and exposes a clean revert.
 */

export type FileBlob = { path: string; content: string; type: string }
export type VersionRow = {
  id: string
  project_id: string
  files: FileBlob[]
  message: string | null
  created_at: string
}

/**
 * Save the project's CURRENT files into project_versions, so the next edit
 * can be reverted to this state. Label is the chat message that's *about to
 * cause* the change ("change the headline to ...") so the user's history
 * dropdown reads like a log of what they asked for.
 *
 * No-op when there are no files yet (initial generation, nothing to undo to).
 * Failures are logged and swallowed — losing version history is bad, blocking
 * an edit because of it is worse.
 */
export async function snapshotCurrentVersion(
  projectId: string,
  label: string | null,
): Promise<void> {
  try {
    const admin = createAdminSupabase()
    const { data: project } = await admin
      .from('projects')
      .select('website_code')
      .eq('id', projectId)
      .single()

    const files = (project?.website_code as { files?: FileBlob[] } | null)?.files
    if (!files?.length) return

    await admin.from('project_versions').insert({
      project_id: projectId,
      files,
      message: label,
    })
  } catch (err) {
    console.warn(`[versions] snapshot failed for ${projectId}:`, err)
  }
}

/** Most recent first. */
export async function listVersions(projectId: string): Promise<VersionRow[]> {
  const admin = createAdminSupabase()
  const { data } = await admin
    .from('project_versions')
    .select('id, project_id, files, message, created_at')
    .eq('project_id', projectId)
    .order('created_at', { ascending: false })
  return (data ?? []) as VersionRow[]
}

/**
 * Replace the project's current files with a stored version's files, both in
 * DB (so future reads see it) and in Storage (so the live preview reflects it).
 *
 * Before reverting, snapshots the CURRENT state with a `↶ Reverted to <label>`
 * marker — revert is itself an action you can undo.
 */
export async function revertToVersion(
  projectId: string,
  versionId: string,
): Promise<{ ok: true; files: FileBlob[] } | { ok: false; reason: string }> {
  const admin = createAdminSupabase()

  const { data: version } = await admin
    .from('project_versions')
    .select('id, project_id, files, message')
    .eq('id', versionId)
    .eq('project_id', projectId)
    .single()

  if (!version) return { ok: false, reason: 'Version not found' }

  await snapshotCurrentVersion(
    projectId,
    `↶ Reverted to: ${(version as VersionRow).message ?? 'earlier version'}`,
  )

  const files = (version as VersionRow).files

  // Write to DB.
  const { error } = await admin
    .from('projects')
    .update({ website_code: { files } })
    .eq('id', projectId)
  if (error) return { ok: false, reason: error.message }

  // Write to Storage so the iframe/published site updates without waiting
  // for the next pipeline run.
  const storage = getStorage()
  await Promise.all(
    files.map(f =>
      storage
        .write(projectId, path.posix.join('site', f.path), f.content)
        .catch(err => console.warn(`[versions] revert: failed to write ${f.path}:`, err)),
    ),
  )

  return { ok: true, files }
}
