'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { getEntitlements } from '@/lib/entitlements'

export default function AccountPage() {
  const router = useRouter()
  const supabase = createClient()
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [plan, setPlan] = useState<string>('free')
  const [credits, setCredits] = useState<number | null>(null)
  const [github, setGithub] = useState<{ connected: boolean; username?: string } | null>(null)
  const [savingName, setSavingName] = useState(false)
  const [nameSaved, setNameSaved] = useState(false)
  const [pw, setPw] = useState('')
  const [pwMsg, setPwMsg] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/login'); return }
      setEmail(user.email ?? '')
      setName((user.user_metadata?.full_name as string) ?? '')
      const { data: profile } = await supabase.from('profiles').select('credits, plan').eq('id', user.id).single()
      setCredits(profile?.credits ?? 0)
      setPlan((profile as { plan?: string } | null)?.plan ?? 'free')
      fetch('/api/github/me').then(r => r.json()).then(setGithub).catch(() => {})
    })()
  }, []) // eslint-disable-line

  const saveName = async () => {
    setSavingName(true)
    await supabase.auth.updateUser({ data: { full_name: name } })
    setSavingName(false); setNameSaved(true); setTimeout(() => setNameSaved(false), 2000)
  }
  const changePw = async () => {
    if (pw.length < 6) { setPwMsg('Min 6 characters'); return }
    const { error } = await supabase.auth.updateUser({ password: pw })
    setPwMsg(error ? error.message : '✓ Password updated'); setPw('')
  }
  const deleteAccount = async () => {
    if (!confirm('Delete your account and every site you made? This cannot be undone.')) return
    setBusy(true)
    const r = await fetch('/api/account/delete', { method: 'POST' })
    if (r.ok) { await supabase.auth.signOut(); router.push('/') } else { setBusy(false); alert('Delete failed — please try again.') }
  }

  const ent = getEntitlements(plan)
  const unlocks = [
    { label: 'Remove “Made with Z-Level” badge', on: ent.removeBranding },
    { label: 'Export code (ZIP / Next.js) + GitHub', on: ent.canExport },
    { label: 'Custom domain', on: ent.customDomain },
  ]

  const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
    <section className="mb-10">
      <h2 className="text-sm font-bold uppercase tracking-[0.14em] text-zinc-500 mb-4">{title}</h2>
      <div className="rounded-xl p-6 bg-surface-container-low border border-outline-variant/10 space-y-4">{children}</div>
    </section>
  )
  const input = 'w-full bg-surface-container-lowest border border-outline-variant/10 rounded-lg px-4 py-3 text-sm text-on-surface focus:ring-1 focus:ring-tertiary placeholder:text-zinc-600'

  return (
    <div className="min-h-screen" style={{ background: '#131314' }}>
      <header className="border-b border-zinc-800/30">
        <div className="max-w-3xl mx-auto px-8 py-4 flex items-center justify-between">
          <a href="/dashboard" className="text-xl font-black tracking-tighter font-headline text-zinc-100">Z-Level</a>
          <button onClick={() => router.push('/dashboard')} className="text-zinc-400 hover:text-white text-sm">Dashboard</button>
        </div>
      </header>

      <div className="max-w-3xl mx-auto px-8 py-12">
        <h1 className="text-3xl font-black font-headline mb-10">Account</h1>

        <Section title="Plan">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-lg font-bold">{ent.label}{plan === 'free' ? '' : ' plan'}</p>
              <p className="text-zinc-500 text-sm">{credits ?? '…'} credits available</p>
            </div>
            <a href="/billing" className="px-4 py-2 rounded-lg text-sm font-bold bg-tertiary text-on-tertiary">{plan === 'free' ? 'Upgrade' : 'Manage'}</a>
          </div>
          <ul className="space-y-1.5 pt-2">
            {unlocks.map(u => (
              <li key={u.label} className="flex items-center gap-2 text-[13px]" style={{ color: u.on ? 'rgba(255,255,255,0.7)' : 'rgba(255,255,255,0.35)' }}>
                <span className="material-symbols-outlined text-[15px]" style={{ color: u.on ? '#4ade80' : 'rgba(255,255,255,0.25)' }}>{u.on ? 'check_circle' : 'lock'}</span>
                {u.label}
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Profile">
          <div>
            <label className="text-[11px] text-zinc-500 block mb-1.5">Email</label>
            <input readOnly value={email} className={`${input} opacity-60`} />
          </div>
          <div>
            <label className="text-[11px] text-zinc-500 block mb-1.5">Name</label>
            <div className="flex gap-2">
              <input value={name} onChange={e => setName(e.target.value)} className={input} placeholder="Your name" />
              <button onClick={saveName} disabled={savingName} className="px-4 rounded-lg text-sm font-semibold bg-surface-container-high border border-outline-variant/10 whitespace-nowrap disabled:opacity-50">{nameSaved ? '✓ Saved' : savingName ? 'Saving…' : 'Save'}</button>
            </div>
          </div>
        </Section>

        <Section title="Security">
          <label className="text-[11px] text-zinc-500 block mb-1.5">New password</label>
          <div className="flex gap-2">
            <input type="password" value={pw} onChange={e => setPw(e.target.value)} className={input} placeholder="Min 6 characters" />
            <button onClick={changePw} className="px-4 rounded-lg text-sm font-semibold bg-surface-container-high border border-outline-variant/10 whitespace-nowrap">Update</button>
          </div>
          {pwMsg && <p className="text-xs text-zinc-400">{pwMsg}</p>}
        </Section>

        <Section title="Connections">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">GitHub</p>
              <p className="text-zinc-500 text-xs">{github?.connected ? `Connected as ${github.username}` : 'Not connected'}</p>
            </div>
            {github?.connected
              ? <a href="/api/github/disconnect" className="text-zinc-400 hover:text-white text-sm">Disconnect</a>
              : <a href="/api/github/connect" className="text-tertiary text-sm font-semibold hover:underline">Connect</a>}
          </div>
        </Section>

        <Section title="Your data">
          <div className="flex items-center justify-between">
            <p className="text-sm text-zinc-400">Download everything we store about you (profile, projects, credit history).</p>
            <a href="/api/account/export" className="px-4 py-2 rounded-lg text-sm font-semibold bg-surface-container-high border border-outline-variant/10 whitespace-nowrap">Export</a>
          </div>
        </Section>

        <section className="mb-10">
          <h2 className="text-sm font-bold uppercase tracking-[0.14em] text-red-400/70 mb-4">Danger zone</h2>
          <div className="rounded-xl p-6 bg-red-500/[0.04] border border-red-500/20 flex items-center justify-between">
            <p className="text-sm text-zinc-400">Delete your account and all your sites. This can't be undone.</p>
            <button onClick={deleteAccount} disabled={busy} className="px-4 py-2 rounded-lg text-sm font-bold text-red-300 bg-red-500/10 border border-red-500/30 disabled:opacity-50 whitespace-nowrap">{busy ? 'Deleting…' : 'Delete account'}</button>
          </div>
        </section>
      </div>
    </div>
  )
}
