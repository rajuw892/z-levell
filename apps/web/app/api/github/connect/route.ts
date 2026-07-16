import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabase } from '@/lib/supabase/server'
import { buildAuthorizeUrl, isConfigured } from '@/lib/github'

/**
 * Kick off the GitHub OAuth flow.
 *
 * Logged-in user clicks "Connect GitHub" → bounce to github.com with a
 * random `state` we tuck into a short-lived httpOnly cookie. After
 * authorization GitHub redirects back to /api/github/callback which
 * verifies that cookie before exchanging the code.
 *
 * The optional ?return param lets the editor pass where to come back to
 * after success (e.g. /studio?p=abc123).
 */
export async function GET(req: NextRequest) {
  if (!isConfigured()) {
    return NextResponse.json({ error: 'GitHub integration not configured on this server' }, { status: 503 })
  }
  const supabase = await createServerSupabase()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    const login = new URL('/login', req.url)
    login.searchParams.set('redirect', '/dashboard')
    return NextResponse.redirect(login)
  }

  const returnTo = req.nextUrl.searchParams.get('return') || '/dashboard'
  const url = await buildAuthorizeUrl(returnTo)
  return NextResponse.redirect(url)
}
