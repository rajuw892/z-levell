import { NextRequest, NextResponse } from 'next/server'
import { createAdminSupabase } from '@/lib/supabase/server'
import { checkIpRateLimit } from '@/lib/rate-limit'
import { captureServer } from '@/lib/posthog-server'
import { addCredits } from '@/lib/credits'
import { REFERRAL_BONUS } from '@/lib/pricing'

/**
 * Server-side signup that creates the user ALREADY email-confirmed, so they can
 * sign in immediately. The `handle_new_user` DB trigger then creates the profile
 * row with a small trial credit grant (25 ≈ 1 site — see 20260607_signup_grant).
 *
 * Because this endpoint is unauthenticated AND grants credits (real Imagen/Veo
 * COGS), it is a prime abuse target. Two guards close the credit-farm vector:
 *   1. Per-IP rate limit (consume_ip_rate_limit) — caps signups per minute/day.
 *   2. Env-gated CAPTCHA (Cloudflare Turnstile) — when TURNSTILE_SECRET_KEY is
 *      set, a valid token is required; absent, verification is skipped so local
 *      dev works without keys (same degrade-gracefully pattern as the rest of
 *      the app).
 */
function getClientIp(req: NextRequest): string {
  const xff = req.headers.get('x-forwarded-for')
  if (xff) return xff.split(',')[0].trim()
  return req.headers.get('x-real-ip')?.trim() || 'unknown'
}

async function verifyCaptcha(token: unknown, ip: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY
  if (!secret) return true // not configured → skip (dev / not-yet-provisioned)
  if (!token || typeof token !== 'string') return false
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret, response: token, remoteip: ip }),
    })
    const data = (await res.json().catch(() => ({}))) as { success?: boolean }
    return data.success === true
  } catch {
    return false
  }
}

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req)

    // 1. Throttle by IP before doing anything else.
    const rl = await checkIpRateLimit(ip, 'signup')
    if (!rl.ok) {
      return NextResponse.json(
        { error: rl.reason, code: 'RATE_LIMITED' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfter) } },
      )
    }

    const { email, password, name, captchaToken, referralCode } = await req.json()
    if (!email || !password || String(password).length < 6) {
      return NextResponse.json({ error: 'Email and a 6+ character password are required.' }, { status: 400 })
    }

    // 2. CAPTCHA (env-gated).
    if (!(await verifyCaptcha(captchaToken, ip))) {
      return NextResponse.json(
        { error: 'Captcha check failed — please try again.', code: 'CAPTCHA_FAILED' },
        { status: 400 },
      )
    }

    const admin = createAdminSupabase()
    const { data, error } = await admin.auth.admin.createUser({
      email: String(email).trim(),
      password: String(password),
      email_confirm: true,
      user_metadata: { full_name: name || '' },
    })

    if (error) {
      const already = /already|exists|registered|duplicate/i.test(error.message)
      return NextResponse.json(
        { error: already ? 'That email is already registered — try signing in.' : error.message },
        { status: 400 },
      )
    }

    const newId = data.user?.id
    if (newId) {
      captureServer(newId, 'signup')
      // Referral: credit both sides once. The referrals PK on referee_id makes
      // this idempotent; best-effort — never block signup on it.
      if (referralCode && typeof referralCode === 'string') {
        try {
          const { data: ref } = await admin.from('profiles').select('id').eq('referral_code', referralCode.trim()).maybeSingle()
          if (ref?.id && ref.id !== newId) {
            const { data: inserted } = await admin
              .from('referrals')
              .upsert({ referee_id: newId, referrer_id: ref.id }, { onConflict: 'referee_id', ignoreDuplicates: true })
              .select('referee_id')
            if (inserted && inserted.length) {
              await addCredits(ref.id, REFERRAL_BONUS, 'referral')
              await addCredits(newId, REFERRAL_BONUS, 'referral-bonus')
              captureServer(newId, 'referral_completed', { referrerId: ref.id })
            }
          }
        } catch (e) {
          console.warn('[signup] referral processing failed:', e)
        }
      }
    }
    return NextResponse.json({ ok: true, userId: newId })
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 })
  }
}
