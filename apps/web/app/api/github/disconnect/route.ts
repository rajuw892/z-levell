import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabase } from '@/lib/supabase/server'
import { deleteConnection } from '@/lib/github'
import { checkRateLimit } from '@/lib/rate-limit'

/**
 * POST /api/github/disconnect — drop the user's stored token.
 *
 * We don't revoke the OAuth grant on GitHub's side (would require an extra
 * admin call) — the token simply stops working once it's gone from our
 * table. Users who want to fully revoke can do so at
 * https://github.com/settings/applications.
 */
export async function POST(_req: NextRequest) {
  const supabase = await createServerSupabase()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  const rl = await checkRateLimit(user.id, 'account')
  if (!rl.ok) return NextResponse.json({ error: rl.reason, code: 'RATE_LIMITED' }, { status: 429, headers: { 'Retry-After': String(rl.retryAfter) } })
  await deleteConnection(user.id)
  return NextResponse.json({ ok: true })
}
