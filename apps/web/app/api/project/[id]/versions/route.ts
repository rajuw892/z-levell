import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabase, createAdminSupabase } from '@/lib/supabase/server'
import { listVersions } from '@/lib/versions'

/**
 * GET /api/project/[id]/versions
 *
 * Returns the last 10 pre-edit snapshots for this project, most recent first.
 * Each entry is suitable for rendering in a history dropdown:
 *   { id, message, created_at, fileCount }
 *
 * Files themselves are omitted from the list response (they can be tens of
 * kilobytes each — the editor only needs them on revert, fetched implicitly
 * by the revert endpoint).
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const supabase = await createServerSupabase()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })

  const admin = createAdminSupabase()
  const { data: project } = await admin
    .from('projects')
    .select('id, user_id')
    .eq('id', id)
    .single()
  if (!project || project.user_id !== user.id) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  const versions = await listVersions(id)
  return NextResponse.json({
    versions: versions.map(v => ({
      id: v.id,
      message: v.message,
      created_at: v.created_at,
      fileCount: v.files?.length ?? 0,
    })),
  })
}
