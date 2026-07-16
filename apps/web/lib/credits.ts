import { createAdminSupabase } from '@/lib/supabase/server'
import { nanoid } from '@zlevel/pipeline'
import { maybeSendLowCredits } from '@/lib/email'
import { CREDIT_COSTS, type CreditAction } from '@/lib/pricing'

// CREDIT_COSTS / CreditAction now live in lib/pricing.ts (the single, client-safe
// pricing source consumed by the billing page + checkout too). Re-export so the
// many existing `import { CREDIT_COSTS } from '@/lib/credits'` call-sites keep working.
export { CREDIT_COSTS, type CreditAction }

export async function getUserCredits(userId: string): Promise<number> {
  const admin = createAdminSupabase()
  const { data } = await admin
    .from('profiles')
    .select('credits')
    .eq('id', userId)
    .single()
  return data?.credits ?? 0
}

export async function hasEnoughCredits(userId: string, action: CreditAction): Promise<boolean> {
  const credits = await getUserCredits(userId)
  return credits >= CREDIT_COSTS[action]
}

export async function deductCredits(
  userId: string,
  action: CreditAction,
  projectId?: string
): Promise<{ ok: boolean; remaining: number }> {
  const cost = CREDIT_COSTS[action]
  if (cost === 0) return { ok: true, remaining: await getUserCredits(userId) }

  const admin = createAdminSupabase()

  // Atomic conditional decrement (see 20260607_credits_atomic.sql). Returns the
  // new balance, or null when the balance is insufficient — so two concurrent
  // requests can never both pass the check and double-spend on one balance.
  const { data, error } = await admin.rpc('credit_deduct', {
    p_user_id: userId,
    p_cost: cost,
    p_action: action,
    p_project_id: projectId ?? null,
  })

  if (error) {
    console.error('[credits] deduct failed:', error.message)
    return { ok: false, remaining: await getUserCredits(userId) }
  }
  if (data === null || data === undefined) {
    // Insufficient balance — the atomic guard declined the spend.
    return { ok: false, remaining: await getUserCredits(userId) }
  }

  const remaining = data as number

  // Phase 6: fire-and-forget low-credit alert. The helper handles the
  // threshold check + 24h throttle + sending — never throws. Email lives on
  // auth.users (Supabase Auth) so we go through admin.auth to read it.
  if (remaining <= 10) {
    admin.auth.admin.getUserById(userId)
      .then(({ data }) => maybeSendLowCredits(userId, data.user?.email ?? null, remaining))
      .catch(() => {})
  }

  return { ok: true, remaining }
}

export async function addCredits(
  userId: string,
  amount: number,
  reason: string = 'purchase',
  projectId?: string
): Promise<number> {
  const admin = createAdminSupabase()
  const { data, error } = await admin.rpc('credit_add', {
    p_user_id: userId,
    p_amount: amount,
    p_action: reason,
    p_project_id: projectId ?? null,
  })
  if (error) {
    console.error('[credits] add failed:', error.message)
    return getUserCredits(userId)
  }
  return (data as number | null) ?? getUserCredits(userId)
}

/**
 * Refund the cost of an action back to the user when a job we already charged
 * for fails, so users never pay for work that didn't complete.
 *
 * `idempotencyKey` makes the refund safe to call more than once per charge: the
 * key becomes the ledger row id, so a job retry — or both the executeProjectJob
 * catch and failExhaustedJob firing for the same job — credits exactly once.
 * Pass `refund:job:<jobId>` from the durable queue; omit it for the inline path
 * (single run → a unique key is generated and the refund always applies).
 */
export async function refundCredits(
  userId: string,
  action: CreditAction,
  projectId?: string,
  idempotencyKey?: string,
): Promise<number> {
  const cost = CREDIT_COSTS[action]
  if (cost === 0) return getUserCredits(userId)

  const admin = createAdminSupabase()
  const key = idempotencyKey ?? `refund:${nanoid(12)}`
  const { data, error } = await admin.rpc('credit_refund', {
    p_user_id: userId,
    p_amount: cost,
    p_action: `refund:${action}`,
    p_project_id: projectId ?? null,
    p_key: key,
  })
  if (error) {
    console.error('[credits] refund failed:', error.message)
    return getUserCredits(userId)
  }
  return (data as number | null) ?? getUserCredits(userId)
}
