'use client'

import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Suspense } from 'react'
import { CREDIT_PACKS, CREDIT_USAGE, REFERRAL_BONUS, SUBSCRIPTION_PLANS } from '@/lib/pricing'

export default function BillingPage() {
  return <Suspense><BillingContent /></Suspense>
}

function BillingContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [credits, setCredits] = useState<number | null>(null)
  const [transactions, setTransactions] = useState<any[]>([])
  const [txHasMore, setTxHasMore] = useState(false)
  const [txLoadingMore, setTxLoadingMore] = useState(false)
  const [projectNames, setProjectNames] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState<string | null>(null)
  const [showSuccess, setShowSuccess] = useState(false)
  const [referralCode, setReferralCode] = useState<string | null>(null)
  const [refCopied, setRefCopied] = useState(false)
  const [currentPlan, setCurrentPlan] = useState<string>('free')
  const [renewsAt, setRenewsAt] = useState<string | null>(null)

  const supabase = createClient()

  useEffect(() => {
    if (searchParams.get('success') === 'true' || searchParams.get('subscribed')) setShowSuccess(true)
  }, [searchParams])

  useEffect(() => {
    const load = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const { data: profile } = await supabase
        .from('profiles')
        .select('credits, referral_code, plan, plan_renews_at')
        .eq('id', user.id)
        .single()
      setCredits(profile?.credits ?? 0)
      setReferralCode((profile as { referral_code?: string } | null)?.referral_code ?? null)
      const p = profile as { plan?: string; plan_renews_at?: string } | null
      setCurrentPlan(p?.plan ?? 'free')
      setRenewsAt(p?.plan_renews_at ?? null)

      await loadTransactions(0)
    }
    load()
  }, [supabase, showSuccess]) // eslint-disable-line react-hooks/exhaustive-deps

  // Paginated ledger + per-site attribution. project_id has no FK (plain text
  // column), so PostgREST embed-joins aren't available — resolve brand names
  // with one batched lookup per page, selecting only the name out of the spec.
  const TX_PAGE = 20
  const loadTransactions = async (offset: number) => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    if (offset > 0) setTxLoadingMore(true)
    const { data: txns } = await supabase
      .from('credit_transactions')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .range(offset, offset + TX_PAGE - 1)
    const rows = txns || []
    setTxHasMore(rows.length === TX_PAGE)
    setTransactions(prev => (offset === 0 ? rows : [...prev, ...rows]))
    setTxLoadingMore(false)

    const ids = Array.from(new Set(rows.map(t => t.project_id).filter(Boolean))) as string[]
    if (ids.length) {
      const { data: projs } = await supabase
        .from('projects')
        .select('id, brand:spec->>brandName')
        .in('id', ids)
      if (projs?.length) {
        setProjectNames(prev => {
          const next = { ...prev }
          for (const p of projs as unknown as { id: string; brand: string | null }[]) {
            next[p.id] = p.brand || p.id.slice(0, 8)
          }
          return next
        })
      }
    }
  }

  const checkout = async (body: { packId?: string; planId?: string }) => {
    setLoading(body.packId ?? body.planId ?? null)
    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl
      } else {
        console.error('No checkout URL:', data)
        setLoading(null)
      }
    } catch (err) {
      console.error('Purchase error:', err)
      setLoading(null)
    }
  }
  const buyPack = (packId: string) => checkout({ packId })
  const subscribe = (planId: string) => checkout({ planId })

  return (
    <div className="min-h-screen" style={{ background: '#131314' }}>
      {/* Header */}
      <header className="border-b border-zinc-800/30">
        <div className="max-w-5xl mx-auto px-8 py-4 flex items-center justify-between">
          <a href="/dashboard" className="text-xl font-black tracking-tighter font-headline text-zinc-100">Z-Level</a>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 px-3 py-1.5 bg-surface-container rounded-lg border border-outline-variant/10">
              <span className="material-symbols-outlined text-tertiary text-sm">token</span>
              <span className="text-sm font-bold text-zinc-200">{credits ?? '...'}</span>
              <span className="text-[10px] text-zinc-500 uppercase">credits</span>
            </div>
            <button onClick={() => router.push('/dashboard')} className="text-zinc-400 hover:text-white text-sm">Dashboard</button>
          </div>
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-8 py-12">
        {/* Success banner */}
        {showSuccess && (
          <div className="mb-8 p-4 rounded-lg bg-tertiary/10 border border-tertiary/20 flex items-center gap-3">
            <span className="material-symbols-outlined text-tertiary">check_circle</span>
            <p className="text-sm text-tertiary">Payment successful! Credits have been added to your account.</p>
            <button onClick={() => setShowSuccess(false)} className="ml-auto text-tertiary/60 hover:text-tertiary">
              <span className="material-symbols-outlined text-sm">close</span>
            </button>
          </div>
        )}

        <h1 className="text-3xl font-black font-headline mb-2">Plans & Billing</h1>
        <p className="text-zinc-500 text-sm mb-12">Subscribe for monthly credits — or top up anytime. A full cinematic site is 20 credits.</p>

        {/* Subscription plans (primary offer) */}
        <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-5 mb-6">
          {SUBSCRIPTION_PLANS.map(plan => {
            const isCurrent = currentPlan === plan.plan
            return (
              <div key={plan.id} className={`relative p-7 bg-surface-container-low border rounded-xl flex flex-col ${isCurrent ? 'border-emerald-500/40' : plan.popular ? 'border-tertiary/30' : 'border-outline-variant/10'}`}>
                {isCurrent ? (
                  <div className="absolute top-3 right-3 bg-emerald-500/15 text-emerald-400 text-[8px] font-black px-2 py-0.5 rounded uppercase">Current plan</div>
                ) : plan.popular ? (
                  <div className="absolute top-3 right-3 bg-tertiary text-on-tertiary text-[8px] font-black px-2 py-0.5 rounded uppercase">Most popular</div>
                ) : null}
                <h3 className="font-headline text-lg font-bold mb-1">{plan.name}</h3>
                <div className="flex items-baseline gap-1 mb-1">
                  <span className="text-4xl font-black">${plan.priceUsd}</span>
                  <span className="text-zinc-500 text-sm">/month</span>
                </div>
                <p className="text-sm font-semibold text-zinc-300 mb-6">{plan.creditsPerMonth} credits every month</p>
                <ul className="space-y-2.5 mb-8 text-[12px] text-zinc-400">
                  {plan.features.map(f => (
                    <li key={f} className="flex items-start gap-2">
                      <span className="material-symbols-outlined text-[13px] text-tertiary mt-0.5">check_circle</span>
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
                <button
                  onClick={() => subscribe(plan.id)}
                  disabled={loading !== null || isCurrent}
                  className={`mt-auto w-full py-3 rounded-lg font-bold text-sm active:scale-95 transition-all disabled:opacity-50 ${
                    plan.popular && !isCurrent
                      ? 'bg-tertiary text-on-tertiary'
                      : 'bg-surface-container-high text-zinc-200 border border-outline-variant/10 hover:bg-surface-container-highest'
                  }`}
                >
                  {isCurrent ? (renewsAt ? `Renews ${new Date(renewsAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : 'Active') : loading === plan.id ? 'Redirecting...' : 'Subscribe'}
                </button>
              </div>
            )
          })}
        </div>
        <p className="text-zinc-600 text-[11px] mb-16">Spend credits however you like — build sites (20 credits each) or edit endlessly. Cancel anytime; unused credits are yours to spend. Every plan generates at full quality: native 1080p, 3D depth, multi-page.</p>

        {/* Credit packs (top-ups) */}
        <h2 className="text-lg font-bold font-headline mb-6">Top-ups</h2>
        <div className="grid md:grid-cols-3 gap-6 mb-16">
          {CREDIT_PACKS.map(pack => (
            <div key={pack.id} className={`relative p-8 bg-surface-container-low border rounded-xl flex flex-col ${pack.popular ? 'border-tertiary/30' : 'border-outline-variant/10'}`}>
              {pack.popular && (
                <div className="absolute top-3 right-3 bg-tertiary text-on-tertiary text-[8px] font-black px-2 py-0.5 rounded uppercase">Best Value</div>
              )}
              <h3 className="font-headline text-lg font-bold mb-1">{pack.name}</h3>
              <p className="text-zinc-500 text-xs mb-6">{pack.description}</p>
              <div className="flex items-baseline gap-1 mb-2">
                <span className="text-4xl font-black">{pack.credits}</span>
                <span className="text-zinc-500 text-sm">credits</span>
              </div>
              <p className="text-2xl font-bold mb-8">${pack.priceUsd}</p>
              <button
                onClick={() => buyPack(pack.id)}
                disabled={loading !== null}
                className={`mt-auto w-full py-3 rounded-lg font-bold text-sm active:scale-95 transition-all disabled:opacity-50 ${
                  pack.popular
                    ? 'bg-tertiary text-on-tertiary'
                    : 'bg-surface-container-high text-zinc-200 border border-outline-variant/10 hover:bg-surface-container-highest'
                }`}
              >
                {loading === pack.id ? 'Redirecting...' : 'Buy Credits'}
              </button>
            </div>
          ))}
        </div>

        {/* Credit costs reference */}
        <div className="mb-16">
          <h2 className="text-lg font-bold font-headline mb-6">Credit Usage</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {CREDIT_USAGE.map(item => (
              <div key={item.action} className="p-4 bg-surface-container rounded-lg border border-outline-variant/5">
                <span className="material-symbols-outlined text-zinc-500 text-lg mb-2 block">{item.icon}</span>
                <p className="text-xs text-zinc-400 mb-1">{item.action}</p>
                <p className="text-lg font-bold">{item.cost} <span className="text-zinc-500 text-xs">credits</span></p>
              </div>
            ))}
          </div>
        </div>

        {/* Refer friends */}
        {referralCode && (
          <div className="mb-16">
            <h2 className="text-lg font-bold font-headline mb-2">Refer friends</h2>
            <p className="text-zinc-500 text-sm mb-4">Share your link — you and your friend each get {REFERRAL_BONUS} credits when they sign up.</p>
            <div className="flex items-center gap-2 max-w-xl">
              <input
                readOnly
                value={`${typeof window !== 'undefined' ? window.location.origin : ''}/signup?ref=${referralCode}`}
                onFocus={e => e.currentTarget.select()}
                className="flex-1 bg-surface-container-lowest border border-outline-variant/10 rounded-lg px-4 py-3 text-sm text-zinc-300 font-mono"
              />
              <button
                onClick={() => {
                  navigator.clipboard.writeText(`${window.location.origin}/signup?ref=${referralCode}`)
                    .then(() => { setRefCopied(true); setTimeout(() => setRefCopied(false), 2000) })
                    .catch(() => {})
                }}
                className="px-4 py-3 rounded-lg text-sm font-bold bg-tertiary text-on-tertiary active:scale-95 transition-all whitespace-nowrap"
              >
                {refCopied ? '✓ Copied' : 'Copy link'}
              </button>
            </div>
          </div>
        )}

        {/* Transaction History */}
        <div>
          <h2 className="text-lg font-bold font-headline mb-6">Transaction History</h2>
          {transactions.length === 0 ? (
            <p className="text-zinc-500 text-sm">No transactions yet.</p>
          ) : (
            <div className="border border-outline-variant/5 rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-surface-container">
                    <th className="text-left px-4 py-3 text-[10px] uppercase tracking-wider text-zinc-500 font-bold">Date</th>
                    <th className="text-left px-4 py-3 text-[10px] uppercase tracking-wider text-zinc-500 font-bold">Action</th>
                    <th className="text-left px-4 py-3 text-[10px] uppercase tracking-wider text-zinc-500 font-bold">Site</th>
                    <th className="text-right px-4 py-3 text-[10px] uppercase tracking-wider text-zinc-500 font-bold">Credits</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/5">
                  {transactions.map(tx => (
                    <tr key={tx.id} className="hover:bg-surface-container/50">
                      <td className="px-4 py-3 text-zinc-400">{new Date(tx.created_at).toLocaleDateString()}</td>
                      <td className="px-4 py-3 text-zinc-300 capitalize">{tx.action.replace(/[:-]/g, ' ')}</td>
                      <td className="px-4 py-3">
                        {tx.project_id ? (
                          <a href={`/studio?p=${tx.project_id}`} className="text-zinc-400 hover:text-zinc-200 hover:underline">
                            {projectNames[tx.project_id] ?? tx.project_id.slice(0, 8)}
                          </a>
                        ) : (
                          <span className="text-zinc-600">—</span>
                        )}
                      </td>
                      <td className={`px-4 py-3 text-right font-bold ${tx.amount > 0 ? 'text-green-400' : 'text-zinc-400'}`}>
                        {tx.amount > 0 ? '+' : ''}{tx.amount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {txHasMore && (
                <button
                  onClick={() => loadTransactions(transactions.length)}
                  disabled={txLoadingMore}
                  className="w-full py-3 text-[12px] font-medium text-zinc-400 hover:text-zinc-200 hover:bg-surface-container/50 transition-colors disabled:opacity-50"
                  style={{ borderTop: '1px solid rgba(67,70,86,0.15)' }}
                >
                  {txLoadingMore ? 'Loading…' : 'Load more'}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
