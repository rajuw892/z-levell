import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabase, createAdminSupabase } from '@/lib/supabase/server'
import { invalidateCustomDomain } from '@/lib/domain-cache'
import { getEntitlements } from '@/lib/entitlements'
import { checkRateLimit } from '@/lib/rate-limit'
import { nanoid } from '@zlevel/pipeline'

/**
 * Custom domain management (Phase 3B).
 *
 *   GET    → current domain + verification status + DNS instructions
 *   PATCH  → set/replace the custom domain, mint a fresh DNS verify token
 *            (verification flips back to false until POST /verify succeeds)
 *   DELETE → unlink the domain
 *
 * Apex vs subdomain: we don't care here. The user provides whatever
 * hostname they want; we tell them to point a CNAME at us and add a TXT
 * at `_zlevel-verify.<domain>`. POST /verify resolves both.
 *
 * Cname target: env CUSTOM_DOMAIN_CNAME_TARGET (default 'cname.zlevel.app').
 * Configure that DNS record once at the platform host (Fly/Render/Cloudflare).
 */

const HOSTNAME_RE = /^(?=.{1,253}$)(?!-)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i

function normalizeDomain(input: string): string | null {
  const trimmed = input.trim().toLowerCase().replace(/\/$/, '').replace(/^https?:\/\//, '')
  if (!HOSTNAME_RE.test(trimmed)) return null
  return trimmed
}

function dnsInstructions(domain: string, token: string) {
  const cnameTarget = process.env.CUSTOM_DOMAIN_CNAME_TARGET || 'cname.zlevel.app'
  return {
    cname: { host: domain, target: cnameTarget, type: 'CNAME' as const },
    txt:   { host: `_zlevel-verify.${domain}`, value: token, type: 'TXT' as const },
  }
}

async function loadOwned(id: string, userId: string) {
  const admin = createAdminSupabase()
  const { data } = await admin
    .from('projects')
    .select('id, user_id, custom_domain, custom_domain_verified, custom_domain_dns_token')
    .eq('id', id)
    .single()
  if (!data || data.user_id !== userId) return null
  return data
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const supabase = await createServerSupabase()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })

  const project = await loadOwned(id, user.id)
  if (!project) return NextResponse.json({ error: 'Project not found' }, { status: 404 })

  if (!project.custom_domain) return NextResponse.json({ domain: null })

  return NextResponse.json({
    domain: project.custom_domain,
    verified: project.custom_domain_verified,
    dns: project.custom_domain_dns_token
      ? dnsInstructions(project.custom_domain, project.custom_domain_dns_token)
      : null,
  })
}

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

  const { domain } = await req.json().catch(() => ({}))
  if (typeof domain !== 'string') {
    return NextResponse.json({ error: 'domain required' }, { status: 400 })
  }
  const normalized = normalizeDomain(domain)
  if (!normalized) {
    return NextResponse.json({ error: 'Invalid hostname' }, { status: 400 })
  }

  const project = await loadOwned(id, user.id)
  if (!project) return NextResponse.json({ error: 'Project not found' }, { status: 404 })

  // Custom domains are a paid feature (Pro+).
  const { data: planRow } = await createAdminSupabase().from('profiles').select('plan').eq('id', user.id).maybeSingle()
  if (!getEntitlements((planRow as { plan?: string } | null)?.plan).customDomain) {
    return NextResponse.json({ error: 'Custom domains require a Pro plan.', code: 'UPGRADE_REQUIRED' }, { status: 402 })
  }

  // Replace any prior domain: invalidate the old cache entry, mint a fresh
  // token so the user can't reuse a previously-leaked one, force re-verify.
  const previousDomain = project.custom_domain
  const token = `zlv_${nanoid(24)}`

  const admin = createAdminSupabase()
  const { error } = await admin
    .from('projects')
    .update({
      custom_domain: normalized,
      custom_domain_verified: false,
      custom_domain_dns_token: token,
    })
    .eq('id', id)

  if (error) {
    if ((error as { code?: string }).code === '23505') {
      return NextResponse.json({ error: 'Domain already in use' }, { status: 409 })
    }
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  if (previousDomain) invalidateCustomDomain(previousDomain)
  invalidateCustomDomain(normalized)

  return NextResponse.json({
    ok: true,
    domain: normalized,
    verified: false,
    dns: dnsInstructions(normalized, token),
  })
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const supabase = await createServerSupabase()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })

  const project = await loadOwned(id, user.id)
  if (!project) return NextResponse.json({ error: 'Project not found' }, { status: 404 })

  const admin = createAdminSupabase()
  await admin
    .from('projects')
    .update({ custom_domain: null, custom_domain_verified: false, custom_domain_dns_token: null })
    .eq('id', id)

  if (project.custom_domain) invalidateCustomDomain(project.custom_domain)
  return NextResponse.json({ ok: true })
}
