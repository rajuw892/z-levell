import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabase } from '@/lib/supabase/server'
import { consumeStateAndReturnTo, exchangeCodeForToken, fetchGitHubUser, saveConnection } from '@/lib/github'

/**
 * GitHub OAuth callback. Verifies state, exchanges code, looks up the
 * GitHub user, persists the connection, redirects to wherever the user
 * came from.
 *
 * Errors are stuffed into the redirect URL's query string (`?gh_error=…`)
 * so the destination page can show a toast without us needing to keep
 * the user on a server-rendered error screen.
 */
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get('code')
  const state = req.nextUrl.searchParams.get('state')
  const error = req.nextUrl.searchParams.get('error')

  const { valid, returnTo } = await consumeStateAndReturnTo(state)
  const dest = new URL(returnTo, req.url)

  if (error) {
    dest.searchParams.set('gh_error', error)
    return NextResponse.redirect(dest)
  }
  if (!valid || !code) {
    dest.searchParams.set('gh_error', 'invalid_state')
    return NextResponse.redirect(dest)
  }

  const supabase = await createServerSupabase()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    dest.searchParams.set('gh_error', 'not_signed_in')
    return NextResponse.redirect(dest)
  }

  try {
    const { access_token, scope } = await exchangeCodeForToken(code)
    const ghUser = await fetchGitHubUser(access_token)
    await saveConnection({ userId: user.id, token: access_token, scopes: scope, ghUser })
    dest.searchParams.set('gh_connected', ghUser.login)
  } catch (err) {
    console.error('[github/callback]', err)
    dest.searchParams.set('gh_error', (err as Error).message)
  }
  return NextResponse.redirect(dest)
}
