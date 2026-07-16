// ─── Single source of truth for pricing (client-safe — no server imports) ───
//
// Sprint 0 (0.6): the homepage, billing page, and checkout route previously
// each carried their own pricing copy and disagreed (homepage said $9/$29/$59,
// checkout charged $20/$100/$250, the usage card claimed "Generate = 10"). That
// mismatch is a trust/refund-dispute problem at the moment of purchase. Both
// pages and the checkout route now import from here, and the usage card derives
// from CREDIT_COSTS so it can never drift from what's actually charged.
//
// (Sprint 5 layers subscriptions on top; these packs become the buy-more tier.)

// Per-action credit cost ∝ underlying API COGS (Veo dominates). 1 credit =
// $0.50 retail. A full site = generate(3) + video build(17) = 20 credits ≈ $10
// at ~$0.95 API COGS ≈ 90% gross margin.
export const CREDIT_COSTS = {
  generate: 3,             // spec (Gemini) + 2 Imagen 4 keyframes (~$0.09)
  'regenerate-image': 3,   // 2 Imagen 4 keyframes (~$0.08)
  'regenerate-video': 17,  // 1 Veo 3 Fast 8s, audio off (~$0.80–0.95) → builds the video + site
  'chat-edit': 1,          // 1 Gemini edit (~$0.01)
  publish: 0,
} as const

export type CreditAction = keyof typeof CREDIT_COSTS

// ─── Monthly subscriptions (the primary offer) ───
//
// Positioning: plans grant CREDITS; users spend them however they like —
// a full cinematic site is FULL_SITE_CREDITS (20), a chat edit is 1. With
// 100 credits you can build 5 sites, or 1 site and edit it 80 times — their
// call. One ledger meters everything, so the existing deduct/refund-on-
// failure plumbing works unchanged.
//
// Margin math, held to ≥90% GROSS even in the WORST case (every credit spent
// on the most COGS-heavy action, regen-video: 17cr ↔ ~$0.85 → $0.05/credit
// ceiling; blended full-site spend is $0.0445/credit; net of ~4.5% Dodo fees):
//
//   plan     $/mo   credits   ~sites-if-only-sites   worst-case   typical
//   basic     19       35            1                 90.4%       91.4%+
//   starter   29       55            2                 90.1%       91.2%+
//   pro       49       90            4                 90.4%       91.4%+
//   studio   199      380           19                 90.0%       91.1%+
//
// Chat edits cost ~$0.01 against $0.50/cr retail (~98% margin), so edit-heavy
// users are the BEST case. Do NOT raise allowances without re-running this
// table — Veo dominates COGS and generosity here erodes margin fast.
//
// Competitive framing (vs Draftly's $20/720p entry): EVERY tier here ships
// native 1080p + depth parallax + multi-page + leads + analytics — the ladder
// sells volume and ownership, never quality.
//
// Credits are granted on activation and again on each renewal; unused credits
// roll over while the subscription stays active.
export const SUBSCRIPTION_PLANS = [
  {
    id: 'sub-basic', plan: 'basic', name: 'Basic', priceUsd: 19,
    creditsPerMonth: 35, popular: false,
    features: [
      '35 credits every month',
      'A full cinematic site is 20 credits',
      'AI chat edits from 1 credit',
      'Native 1080p video + 3D depth parallax',
      'Multi-page: About, Menu, Gallery, Contact',
      'Working lead inbox + email alerts',
      'Built-in visitor analytics',
    ],
  },
  {
    id: 'sub-starter', plan: 'starter', name: 'Starter', priceUsd: 29,
    creditsPerMonth: 55, popular: false,
    features: [
      'Everything in Basic',
      '55 credits every month',
      'Approve the plan before anything is charged',
      'Failed builds auto-refund',
    ],
  },
  {
    id: 'sub-pro', plan: 'pro', name: 'Pro', priceUsd: 49,
    creditsPerMonth: 90, popular: true,
    features: [
      'Everything in Starter',
      '90 credits every month',
      '2K cinematic keyframes',
      'Full code export: static + Next.js ZIP',
      'One-click GitHub push',
      'Custom domain',
    ],
  },
  {
    id: 'sub-studio', plan: 'studio', name: 'Studio', priceUsd: 199,
    creditsPerMonth: 380, popular: false,
    features: [
      'Everything in Pro',
      '380 credits every month',
      'Best price per credit — built for agencies',
      'Public gallery remixing for clients',
      'Unused credits roll over while active',
    ],
  },
] as const

export type SubscriptionPlan = (typeof SUBSCRIPTION_PLANS)[number]

// Buy-more credit packs — now the TOP-UP tier for subscribers who run out
// mid-month (and the no-commitment option). Flat $0.50/credit (~90% margin;
// the one expensive variable, Veo, dominates COGS so per-credit volume
// discounts erode margin fast). ~20 credits per finished site.
export const CREDIT_PACKS = [
  { id: 'starter', name: 'Starter', credits: 40,  priceUsd: 20,  description: '~2 websites',  popular: false },
  { id: 'pro',     name: 'Pro',     credits: 200, priceUsd: 100, description: '~10 websites', popular: true  },
  { id: 'studio',  name: 'Studio',  credits: 500, priceUsd: 250, description: '~25 websites', popular: false },
] as const

export type CreditPack = (typeof CREDIT_PACKS)[number]

// Usage breakdown for the billing page — derived from CREDIT_COSTS so it always
// matches what's actually deducted. (A full new site ≈ generate + video build.)
export const CREDIT_USAGE = [
  { action: 'Generate (keyframes)', cost: CREDIT_COSTS.generate,             icon: 'auto_awesome' },
  { action: 'Build video + site',   cost: CREDIT_COSTS['regenerate-video'],  icon: 'movie' },
  { action: 'Regenerate images',    cost: CREDIT_COSTS['regenerate-image'],  icon: 'image' },
  { action: 'Chat edit',            cost: CREDIT_COSTS['chat-edit'],         icon: 'edit' },
] as const

// A full new website, start to finish.
export const FULL_SITE_CREDITS = CREDIT_COSTS.generate + CREDIT_COSTS['regenerate-video']

// Referral bonus — both the referrer and the new user get this many credits
// when a signup arrives via a referral link (granted once per new user).
export const REFERRAL_BONUS = 10
