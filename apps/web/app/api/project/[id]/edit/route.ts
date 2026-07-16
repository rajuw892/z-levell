import { NextRequest, NextResponse } from 'next/server'
import { editWebsite } from '@zlevel/pipeline'
import { createServerSupabase, createAdminSupabase } from '@/lib/supabase/server'
import { deductCredits, hasEnoughCredits, refundCredits } from '@/lib/credits'
import { checkRateLimit } from '@/lib/rate-limit'
import { snapshotCurrentVersion } from '@/lib/versions'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const { message } = await req.json()

    if (!message || typeof message !== 'string') {
      return NextResponse.json({ error: 'Message required' }, { status: 400 })
    }

    // Check user auth and credits
    const supabase = await createServerSupabase()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
    }

    // Ownership: never let a logged-in user edit (or pay to edit) someone
    // else's project.
    const admin = createAdminSupabase()
    const { data: owned } = await admin
      .from('projects')
      .select('user_id')
      .eq('id', id)
      .single()
    if (!owned || owned.user_id !== user.id) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 })
    }

    const rl = await checkRateLimit(user.id, 'edit')
    if (!rl.ok) {
      return NextResponse.json(
        { error: rl.reason, code: 'RATE_LIMITED' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfter) } },
      )
    }

    const enough = await hasEnoughCredits(user.id, 'chat-edit')
    if (!enough) {
      return NextResponse.json({ error: 'Insufficient credits', code: 'INSUFFICIENT_CREDITS' }, { status: 402 })
    }
    const { ok } = await deductCredits(user.id, 'chat-edit', id)
    if (!ok) {
      return NextResponse.json({ error: 'Insufficient credits', code: 'INSUFFICIENT_CREDITS' }, { status: 402 })
    }

    // editWebsite runs in-request (not via the durable job queue), so its
    // refund-on-failure isn't covered by lib/jobs — refund here if it throws,
    // so a user never pays for an edit that didn't apply.
    try {
      // Snapshot pre-edit state so the user can revert this change.
      await snapshotCurrentVersion(id, message.slice(0, 200))

      const { project, reply } = await editWebsite(id, message)

      // Keep the DB row in sync with the edited files. The Studio's Code view and
      // per-section editor read website_code from the row, so without this they'd
      // show the original build while the on-disk preview shows the chat edits.
      await admin.from('projects')
        .update({ website_code: project.websiteCode as unknown as Record<string, unknown>, status: 'complete' })
        .eq('id', id)

      return NextResponse.json({
        ok: true,
        reply,
        status: project.status,
        chatHistory: project.chatHistory,
        filesChanged: project.chatHistory[project.chatHistory.length - 1]?.filesChanged || [],
      })
    } catch (err) {
      await refundCredits(user.id, 'chat-edit', id).catch(() => {})
      throw err
    }
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 })
  }
}
