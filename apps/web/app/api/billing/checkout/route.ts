import { NextRequest, NextResponse } from 'next/server'
import DodoPayments from 'dodopayments'
import { createServerSupabase } from '@/lib/supabase/server'
import { CREDIT_PACKS, SUBSCRIPTION_PLANS } from '@/lib/pricing'
import { checkRateLimit } from '@/lib/rate-limit'

const dodo = new DodoPayments({
  bearerToken: process.env.DODO_PAYMENTS_API_KEY!,
})

// Dodo product ids for the recurring plans come from env (live/test modes
// point at different products); fall back to the plan id for local dev.
function dodoProductForPlan(planId: string): string {
  const envMap: Record<string, string | undefined> = {
    'sub-basic': process.env.DODO_PRODUCT_SUB_BASIC,
    'sub-starter': process.env.DODO_PRODUCT_SUB_STARTER,
    'sub-pro': process.env.DODO_PRODUCT_SUB_PRO,
    'sub-studio': process.env.DODO_PRODUCT_SUB_STUDIO,
  }
  return envMap[planId] || planId
}

// Credit packs are defined once in lib/pricing.ts (the single pricing source
// shared with the billing page + homepage), so the three surfaces can't drift.

export async function POST(req: NextRequest) {
  try {
    const supabase = await createServerSupabase()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const rl = await checkRateLimit(user.id, 'account')
    if (!rl.ok) {
      return NextResponse.json({ error: rl.reason, code: 'RATE_LIMITED' }, { status: 429, headers: { 'Retry-After': String(rl.retryAfter) } })
    }

    const { packId, planId } = await req.json()
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'

    // ── Recurring subscription (the primary offer) ──
    if (planId) {
      const plan = SUBSCRIPTION_PLANS.find(p => p.id === planId)
      if (!plan) return NextResponse.json({ error: 'Invalid plan' }, { status: 400 })

      const sub = await dodo.subscriptions.create({
        billing: { city: '', country: 'US', state: '', street: '', zipcode: '' },
        customer: { email: user.email!, name: user.user_metadata?.full_name || user.email! },
        payment_link: true,
        product_id: dodoProductForPlan(plan.id),
        quantity: 1,
        return_url: `${appUrl}/billing?subscribed=${plan.plan}`,
        metadata: {
          user_id: user.id,
          plan_id: plan.id,
          plan: plan.plan,
          monthly_credits: String(plan.creditsPerMonth),
        },
      })
      return NextResponse.json({ checkoutUrl: sub.payment_link })
    }

    // ── One-time credit pack (top-up) ──
    const pack = CREDIT_PACKS.find(p => p.id === packId)
    if (!pack) {
      return NextResponse.json({ error: 'Invalid pack' }, { status: 400 })
    }

    const payment = await dodo.payments.create({
      billing: { city: '', country: 'US', state: '', street: '', zipcode: '' },
      customer: { email: user.email!, name: user.user_metadata?.full_name || user.email! },
      payment_link: true,
      product_cart: [
        {
          product_id: pack.id,
          quantity: 1,
        },
      ],
      return_url: `${appUrl}/billing?success=true&credits=${pack.credits}`,
      metadata: {
        user_id: user.id,
        pack_id: pack.id,
        credits: String(pack.credits),
      },
    })

    return NextResponse.json({ checkoutUrl: payment.payment_link })
  } catch (err) {
    console.error('Checkout error:', err)
    return NextResponse.json({ error: (err as Error).message }, { status: 500 })
  }
}

// Expose plans + packs for the billing page
export async function GET() {
  return NextResponse.json({ plans: SUBSCRIPTION_PLANS, packs: CREDIT_PACKS })
}
