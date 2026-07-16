import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabase } from '@/lib/supabase/server'
import { getConnection, isConfigured } from '@/lib/github'

/**
 * GET /api/github/me — does this user have a GitHub connection?
 *
 * Used by the editor / settings page to decide whether to show "Connect
 * GitHub" or "Push to acme/site". Never returns the access_token — only
 * the safe metadata (username, scopes).
 */
export async function GET(_req: NextRequest) {
  if (!isConfigured()) {
    return NextResponse.json({ connected: false, configured: false })
  }
  const supabase = await createServerSupabase()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ connected: false, configured: true })

  const conn = await getConnection(user.id)
  if (!conn) return NextResponse.json({ connected: false, configured: true })
  return NextResponse.json({
    connected: true,
    configured: true,
    username: conn.github_username,
    scopes: conn.scopes,
  })
}
