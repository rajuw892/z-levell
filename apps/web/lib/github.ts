import crypto from 'crypto'
import { cookies } from 'next/headers'
import { createAdminSupabase } from './supabase/server'

/**
 * GitHub OAuth + connection helpers (Net-new: GitHub push).
 *
 * We use plain GitHub OAuth (https://docs.github.com/en/apps/oauth-apps),
 * not a GitHub App, because we want one user-bound token that can create
 * repos in any of their accounts/orgs. Scope: `repo` (full read/write) so
 * users can push private project sites — it's the same scope Lovable and
 * Vercel ask for, but we surface what it does in plain English on the
 * connect screen.
 *
 * Env required:
 *   GITHUB_OAUTH_CLIENT_ID
 *   GITHUB_OAUTH_CLIENT_SECRET
 *   GITHUB_OAUTH_REDIRECT_URI  (optional; defaults to
 *                              ${NEXT_PUBLIC_APP_URL}/api/github/callback)
 *
 * Configure the matching OAuth App at
 *   https://github.com/settings/applications/new
 * with that callback URL.
 */

export const GITHUB_OAUTH_SCOPE = 'repo,read:user'
const STATE_COOKIE = 'zlv_gh_state'
const RETURN_COOKIE = 'zlv_gh_return'

export function getOAuthConfig() {
  const clientId = process.env.GITHUB_OAUTH_CLIENT_ID
  const clientSecret = process.env.GITHUB_OAUTH_CLIENT_SECRET
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
  const redirectUri = process.env.GITHUB_OAUTH_REDIRECT_URI || `${appUrl}/api/github/callback`
  return { clientId, clientSecret, redirectUri }
}

export function isConfigured(): boolean {
  const { clientId, clientSecret } = getOAuthConfig()
  return !!(clientId && clientSecret)
}

/** Build the URL the user is redirected to, plus the cookies we'll need to verify the callback. */
export async function buildAuthorizeUrl(returnTo: string): Promise<string> {
  const { clientId, redirectUri } = getOAuthConfig()
  if (!clientId) throw new Error('GitHub OAuth not configured')
  const state = crypto.randomBytes(24).toString('base64url')
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: GITHUB_OAUTH_SCOPE,
    state,
    allow_signup: 'true',
  })

  const jar = await cookies()
  jar.set(STATE_COOKIE, state, { httpOnly: true, sameSite: 'lax', secure: true, maxAge: 600, path: '/' })
  jar.set(RETURN_COOKIE, returnTo, { httpOnly: true, sameSite: 'lax', secure: true, maxAge: 600, path: '/' })

  return `https://github.com/login/oauth/authorize?${params}`
}

export async function consumeStateAndReturnTo(state: string | null): Promise<{ valid: boolean; returnTo: string }> {
  const jar = await cookies()
  const stored = jar.get(STATE_COOKIE)?.value
  const returnTo = jar.get(RETURN_COOKIE)?.value || '/dashboard'
  jar.delete(STATE_COOKIE)
  jar.delete(RETURN_COOKIE)
  return { valid: !!state && !!stored && state === stored, returnTo }
}

type TokenExchange = { access_token: string; scope: string }

/** Exchange the OAuth `code` for an access token. */
export async function exchangeCodeForToken(code: string): Promise<TokenExchange> {
  const { clientId, clientSecret, redirectUri } = getOAuthConfig()
  if (!clientId || !clientSecret) throw new Error('GitHub OAuth not configured')

  const res = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, code, redirect_uri: redirectUri }),
  })
  if (!res.ok) throw new Error(`OAuth token exchange failed: ${res.status}`)
  const data = await res.json() as { access_token?: string; scope?: string; error?: string; error_description?: string }
  if (data.error) throw new Error(`OAuth: ${data.error_description ?? data.error}`)
  if (!data.access_token) throw new Error('OAuth: no access_token in response')
  return { access_token: data.access_token, scope: data.scope ?? '' }
}

type GhUser = { id: number; login: string }

/** Look up the authenticated user for a token. */
export async function fetchGitHubUser(token: string): Promise<GhUser> {
  const res = await fetch('https://api.github.com/user', {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
  })
  if (!res.ok) throw new Error(`GitHub /user failed: ${res.status}`)
  return await res.json() as GhUser
}

/** Persist a connection. Idempotent — updates the row if it exists. */
export async function saveConnection(opts: { userId: string; token: string; scopes: string; ghUser: GhUser }): Promise<void> {
  const admin = createAdminSupabase()
  await admin.from('github_connections').upsert({
    user_id: opts.userId,
    github_user_id: opts.ghUser.id,
    github_username: opts.ghUser.login,
    access_token: opts.token,
    scopes: opts.scopes,
    refreshed_at: new Date().toISOString(),
  }, { onConflict: 'user_id' })
}

/** Drop the connection. */
export async function deleteConnection(userId: string): Promise<void> {
  const admin = createAdminSupabase()
  await admin.from('github_connections').delete().eq('user_id', userId)
}

/** Service-role read of a user's connection. NEVER expose access_token to the client. */
export async function getConnection(userId: string): Promise<{ github_user_id: number; github_username: string; access_token: string; scopes: string } | null> {
  const admin = createAdminSupabase()
  const { data } = await admin
    .from('github_connections')
    .select('github_user_id, github_username, access_token, scopes')
    .eq('user_id', userId)
    .maybeSingle()
  return data ?? null
}
