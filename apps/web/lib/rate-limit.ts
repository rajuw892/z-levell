import { createAdminSupabase } from './supabase/server'

export type RateLimitBucket =
  | 'generate'   // generate + fork (kicks off the spec/keyframe pipeline)
  | 'edit'       // chat edit + section edit + retheme (content mutations)
  | 'action'     // approve/regenerate — triggers PAID Veo/Imagen jobs (anti-burst)
  | 'enhance'    // prompt enhancer (LLM call, not credit-gated)
  | 'export'     // ZIP / Next.js / GitHub push (CPU + external API)
  | 'publish'    // publish / slug / domain / keyframe-select (project mutations)
  | 'account'    // account export/delete, welcome email, checkout (cost/sensitive)

type Window = { perMinute: number; perDay: number }

// Tuned so legit use never trips them, but a single account can't burst-abuse
// expensive work. The credit system caps total $ spend; these cap velocity +
// protect the queue, the DB, and external APIs (GitHub/Dodo/Resend).
const LIMITS: Record<RateLimitBucket, Window> = {
  generate: { perMinute: 10, perDay: 100 },
  edit:     { perMinute: 30, perDay: 500 },
  action:   { perMinute: 20, perDay: 300 },
  enhance:  { perMinute: 20, perDay: 200 },
  export:   { perMinute: 10, perDay: 100 },
  publish:  { perMinute: 30, perDay: 300 },
  account:  { perMinute: 10, perDay: 60 },
}

export type RateLimitResult =
  | { ok: true }
  | { ok: false; reason: string; retryAfter: number }

export async function checkRateLimit(
  userId: string,
  bucket: RateLimitBucket,
): Promise<RateLimitResult> {
  const limits = LIMITS[bucket]
  const now = Date.now()
  const minuteStart = new Date(Math.floor(now / 60_000) * 60_000).toISOString()
  const dayStart = new Date(Math.floor(now / 86_400_000) * 86_400_000).toISOString()
  const admin = createAdminSupabase()

  const [minute, day] = await Promise.all([
    admin.rpc('consume_rate_limit', {
      p_user_id: userId,
      p_bucket: `${bucket}:minute`,
      p_window_start: minuteStart,
      p_limit: limits.perMinute,
    }),
    admin.rpc('consume_rate_limit', {
      p_user_id: userId,
      p_bucket: `${bucket}:day`,
      p_window_start: dayStart,
      p_limit: limits.perDay,
    }),
  ])

  if (minute.data === false) {
    return { ok: false, reason: `Too many requests — max ${limits.perMinute}/minute`, retryAfter: 60 }
  }
  if (day.data === false) {
    return { ok: false, reason: `Daily limit reached — max ${limits.perDay}/day`, retryAfter: 86400 }
  }
  return { ok: true }
}

// ── IP-keyed limits (unauthenticated endpoints, e.g. signup) ─────────────
// consume_rate_limit is keyed by user_id; signup has no user yet, so it uses
// the IP-keyed counter (consume_ip_rate_limit / public.ip_rate_limits).
export type IpRateLimitBucket = 'signup' | 'view' | 'lead'

const IP_LIMITS: Record<IpRateLimitBucket, Window> = {
  signup: { perMinute: 3, perDay: 20 },
  view:   { perMinute: 120, perDay: 5000 }, // public site-view ping — generous, bounded
  lead:   { perMinute: 5, perDay: 60 },     // public lead-form submissions per visitor IP
}

/** Best-effort client IP from proxy headers (Render/Vercel set x-forwarded-for). */
export function getClientIp(req: Request): string {
  const xff = req.headers.get('x-forwarded-for')
  if (xff) return xff.split(',')[0].trim()
  return req.headers.get('x-real-ip')?.trim() || 'unknown'
}

export async function checkIpRateLimit(
  ip: string,
  bucket: IpRateLimitBucket,
): Promise<RateLimitResult> {
  const limits = IP_LIMITS[bucket]
  const now = Date.now()
  const minuteStart = new Date(Math.floor(now / 60_000) * 60_000).toISOString()
  const dayStart = new Date(Math.floor(now / 86_400_000) * 86_400_000).toISOString()
  const admin = createAdminSupabase()

  const [minute, day] = await Promise.all([
    admin.rpc('consume_ip_rate_limit', {
      p_ip: ip, p_bucket: `${bucket}:minute`, p_window_start: minuteStart, p_limit: limits.perMinute,
    }),
    admin.rpc('consume_ip_rate_limit', {
      p_ip: ip, p_bucket: `${bucket}:day`, p_window_start: dayStart, p_limit: limits.perDay,
    }),
  ])

  if (minute.data === false) {
    return { ok: false, reason: 'Too many requests — please wait a minute and try again.', retryAfter: 60 }
  }
  if (day.data === false) {
    return { ok: false, reason: 'Too many requests from this network today.', retryAfter: 86400 }
  }
  return { ok: true }
}
