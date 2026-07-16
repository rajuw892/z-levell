import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabase, createAdminSupabase } from '@/lib/supabase/server'

/**
 * GET /api/project/[id]/analytics — owner-only aggregate stats (Phase 6).
 *
 * Returns total / 24h / 7d / 30d view counts plus top referrers and country
 * breakdown for the editor's Analytics panel. No raw per-view rows leave the
 * server — we'd never want to expose visitor headers to the project owner.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const supabase = await createServerSupabase()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })

  const admin = createAdminSupabase()
  const { data: project } = await admin
    .from('projects')
    .select('user_id')
    .eq('id', id)
    .single()
  if (!project || project.user_id !== user.id) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  // One round-trip via a single .select on the timestamped rows. For a project
  // with millions of views this would graduate to a materialised view; at
  // typical scale this is fine.
  const since = new Date(Date.now() - 31 * 86_400_000).toISOString()
  const { data: rows } = await admin
    .from('site_views')
    .select('ts, referrer, country, page, visitor_hash, ua_short')
    .eq('project_id', id)
    .gte('ts', since)

  const now = Date.now()
  const day = now - 86_400_000
  const week = now - 7 * 86_400_000
  let total = 0, last24 = 0, last7d = 0, last30d = 0
  let mobile = 0, desktop = 0
  const referrerCount = new Map<string, number>()
  const countryCount  = new Map<string, number>()
  const pageCount     = new Map<string, number>()
  const uniques30 = new Set<string>()
  const uniques7  = new Set<string>()
  const byDayMap  = new Map<string, number>()

  for (const r of rows ?? []) {
    total++
    const t = +new Date(r.ts as string)
    if (t >= day)  last24++
    if (t >= week) last7d++
    last30d++
    if (r.referrer) {
      const host = safeHost(r.referrer as string)
      if (host) referrerCount.set(host, (referrerCount.get(host) ?? 0) + 1)
    }
    if (r.country) countryCount.set(r.country as string, (countryCount.get(r.country as string) ?? 0) + 1)
    if (r.page) pageCount.set(r.page as string, (pageCount.get(r.page as string) ?? 0) + 1)
    if (r.visitor_hash) {
      uniques30.add(r.visitor_hash as string)
      if (t >= week) uniques7.add(r.visitor_hash as string)
    }
    if (r.ua_short === 'mobile') mobile++
    else if (r.ua_short === 'desktop') desktop++
    const dayKey = new Date(t).toISOString().slice(0, 10)
    byDayMap.set(dayKey, (byDayMap.get(dayKey) ?? 0) + 1)
  }

  // Also fetch all-time total — the 30d window above excludes anything older.
  const { count: lifetime } = await admin
    .from('site_views')
    .select('id', { count: 'exact', head: true })
    .eq('project_id', id)

  const sortDesc = (m: Map<string, number>) =>
    Array.from(m.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([k, v]) => ({ key: k, count: v }))

  // Dense last-14-days series (zero-filled) for the studio sparkline.
  const byDay: { date: string; views: number }[] = []
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now - i * 86_400_000).toISOString().slice(0, 10)
    byDay.push({ date: d, views: byDayMap.get(d) ?? 0 })
  }

  return NextResponse.json({
    lifetime: lifetime ?? total,
    last24, last7d, last30d,
    uniques7d: uniques7.size,
    uniques30d: uniques30.size,
    topReferrers: sortDesc(referrerCount),
    topCountries: sortDesc(countryCount),
    topPages: sortDesc(pageCount),
    devices: { mobile, desktop },
    byDay,
  })
}

function safeHost(url: string): string | null {
  try { return new URL(url).hostname.toLowerCase() } catch { return null }
}
