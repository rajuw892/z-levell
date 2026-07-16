import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'
import { addCredits } from '@/lib/credits'
import { planForPack } from '@/lib/entitlements'
import { SUBSCRIPTION_PLANS } from '@/lib/pricing'
import { captureServer } from '@/lib/posthog-server'
import { createAdminSupabase } from '@/lib/supabase/server'

/**
 * Verify a Standard Webhooks signature (https://www.standardwebhooks.com) — the
 * scheme Dodo Payments uses. The signed content is `${id}.${timestamp}.${body}`;
 * the secret is base64 (optionally `whsec_`-prefixed); the `webhook-signature`
 * header is a space-delimited list of `v1,<base64-hmac>` entries (any may
 * match). Stale timestamps are rejected to prevent replay.
 */
function verifyStandardWebhook(opts: {
  secret: string; id: string; timestamp: string; signatureHeader: string; body: string; toleranceSec?: number
}): boolean {
  const { secret, id, timestamp, signatureHeader, body } = opts
  const tolerance = opts.toleranceSec ?? 300
  const ts = Number(timestamp)
  if (!id || !signatureHeader || !Number.isFinite(ts)) return false
  if (Math.abs(Date.now() / 1000 - ts) > tolerance) return false

  const secretBytes = Buffer.from(secret.startsWith('whsec_') ? secret.slice(6) : secret, 'base64')
  const expected = crypto.createHmac('sha256', secretBytes).update(`${id}.${timestamp}.${body}`).digest('base64')
  const expectedBuf = Buffer.from(expected)

  // A signature header may carry multiple space-delimited versions; any match wins.
  return signatureHeader.split(' ').some((part) => {
    const comma = part.indexOf(',')
    const sig = comma === -1 ? part : part.slice(comma + 1)
    if (!sig) return false
    const sigBuf = Buffer.from(sig)
    return sigBuf.length === expectedBuf.length && crypto.timingSafeEqual(sigBuf, expectedBuf)
  })
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.text()
    const signature = req.headers.get('webhook-signature') || req.headers.get('x-dodo-signature') || ''
    const webhookId = req.headers.get('webhook-id') || req.headers.get('x-dodo-event-id') || ''
    const timestamp = req.headers.get('webhook-timestamp') || ''

    // Verify the signature and FAIL CLOSED. A missing secret means we cannot
    // trust the request — reject it rather than silently accept (which would
    // let anyone POST a fake payment.succeeded and mint themselves credits).
    const secret = process.env.DODO_PAYMENTS_WEBHOOK_SECRET
    if (!secret) {
      console.error('DODO_PAYMENTS_WEBHOOK_SECRET not set — rejecting webhook')
      return NextResponse.json({ error: 'Webhook not configured' }, { status: 500 })
    }
    if (!verifyStandardWebhook({ secret, id: webhookId, timestamp, signatureHeader: signature, body })) {
      console.error('Webhook signature verification failed')
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
    }

    const event = JSON.parse(body)
    const eventType = event.type || event.event_type

    // Idempotency: refuse to process the same delivery twice. The `webhook-id`
    // header (standardwebhooks.com convention used by Dodo) uniquely identifies
    // the delivery; we record it first and only proceed if the insert was a
    // genuinely new row.
    if (!webhookId) {
      console.error('Webhook missing id header — refusing to process')
      return NextResponse.json({ error: 'Missing webhook id' }, { status: 400 })
    }

    const admin = createAdminSupabase()
    const { data: inserted, error: insertErr } = await admin
      .from('webhook_events')
      .insert({ id: webhookId, source: 'dodo', event_type: eventType ?? 'unknown', payload: event })
      .select('id')
      .single()

    if (insertErr) {
      // 23505 = unique_violation → duplicate delivery, ack with 200 so Dodo stops retrying.
      if ((insertErr as { code?: string }).code === '23505') {
        return NextResponse.json({ ok: true, already_processed: true })
      }
      console.error('Webhook idempotency log failed:', insertErr)
      return NextResponse.json({ error: 'Idempotency log failed' }, { status: 500 })
    }

    // ── Subscription lifecycle (the primary offer) ──
    // Credits are granted ONLY on subscription.active / subscription.renewed —
    // never on the payment.* events a subscription charge also fires (that
    // would double-grant every cycle). The per-delivery idempotency above
    // makes each grant safe against webhook retries.
    if (eventType === 'subscription.active' || eventType === 'subscription.renewed') {
      const metadata = event.data?.metadata || event.metadata || {}
      const userId = metadata.user_id
      const plan = SUBSCRIPTION_PLANS.find(p => p.id === metadata.plan_id || p.plan === metadata.plan)
      if (!userId || !plan) {
        console.error('Subscription event missing user/plan metadata:', metadata)
        return NextResponse.json({ ok: true, ignored: 'missing metadata' })
      }

      const subscriptionId = event.data?.subscription_id || event.data?.id || null
      const nextBilling = event.data?.next_billing_date || event.data?.current_period_end || null
      await admin.from('profiles').update({
        plan: plan.plan,
        ...(subscriptionId ? { dodo_subscription_id: subscriptionId } : {}),
        ...(nextBilling ? { plan_renews_at: nextBilling } : {}),
      }).eq('id', userId)

      const label = eventType === 'subscription.active' ? 'subscription:activate' : 'subscription:renew'
      const balance = await addCredits(userId, plan.creditsPerMonth, `${label}:${plan.plan}`)
      captureServer(userId, 'subscription_credited', { plan: plan.plan, credits: plan.creditsPerMonth, eventType })
      await admin.from('webhook_events').update({ user_id: userId, credits_granted: plan.creditsPerMonth }).eq('id', webhookId)
      console.log(`[Webhook] ${eventType}: ${plan.plan} → +${plan.creditsPerMonth} credits for ${userId} (balance ${balance})`)
      return NextResponse.json({ ok: true, credits: balance })
    }

    // Subscription ended or can't collect: drop plan features to free. Already-
    // granted credits stay (they were paid for); no new monthly grants happen.
    if (eventType === 'subscription.cancelled' || eventType === 'subscription.expired' ||
        eventType === 'subscription.on_hold' || eventType === 'subscription.failed') {
      const metadata = event.data?.metadata || event.metadata || {}
      const subscriptionId = event.data?.subscription_id || event.data?.id || null
      let userId: string | null = metadata.user_id ?? null
      if (!userId && subscriptionId) {
        const { data: prof } = await admin.from('profiles').select('id').eq('dodo_subscription_id', subscriptionId).maybeSingle()
        userId = (prof as { id?: string } | null)?.id ?? null
      }
      if (userId) {
        await admin.from('profiles').update({ plan: 'free', plan_renews_at: null }).eq('id', userId)
        captureServer(userId, 'subscription_ended', { eventType })
      }
      return NextResponse.json({ ok: true })
    }

    if (eventType === 'payment.succeeded' || eventType === 'payment.completed' || eventType === 'payment_completed') {
      const metadata = event.data?.metadata || event.metadata || {}
      const userId = metadata.user_id
      const credits = parseInt(metadata.credits, 10)
      const packId = metadata.pack_id

      // Subscription charges also emit payment events — those grant on the
      // subscription.* events above, never here. Only one-time PACKS (which
      // always carry pack_id + credits metadata) are granted on payment.
      if (!packId) {
        return NextResponse.json({ ok: true, ignored: 'not a pack payment' })
      }
      if (!userId || !credits) {
        console.error('Missing metadata in webhook:', metadata)
        return NextResponse.json({ error: 'Missing metadata' }, { status: 400 })
      }

      // Add credits to user
      const newBalance = await addCredits(userId, credits, `purchase:${packId}`)
      captureServer(userId, 'credits_purchased', { credits, packId })
      console.log(`[Webhook] Added ${credits} credits to user ${userId}. New balance: ${newBalance}`)

      // Bridge to plan tiers: a pack purchase also unlocks the matching plan
      // (starter/pro/studio) until full recurring subscriptions land.
      const plan = planForPack(packId)
      if (plan !== 'free') {
        await admin.from('profiles').update({ plan }).eq('id', userId)
      }

      // Backfill the idempotency row with what we did so this is traceable.
      await admin
        .from('webhook_events')
        .update({ user_id: userId, credits_granted: credits })
        .eq('id', webhookId)

      // Update dodo_customer_id if present
      const customerId = event.data?.customer_id || event.customer_id
      if (customerId) {
        await admin
          .from('profiles')
          .update({ dodo_customer_id: customerId })
          .eq('id', userId)
      }

      return NextResponse.json({ ok: true, credits: newBalance })
    }

    // Refund / chargeback: claw back the granted credits (best-effort, clamped
    // by credit_deduct so a balance can't go negative) and drop the plan to
    // free. Relies on the original metadata being echoed on the event; if it
    // isn't present this safely no-ops. (Closes the audit's "chargeback keeps
    // the credits" leak.)
    if (eventType === 'refund.succeeded' || eventType === 'payment.refunded' || (typeof eventType === 'string' && eventType.startsWith('dispute'))) {
      const metadata = event.data?.metadata || event.metadata || {}
      const userId = metadata.user_id
      const credits = parseInt(metadata.credits, 10)
      if (userId && Number.isFinite(credits) && credits > 0) {
        await admin.rpc('credit_deduct', { p_user_id: userId, p_cost: credits, p_action: `clawback:${eventType}`, p_project_id: null })
        await admin.from('profiles').update({ plan: 'free' }).eq('id', userId)
        captureServer(userId, 'credits_clawed_back', { credits, eventType })
      }
      return NextResponse.json({ ok: true, clawback: true })
    }

    // Acknowledge other events
    return NextResponse.json({ ok: true, ignored: true })
  } catch (err) {
    console.error('Webhook error:', err)
    return NextResponse.json({ error: (err as Error).message }, { status: 500 })
  }
}
