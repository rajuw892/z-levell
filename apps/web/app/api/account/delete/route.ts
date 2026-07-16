import { NextResponse } from 'next/server'
import { createServerSupabase, createAdminSupabase } from '@/lib/supabase/server'
import { getStorage } from '@zlevel/pipeline'
import { checkRateLimit } from '@/lib/rate-limit'

export const runtime = 'nodejs'

/**
 * Delete the signed-in user's account (GDPR Art. 17). Removes each project's
 * stored files (best-effort), then deletes the auth user — which cascades the
 * profile, projects, transactions, referrals, etc. (all FK on delete cascade).
 */
export async function POST() {
  try {
    const supabase = await createServerSupabase()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })

    const rl = await checkRateLimit(user.id, 'account')
    if (!rl.ok) return NextResponse.json({ error: rl.reason, code: 'RATE_LIMITED' }, { status: 429, headers: { 'Retry-After': String(rl.retryAfter) } })

    const admin = createAdminSupabase()
    const { data: projects } = await admin.from('projects').select('id').eq('user_id', user.id)
    for (const p of projects ?? []) {
      try { await getStorage().removeAll(p.id) } catch { /* best-effort */ }
    }

    const { error } = await admin.auth.admin.deleteUser(user.id)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 })
  }
}
