/**
 * Host classification for subdomain publishing (Phase 3).
 *
 * Distinguishes app hosts (zlevel.app, www, app, api, localhost) from site
 * hosts ({slug}.zlevel.app). Middleware uses this to decide whether to
 * rewrite to /_sites/[slug]/[...] or fall through to the normal app routing
 * and auth.
 *
 * Configured by:
 *   - NEXT_PUBLIC_SITE_ZONE         (default 'zlevel.app')
 *
 * Dev convenience: subdomains under `localhost` and `lvh.me` are always
 * treated as site hosts so you can test with `acme.lvh.me:3000` without
 * touching DNS.
 */

const APP_SUBLABELS = new Set([
  'app', 'www', 'api', 'admin', 'static', 'cdn', 'mail', 'email',
])

function siteZones(): string[] {
  const primary = process.env.NEXT_PUBLIC_SITE_ZONE || 'zlevel.app'
  return [primary, 'lvh.me', 'localhost']
}

export type HostClass =
  | { type: 'app' }
  | { type: 'site'; slug: string }
  | { type: 'custom'; hostname: string }

export function classifyHost(host: string | null | undefined): HostClass {
  if (!host) return { type: 'app' }
  const hostname = host.split(':')[0].toLowerCase()

  // Bare IPs and the unqualified loopback name are always app hosts.
  if (/^[\d.]+$/.test(hostname) || hostname === 'localhost') return { type: 'app' }

  for (const zone of siteZones()) {
    if (hostname === zone) return { type: 'app' }
    const suffix = '.' + zone
    if (hostname.endsWith(suffix)) {
      const sub = hostname.slice(0, -suffix.length)
      // Multi-label subs ("foo.bar.zlevel.app") are not slugs.
      if (sub.includes('.') || !sub) return { type: 'app' }
      if (APP_SUBLABELS.has(sub)) return { type: 'app' }
      return { type: 'site', slug: sub }
    }
  }

  // Doesn't match any known zone — caller resolves against custom_domain.
  return { type: 'custom', hostname }
}

/**
 * Build the public URL for a published slug. Uses http for the local zone
 * so dev links work without TLS.
 */
export function siteUrlFor(slug: string, port?: string): string {
  const zone = process.env.NEXT_PUBLIC_SITE_ZONE || 'zlevel.app'
  const isLocal = zone === 'localhost' || zone === 'lvh.me'
  const protocol = isLocal ? 'http' : 'https'
  const portPart = isLocal && port ? `:${port}` : ''
  return `${protocol}://${slug}.${zone}${portPart}`
}
