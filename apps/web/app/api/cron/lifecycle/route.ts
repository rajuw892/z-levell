import { NextRequest, NextResponse } from 'next/server'
import { createAdminSupabase } from '@/lib/supabase/server'
import { sendAbandonedNudge } from '@/lib/email'

export const runtime = 'nodejs'

/**
 * Lifecycle email cron (Sprint 4 — 4.4).
 *
 * Sends the abandoned-generation nudge to users who started a build, reached an
 * approval gate (spec-ready / images-ready), never published, and have sat there
 * for 24h+. Idempotent via projects.nudged_at (claimed before sending).
 *
 * Secure with CRON_SECRET, then call from any scheduler — Render Cron, Supabase
 * pg_cron, or an external uptime cron, e.g.:
 *   curl -H "Authorization: Bearer $CRON_SECRET" https://<app>/api/cron/lifecycle
 *
 * (Win-back + "your site got N views" are the next lifecycle additions; this
 * endpoint is the place they'll hang.)
 */
function authorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const auth = req.headers.get('authorization') || ''
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7) : ''
  return bearer === secret || req.nextUrl.searchParams.get('secret') === secret
}

export async function GET(req: NextRequest) {
  if (!authorized(req)) {
    // 503 when unconfigured (so a misfire is obvious), 401 when the secret is wrong.
    const configured = !!process.env.CRON_SECRET
    return NextResponse.json(
      { error: configured ? 'Unauthorized' : 'CRON_SECRET not configured' },
      { status: configured ? 401 : 503 },
    )
  }

  const admin = createAdminSupabase()
  const cutoff = new Date(Date.now() - 24 * 60 * 60_000).toISOString()

  const { data: stuck } = await admin
    .from('projects')
    .select('id, user_id, spec')
    .in('status', ['spec-ready', 'images-ready'])
    .eq('is_public', false)
    .is('nudged_at', null)
    .lt('created_at', cutoff)
    .limit(50)

  let nudged = 0
  for (const p of stuck ?? []) {
    if (!p.user_id) continue
    // Claim the nudge first (idempotent) so concurrent cron runs can't double-send.
    const { data: claimed } = await admin
      .from('projects')
      .update({ nudged_at: new Date().toISOString() })
      .eq('id', p.id)
      .is('nudged_at', null)
      .select('id')
    if (!claimed?.length) continue

    const { data: prof } = await admin.from('profiles').select('email').eq('id', p.user_id).maybeSingle()
    const email = (prof as { email?: string } | null)?.email
    if (email) {
      const brandName = (p.spec as { brandName?: string } | null)?.brandName ?? null
      await sendAbandonedNudge(email, { projectId: p.id, brandName })
      nudged++
    }
  }

  return NextResponse.json({ ok: true, nudged })
}
