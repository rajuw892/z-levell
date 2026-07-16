import { createAdminSupabase } from './supabase/server'

/**
 * In-memory custom_domain → project slug cache for middleware (Phase 3B).
 *
 * Middleware runs on every site request. A DB round-trip per request would
 * add ~50ms tail latency, so we cache lookups for a minute and fall back
 * to the DB on miss/expiry. Cache is per-instance — on horizontal scale
 * each instance warms its own cache, which is fine because the data is
 * read-only from middleware's perspective and writes (verify/delete) only
 * have to propagate within a minute.
 *
 * Negative results are cached too (with a shorter TTL) so a hostile actor
 * can't hammer the DB with random domain lookups.
 */

const TTL_HIT_MS = 60_000      // verified domain → slug; rarely changes
const TTL_MISS_MS = 10_000     // not-our-domain; protects against scraping

type CacheEntry =
  | { hit: true; slug: string; expires: number }
  | { hit: false; expires: number }

const cache = new Map<string, CacheEntry>()

export async function resolveCustomDomain(hostname: string): Promise<string | null> {
  const key = hostname.toLowerCase()
  const now = Date.now()
  const cached = cache.get(key)
  if (cached && cached.expires > now) {
    return cached.hit ? cached.slug : null
  }

  const admin = createAdminSupabase()
  const { data } = await admin
    .from('projects')
    .select('slug, is_public')
    .ilike('custom_domain', key)
    .eq('custom_domain_verified', true)
    .maybeSingle()

  if (data && data.is_public && data.slug) {
    cache.set(key, { hit: true, slug: data.slug, expires: now + TTL_HIT_MS })
    return data.slug
  }
  cache.set(key, { hit: false, expires: now + TTL_MISS_MS })
  return null
}

/** Manually invalidate one hostname — called after verify/delete. */
export function invalidateCustomDomain(hostname: string): void {
  cache.delete(hostname.toLowerCase())
}

/** Test-only. */
export function __resetCacheForTesting(): void {
  cache.clear()
}
