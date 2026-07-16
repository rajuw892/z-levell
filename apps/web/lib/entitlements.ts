// Single source of truth for what each plan tier unlocks (Sprint 5 — 5.2).
// Pure + client-safe (no server imports) so the billing/account pages can read
// it too. The server reads `profiles.plan`; routes gate on these flags.
//
// Design: the CORE LOOP stays free — generate, chat-edit, and publish to a
// *.zlevel.app subdomain — so the product is genuinely usable on the free tier.
// The paid levers are: remove the "Made with Z-Level" badge (starter+), export
// your code + push to GitHub + connect a custom domain + premium models/2K
// (pro+). Adjust the thresholds here in one place.

export type Plan = 'free' | 'basic' | 'starter' | 'pro' | 'studio'

export interface Entitlements {
  plan: Plan
  label: string
  removeBranding: boolean
  canExport: boolean
  githubPush: boolean
  customDomain: boolean
  modelTier: 'standard' | 'premium'
  maxResolution: '1080p' | '2k'
}

// 'basic' is the $19 volume entry: a site every month at full output quality,
// but keeps the badge (starter+) and the ownership levers stay pro+.
const ORDER: Plan[] = ['free', 'basic', 'starter', 'pro', 'studio']
const LABELS: Record<Plan, string> = { free: 'Free', basic: 'Basic', starter: 'Starter', pro: 'Pro', studio: 'Studio' }

export function normalizePlan(p?: string | null): Plan {
  return p && (ORDER as string[]).includes(p) ? (p as Plan) : 'free'
}

function atLeast(plan: Plan, min: Plan): boolean {
  return ORDER.indexOf(plan) >= ORDER.indexOf(min)
}

export function getEntitlements(planRaw?: string | null): Entitlements {
  const plan = normalizePlan(planRaw)
  return {
    plan,
    label: LABELS[plan],
    removeBranding: atLeast(plan, 'starter'),
    canExport: atLeast(plan, 'pro'),
    githubPush: atLeast(plan, 'pro'),
    customDomain: atLeast(plan, 'pro'),
    modelTier: atLeast(plan, 'pro') ? 'premium' : 'standard',
    maxResolution: atLeast(plan, 'pro') ? '2k' : '1080p',
  }
}

// Maps a purchased credit-pack id → the plan it unlocks (the bridge until full
// recurring subscriptions land; the Dodo webhook calls this).
export function planForPack(packId?: string | null): Plan {
  switch (packId) {
    case 'starter': return 'starter'
    case 'pro': return 'pro'
    case 'studio': return 'studio'
    default: return 'free'
  }
}
