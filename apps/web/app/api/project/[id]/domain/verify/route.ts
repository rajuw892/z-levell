import { NextRequest, NextResponse } from 'next/server'
import { promises as dns } from 'dns'
import { createServerSupabase, createAdminSupabase } from '@/lib/supabase/server'
import { invalidateCustomDomain } from '@/lib/domain-cache'
import { sendDomainVerified } from '@/lib/email'
import { checkRateLimit } from '@/lib/rate-limit'

// Force Node runtime — Edge can't resolve DNS.
export const runtime = 'nodejs'

/**
 * Verify a custom domain by resolving its TXT challenge (Phase 3B).
 *
 * Looks for the stored token in the TXT records at `_zlevel-verify.<domain>`.
 * On success: flip custom_domain_verified=true and invalidate the cache so
 * the next request to that hostname picks up the new slug binding.
 *
 * Returns { ok: false, details } when DNS isn't ready, so the UI can give
 * the user actionable next steps ("we couldn't find the TXT record yet —
 * DNS can take a few minutes to propagate").
 */
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const supabase = await createServerSupabase()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })

  // DNS verification does outbound resolves — cap it (bucket: publish).
  const rl = await checkRateLimit(user.id, 'publish')
  if (!rl.ok) return NextResponse.json({ error: rl.reason, code: 'RATE_LIMITED' }, { status: 429, headers: { 'Retry-After': String(rl.retryAfter) } })

  const admin = createAdminSupabase()
  const { data: project } = await admin
    .from('projects')
    .select('id, user_id, custom_domain, custom_domain_dns_token, custom_domain_verified')
    .eq('id', id)
    .single()

  if (!project || project.user_id !== user.id) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }
  if (!project.custom_domain || !project.custom_domain_dns_token) {
    return NextResponse.json({ error: 'No custom domain set' }, { status: 400 })
  }
  if (project.custom_domain_verified) {
    return NextResponse.json({ ok: true, verified: true, alreadyVerified: true })
  }

  const txtHost = `_zlevel-verify.${project.custom_domain}`
  let records: string[][]
  try {
    records = await dns.resolveTxt(txtHost)
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code
    if (code === 'ENOTFOUND' || code === 'ENODATA') {
      return NextResponse.json({
        ok: false,
        verified: false,
        details: `No TXT record at ${txtHost}. DNS can take a few minutes — try again shortly.`,
      })
    }
    return NextResponse.json({
      ok: false,
      verified: false,
      details: `DNS lookup failed: ${(err as Error).message}`,
    })
  }

  // resolveTxt returns string[][] because long TXT values can be split
  // across multiple chunks. Join each record's chunks then compare.
  const flat = records.map(r => r.join(''))
  const found = flat.includes(project.custom_domain_dns_token)

  if (!found) {
    return NextResponse.json({
      ok: false,
      verified: false,
      details: `TXT records present at ${txtHost} but the verify token wasn't found. Make sure the value is set to exactly: ${project.custom_domain_dns_token}`,
    })
  }

  await admin
    .from('projects')
    .update({ custom_domain_verified: true })
    .eq('id', id)
  invalidateCustomDomain(project.custom_domain)

  // Fire-and-forget confirmation email. Resolve slug for the email body.
  void (async () => {
    try {
      const { data } = await admin.from('projects').select('slug').eq('id', id).single()
      if (user.email && data?.slug) {
        await sendDomainVerified(user.email, project.custom_domain!, data.slug)
      }
    } catch { /* silently swallow */ }
  })()

  return NextResponse.json({ ok: true, verified: true })
}
