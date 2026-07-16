import { NextResponse } from 'next/server'
import { createServerSupabase, createAdminSupabase } from '@/lib/supabase/server'
import { checkRateLimit } from '@/lib/rate-limit'

export const runtime = 'nodejs'

/**
 * GDPR data export (Art. 20): the signed-in user's profile, projects, and
 * credit ledger as a downloadable JSON.
 */
export async function GET() {
  try {
    const supabase = await createServerSupabase()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })

    const rl = await checkRateLimit(user.id, 'account')
    if (!rl.ok) return NextResponse.json({ error: rl.reason, code: 'RATE_LIMITED' }, { status: 429, headers: { 'Retry-After': String(rl.retryAfter) } })

    const admin = createAdminSupabase()
    const [{ data: profile }, { data: projects }, { data: transactions }] = await Promise.all([
      admin.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      admin.from('projects').select('id, status, input, spec, created_at, slug, published_url, custom_domain').eq('user_id', user.id),
      admin.from('credit_transactions').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
    ])

    const payload = {
      exportedAt: new Date().toISOString(),
      user: { id: user.id, email: user.email, createdAt: user.created_at },
      profile,
      projects: projects ?? [],
      transactions: transactions ?? [],
    }

    return new NextResponse(JSON.stringify(payload, null, 2), {
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': 'attachment; filename="zlevel-data-export.json"',
      },
    })
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 })
  }
}
