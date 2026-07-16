import { NextResponse } from 'next/server'
import { createServerSupabase } from '@/lib/supabase/server'
import { maybeSendWelcome } from '@/lib/email'
import { checkRateLimit } from '@/lib/rate-limit'

/**
 * POST /api/account/welcome — send the welcome email once.
 *
 * Idempotent: maybeSendWelcome() returns false on second call because the
 * UPDATE … WHERE welcomed_at IS NULL flips the flag exactly once. So we can
 * call it on every /dashboard load without spamming.
 */
export const runtime = 'nodejs'

export async function POST() {
  const supabase = await createServerSupabase()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  const rl = await checkRateLimit(user.id, 'account')
  if (!rl.ok) return NextResponse.json({ error: rl.reason, code: 'RATE_LIMITED' }, { status: 429, headers: { 'Retry-After': String(rl.retryAfter) } })
  const sent = await maybeSendWelcome(user.id, user.email)
  return NextResponse.json({ sent })
}
