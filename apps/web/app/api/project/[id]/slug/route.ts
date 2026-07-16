import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabase, createAdminSupabase } from '@/lib/supabase/server'
import { isValidSlug, slugify } from '@/lib/slug'
import { siteUrlFor } from '@/lib/host'
import { checkRateLimit } from '@/lib/rate-limit'

/** Check availability of a slug. */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const requested = req.nextUrl.searchParams.get('slug') ?? ''
  const normalized = slugify(requested)

  if (!isValidSlug(normalized)) {
    return NextResponse.json({ available: false, reason: 'invalid_format', normalized })
  }

  const admin = createAdminSupabase()
  const { data } = await admin
    .from('projects')
    .select('id')
    .ilike('slug', normalized)
    .neq('id', id)
    .maybeSingle()

  return NextResponse.json({
    available: !data,
    normalized,
    previewUrl: siteUrlFor(normalized),
  })
}

/** Set the project's slug. Owner-only. */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const supabase = await createServerSupabase()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })

  const rl = await checkRateLimit(user.id, 'publish')
  if (!rl.ok) return NextResponse.json({ error: rl.reason, code: 'RATE_LIMITED' }, { status: 429, headers: { 'Retry-After': String(rl.retryAfter) } })

  const { slug } = await req.json().catch(() => ({}))
  if (typeof slug !== 'string') {
    return NextResponse.json({ error: 'slug required' }, { status: 400 })
  }
  const normalized = slugify(slug)
  if (!isValidSlug(normalized)) {
    return NextResponse.json({ error: 'Slug must be 3–48 chars, kebab-case' }, { status: 400 })
  }

  const admin = createAdminSupabase()
  const { data: project } = await admin
    .from('projects')
    .select('id, user_id')
    .eq('id', id)
    .single()
  if (!project || project.user_id !== user.id) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  // Race-free uniqueness: rely on the unique index, catch the 23505 conflict.
  const updated = await admin
    .from('projects')
    .update({ slug: normalized, published_url: siteUrlFor(normalized) })
    .eq('id', id)
    .select('slug, published_url')
    .single()

  if (updated.error) {
    if ((updated.error as { code?: string }).code === '23505') {
      return NextResponse.json({ error: 'Slug already taken' }, { status: 409 })
    }
    return NextResponse.json({ error: updated.error.message }, { status: 500 })
  }

  return NextResponse.json({ ok: true, slug: updated.data?.slug, url: updated.data?.published_url })
}
