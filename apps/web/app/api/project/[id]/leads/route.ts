import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabase, createAdminSupabase } from '@/lib/supabase/server'

/**
 * Leads inbox (forms sprint).
 *
 * GET   → the project owner's captured leads, newest first (limit 200),
 *         plus the unread count for the studio tab badge.
 * PATCH → { markAllRead: true } clears the unread state (called when the
 *         owner opens the Leads tab).
 *
 * Reads/updates run through the admin client after an explicit ownership
 * check — same pattern as the other project routes.
 */
async function requireOwner(id: string) {
  const supabase = await createServerSupabase()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: NextResponse.json({ error: 'Authentication required' }, { status: 401 }) }

  const admin = createAdminSupabase()
  const { data: project } = await admin.from('projects').select('id, user_id').eq('id', id).single()
  if (!project || project.user_id !== user.id) {
    return { error: NextResponse.json({ error: 'Project not found' }, { status: 404 }) }
  }
  return { admin }
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const ctx = await requireOwner(id)
  if ('error' in ctx) return ctx.error

  const { data: leads, error } = await ctx.admin
    .from('leads')
    .select('id, name, email, message, page, read, created_at')
    .eq('project_id', id)
    .order('created_at', { ascending: false })
    .limit(200)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const unread = (leads ?? []).filter(l => !l.read).length
  return NextResponse.json({ leads: leads ?? [], unread })
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const ctx = await requireOwner(id)
  if ('error' in ctx) return ctx.error

  const body = await req.json().catch(() => ({}))
  if (body?.markAllRead === true) {
    const { error } = await ctx.admin.from('leads').update({ read: true }).eq('project_id', id).eq('read', false)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true })
  }
  return NextResponse.json({ error: 'Unsupported operation' }, { status: 400 })
}
