import { createAdminSupabase } from './supabase/server'
import { nanoid } from '@zlevel/pipeline'

/**
 * Slugify a brand or project name into a URL-safe kebab-case string that
 * passes the projects_slug_format_check constraint:
 *   ^[a-z0-9]([a-z0-9-]{1,46}[a-z0-9])?$
 *
 * Length cap is 48 chars total so it fits comfortably as a subdomain
 * label (DNS limit is 63).
 */
export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '') // strip combining diacritical marks
    .replace(/[^a-z0-9]+/g, '-')      // non-alnum → hyphen
    .replace(/^-+|-+$/g, '')          // trim hyphens
    .replace(/-{2,}/g, '-')           // collapse runs
    .slice(0, 48)
}

/**
 * Pick an available slug for a project. Tries the requested slug first,
 * then appends a 6-char nanoid suffix on collision. Reserved keywords
 * (the app's own subdomains) can never be claimed.
 */
const RESERVED = new Set([
  'app', 'www', 'api', 'admin', 'dashboard', 'login', 'signup', 'auth',
  'billing', 'cdn', 'mail', 'email', 'docs', 'help', 'support', 'status',
  'blog', 'about', 'pricing', 'terms', 'privacy', 'static', '_sites',
])

export async function pickAvailableSlug(preferred: string, projectId: string): Promise<string> {
  const base = slugify(preferred) || projectId.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12)
  const candidates = RESERVED.has(base) ? [`${base}-${nanoid(6).toLowerCase()}`] : [base]

  const admin = createAdminSupabase()
  for (const candidate of candidates) {
    const { data } = await admin
      .from('projects')
      .select('id')
      .ilike('slug', candidate)
      .neq('id', projectId)
      .limit(1)
      .maybeSingle()
    if (!data) return candidate
  }

  // Collision — append a suffix and try once more. nanoid(6) gives ~1B
  // combinations so two attempts is plenty.
  for (let i = 0; i < 5; i++) {
    const candidate = `${base}-${nanoid(6).toLowerCase()}`
    if (RESERVED.has(candidate)) continue
    const { data } = await admin
      .from('projects')
      .select('id')
      .ilike('slug', candidate)
      .neq('id', projectId)
      .limit(1)
      .maybeSingle()
    if (!data) return candidate
  }
  throw new Error('Could not allocate a unique slug — try a different name')
}

/** True if `slug` is syntactically valid and not reserved. Does NOT check DB. */
export function isValidSlug(slug: string): boolean {
  if (RESERVED.has(slug)) return false
  return /^[a-z0-9]([a-z0-9-]{1,46}[a-z0-9])?$/.test(slug)
}
