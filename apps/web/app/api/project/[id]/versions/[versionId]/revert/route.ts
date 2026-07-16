import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabase, createAdminSupabase } from '@/lib/supabase/server'
import { revertToVersion } from '@/lib/versions'
import { checkRateLimit } from '@/lib/rate-limit'

/**
 * POST /api/project/[id]/versions/[versionId]/revert
 *
 * Restore a previous snapshot as the project's current state. Atomic:
 *   1. Snapshot current state under "↶ Reverted to …" so revert is itself
 *      undoable.
 *   2. Overwrite projects.website_code in DB.
 *   3. Overwrite the matching files in Storage so the live preview /
 *      published site update immediately.
 *
 * Idempotent in the obvious way — reverting twice to the same versionId
 * just produces two snapshots with the same content.
 */
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; versionId: string }> },
) {
  const { id, versionId } = await params
  const supabase = await createServerSupabase()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })

  const rl = await checkRateLimit(user.id, 'edit')
  if (!rl.ok) return NextResponse.json({ error: rl.reason, code: 'RATE_LIMITED' }, { status: 429, headers: { 'Retry-After': String(rl.retryAfter) } })

  const admin = createAdminSupabase()
  const { data: project } = await admin
    .from('projects')
    .select('id, user_id')
    .eq('id', id)
    .single()
  if (!project || project.user_id !== user.id) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  const result = await revertToVersion(id, versionId)
  if (!result.ok) {
    return NextResponse.json({ error: result.reason }, { status: 400 })
  }

  return NextResponse.json({ ok: true, fileCount: result.files.length })
}
