import { NextRequest, NextResponse } from 'next/server'
import { createHash } from 'crypto'
import { createAdminSupabase } from '@/lib/supabase/server'
import { checkIpRateLimit, getClientIp } from '@/lib/rate-limit'

/**
 * Anonymous page-view ping (analytics sprint).
 *
 * Served HTML carries a one-line script that POSTs the relative path
 * `/api/view`; on a published site middleware rewrites it here — same origin
 * as the site (subdomains AND custom domains), same pattern as api/lead.
 *
 * Privacy by construction: no cookies, no stored IP, no fingerprinting.
 * `visitor_hash` is sha256(ip | ua | utc-day) — it lets the owner count
 * "unique visitors today" but can't be reversed into an identity and
 * rotates every midnight UTC.
 */
export const runtime = 'nodejs'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params
  if (!/^[a-z0-9][a-z0-9-]{0,47}$/.test(slug)) {
    return new NextResponse(null, { status: 400 })
  }

  // Public, unauthenticated write — cap per IP so a flood can't bloat
  // site_views (or hammer the DB). Rejected cheaply before the lookup.
  const ip = getClientIp(req)
  const rl = await checkIpRateLimit(ip, 'view')
  if (!rl.ok) return new NextResponse(null, { status: 429 })

  const admin = createAdminSupabase()
  const { data: project } = await admin
    .from('projects')
    .select('id, is_public')
    .ilike('slug', slug)
    .maybeSingle()
  if (!project || !project.is_public) {
    return new NextResponse(null, { status: 204 }) // silent — visitor doesn't need to know
  }

  const body = await req.json().catch(() => ({})) as { page?: unknown; ref?: unknown }
  const page = typeof body.page === 'string' ? body.page.slice(0, 200) : null
  // Traffic source comes from document.referrer in the body — the request's
  // own Referer header is just the page that fired the fetch.
  const referrer = typeof body.ref === 'string' && body.ref ? body.ref.slice(0, 200) : null

  const country =
    req.headers.get('x-vercel-ip-country') ??
    req.headers.get('cf-ipcountry') ??
    null
  const ua = req.headers.get('user-agent') ?? ''
  const uaShort = ua
    ? (/(iPhone|iPad|Android|Mobi)/i.test(ua) ? 'mobile'
      : /(Mac|Windows|Linux|X11)/i.test(ua) ? 'desktop'
      : ua.slice(0, 24))
    : null
  const day = new Date().toISOString().slice(0, 10)
  const visitorHash = createHash('sha256').update(`${ip}|${ua}|${day}`).digest('hex').slice(0, 32)

  await admin
    .from('site_views')
    .insert({ project_id: project.id, page, referrer, country, ua_short: uaShort, visitor_hash: visitorHash })
    .then(() => {}, (err) => console.warn('[site-views] insert failed:', err))

  return new NextResponse(null, { status: 204 })
}
