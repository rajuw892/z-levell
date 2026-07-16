import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabase, createAdminSupabase } from '@/lib/supabase/server'
import { getStorage } from '@zlevel/pipeline'
import { getEntitlements } from '@/lib/entitlements'
import { checkRateLimit } from '@/lib/rate-limit'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    // Require an authenticated owner. This is the project polling endpoint, so
    // it must not leak other users' projects (input images, spec, code, chat).
    const supabase = await createServerSupabase()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
    }

    const admin = createAdminSupabase()
    const { data: project } = await admin.from('projects').select('*').eq('id', id).single()

    // Return 404 (not 403) for both missing and not-owned so we don't reveal
    // which project ids exist.
    if (!project || project.user_id !== user.id) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 })
    }

    // Also load chat messages
    const { data: messages } = await admin
      .from('chat_messages')
      .select('*')
      .eq('project_id', id)
      .order('created_at', { ascending: true })

    // Include the owner's entitlements so the studio can gate paid features in
    // the UI (show "Upgrade" instead of erroring after a click).
    const { data: prof } = await admin.from('profiles').select('plan').eq('id', user.id).maybeSingle()

    return NextResponse.json({
      ...project,
      chatHistory: messages || [],
      entitlements: getEntitlements((prof as { plan?: string } | null)?.plan),
    })
  } catch {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }
}

/**
 * Delete a project: its stored files + the DB row. Owner-only (service role —
 * the client can't delete directly; RLS has no client DELETE policy). The row
 * delete cascades to chat_messages / project_versions / jobs / site_views.
 */
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    const supabase = await createServerSupabase()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })

    const rl = await checkRateLimit(user.id, 'publish')
    if (!rl.ok) return NextResponse.json({ error: rl.reason, code: 'RATE_LIMITED' }, { status: 429, headers: { 'Retry-After': String(rl.retryAfter) } })

    const admin = createAdminSupabase()
    const { data: project } = await admin.from('projects').select('user_id').eq('id', id).single()
    if (!project || project.user_id !== user.id) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 })
    }

    try { await getStorage().removeAll(id) } catch (e) { console.warn(`[project:${id}] storage cleanup failed:`, e) }
    await admin.from('projects').delete().eq('id', id)
    return NextResponse.json({ ok: true })
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 })
  }
}
