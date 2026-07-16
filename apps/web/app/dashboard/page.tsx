'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { identifyUser, resetUser, track } from '@/lib/posthog'

type ProjectRow = {
  id: string
  status: string
  spec: { brandName?: string; headline?: string; tagline?: string } | null
  style_preset_id: string | null
  created_at: string
  published_url: string | null
  slug: string | null
  assets: { keyframeStart?: { filename?: string; url?: string } } | null
}

type SortKey = 'newest' | 'oldest' | 'alpha'

const WELCOME_KEY = 'zlevel-welcome-v1'
const WELCOME_STEPS = [
  {
    title: 'Welcome to Z-Level',
    body: 'You describe a brand. Z-Level generates cinematic keyframes with Imagen, a Veo video between them, then extracts frames into a scroll-driven 3D website you can publish.',
    cta: 'How does it work?',
  },
  {
    title: 'See it before you pay',
    body: 'You review the plan first — brand, headline, sections, palette — completely free. Then you approve the cinematic keyframes, and only then does the paid build run. Credits spend only when you approve, never on a blind one-shot.',
    cta: 'And then?',
  },
  {
    title: 'Edit, then ship',
    body: 'Chat to refine, or click any section for inline visual edits. One-click publish to {your-name}.zlevel.app, connect a custom domain, or push the whole Next.js project to GitHub.',
    cta: 'Got it — let\'s start',
  },
]

const STATUS_FILTERS = [
  { key: 'all',      label: 'All' },
  { key: 'complete', label: 'Ready' },
  { key: 'editing',  label: 'Editing' },
  { key: 'failed',   label: 'Failed' },
] as const

type StatusFilter = typeof STATUS_FILTERS[number]['key']

export default function DashboardPage() {
  const router = useRouter()
  const supabase = createClient()
  const [projects, setProjects] = useState<ProjectRow[]>([])
  const [user, setUser] = useState<{ id: string; email?: string; user_metadata?: { full_name?: string } } | null>(null)
  const [credits, setCredits] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SortKey>('newest')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [menuOpenFor, setMenuOpenFor] = useState<string | null>(null)
  const [copiedFor, setCopiedFor] = useState<string | null>(null)
  const [welcomeStep, setWelcomeStep] = useState<number | null>(null)

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      setUser(user as typeof user)
      if (!user) { router.push('/login'); return }

      const { data } = await supabase
        .from('projects')
        .select('id, status, spec, style_preset_id, created_at, published_url, slug, assets')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })

      setProjects((data as ProjectRow[] | null) ?? [])

      identifyUser(user.id, user.email)
      track('dashboard.viewed', { projectCount: data?.length ?? 0 })

      // Fire-and-forget welcome email on first /dashboard load. The endpoint
      // is idempotent server-side (UPDATE WHERE welcomed_at IS NULL) so this
      // is safe even if the user opens multiple tabs.
      fetch('/api/account/welcome', { method: 'POST' }).catch(() => {})

      const { data: profile } = await supabase
        .from('profiles')
        .select('credits')
        .eq('id', user.id)
        .single()
      setCredits(profile?.credits ?? 0)
      setLoading(false)
    }
    load()
    // intentionally onMount only — manual refresh is fine for this surface.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Outside-click closes any open card menu.
  useEffect(() => {
    if (!menuOpenFor) return
    const close = () => setMenuOpenFor(null)
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [menuOpenFor])

  // First-visit onboarding — only shows when the user has no projects yet
  // AND we haven't already marked them onboarded in this browser.
  useEffect(() => {
    if (loading) return
    if (typeof window === 'undefined') return
    if (projects.length > 0) return
    if (window.localStorage.getItem(WELCOME_KEY)) return
    setWelcomeStep(0)
  }, [loading, projects.length])

  const dismissWelcome = () => {
    if (typeof window !== 'undefined') window.localStorage.setItem(WELCOME_KEY, '1')
    setWelcomeStep(null)
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    let rows = projects
    if (statusFilter !== 'all') {
      rows = rows.filter(p => statusFilter === 'editing'
        ? (p.status === 'editing' || p.status === 'complete' && false) // 'Editing' filter shows only mid-edit
        : p.status === statusFilter)
    }
    if (q) {
      rows = rows.filter(p =>
        (p.spec?.brandName?.toLowerCase().includes(q)) ||
        (p.spec?.headline?.toLowerCase().includes(q)) ||
        (p.id.toLowerCase().includes(q)),
      )
    }
    const sorted = [...rows]
    sorted.sort((a, b) => {
      if (sort === 'alpha') {
        const an = (a.spec?.brandName || 'untitled').toLowerCase()
        const bn = (b.spec?.brandName || 'untitled').toLowerCase()
        return an.localeCompare(bn)
      }
      const at = +new Date(a.created_at)
      const bt = +new Date(b.created_at)
      return sort === 'oldest' ? at - bt : bt - at
    })
    return sorted
  }, [projects, query, sort, statusFilter])

  const thumbnailFor = (p: ProjectRow): string | null => {
    const raw = p.assets?.keyframeStart?.filename
    if (!raw) return null
    // Keyframes live under the project's `frames/` dir — the same path the
    // studio and editor use to load them. The stored filename is bare
    // (e.g. "keyframe-start-0.jpg"), so prepend `frames/`. Without it the
    // asset route reads from the project root and 404s → blank preview.
    const filename = raw.split('/').pop()
    return `/api/project/${p.id}/asset/frames/${filename}`
  }

  // Duplicate = fork your own project's brief into a fresh plan-preview build.
  const handleDuplicate = async (id: string) => {
    setMenuOpenFor(null)
    try {
      const r = await fetch(`/api/project/${id}/fork`, { method: 'POST' })
      if (r.status === 401) { router.push('/login'); return }
      const d = await r.json().catch(() => ({}))
      if (d.code === 'INSUFFICIENT_CREDITS') { router.push('/billing'); return }
      if (d.projectId) router.push(d.redirectUrl || `/studio?p=${d.projectId}`)
    } catch { /* surfaced via redirect or no-op */ }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this project? This cannot be undone.')) return
    setMenuOpenFor(null)
    // Service-role route (client deletes are denied by RLS) + storage cleanup.
    const r = await fetch(`/api/project/${id}`, { method: 'DELETE' })
    if (r.ok) setProjects(prev => prev.filter(p => p.id !== id))
  }

  const handleCopyUrl = async (url: string, id: string) => {
    try {
      await navigator.clipboard.writeText(url)
      setCopiedFor(id)
      setTimeout(() => setCopiedFor(curr => curr === id ? null : curr), 1500)
    } catch { /* permission denied — ignore */ }
    setMenuOpenFor(null)
  }

  const handleSignOut = async () => {
    track('signout')
    resetUser()
    await supabase.auth.signOut()
    router.push('/')
  }

  return (
    <div className="min-h-screen" style={{ background: '#131314' }}>
      {/* ═══ NAV ═══ */}
      <header className="flex items-center justify-between px-8 py-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
        <a href="/" className="text-xl font-black tracking-tighter font-headline">Z-Level</a>
        <div className="flex items-center gap-4">
          <a href="/billing" className="flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-white/[0.04] transition-colors" style={{ border: '1px solid rgba(255,255,255,0.08)' }}>
            <span className="material-symbols-outlined text-tertiary text-sm">token</span>
            <span className="text-sm font-bold text-zinc-200">{credits ?? '...'}</span>
            <span className="text-[9px] text-zinc-500 uppercase">credits</span>
          </a>
          <a href="/" className="magnetic-btn bg-gradient-to-br from-primary to-primary-container px-5 py-2 rounded text-on-primary font-bold text-sm active:scale-95 transition-all">
            New Project
          </a>
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-surface-container-high flex items-center justify-center text-xs font-bold">
              {user?.user_metadata?.full_name?.[0] || user?.email?.[0]?.toUpperCase() || '?'}
            </div>
            <a href="/account" className="text-zinc-500 text-xs hover:text-white transition-colors">Account</a>
            <button onClick={handleSignOut} className="text-zinc-500 text-xs hover:text-white transition-colors">Sign Out</button>
          </div>
        </div>
      </header>

      {/* ═══ TOOLBAR ═══ */}
      <div className="max-w-7xl mx-auto px-8 pt-12">
        <div className="flex items-end justify-between flex-wrap gap-4 mb-6">
          <div>
            <h1 className="font-headline text-3xl font-black tracking-tight mb-1">Your Projects</h1>
            <p className="text-zinc-500 text-sm">{filtered.length} of {projects.length} project{projects.length !== 1 ? 's' : ''}</p>
          </div>
          <div className="flex items-center gap-3">
            {/* Search */}
            <div className="relative">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'rgba(255,255,255,0.3)' }}>
                <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
              </svg>
              <input
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Search by name…"
                className="pl-9 pr-3 py-2 rounded-lg text-[11px] w-64 focus:outline-none"
                style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', color: '#fff' }}
              />
            </div>
            {/* Sort */}
            <select value={sort} onChange={e => setSort(e.target.value as SortKey)} className="px-3 py-2 rounded-lg text-[11px] focus:outline-none cursor-pointer" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', color: '#fff' }}>
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="alpha">A → Z</option>
            </select>
          </div>
        </div>

        {/* Status filter pills */}
        <div className="flex gap-1 mb-8">
          {STATUS_FILTERS.map(f => {
            const count = f.key === 'all' ? projects.length : projects.filter(p => p.status === f.key).length
            const active = statusFilter === f.key
            return (
              <button key={f.key} onClick={() => setStatusFilter(f.key)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[10px] font-medium transition-colors"
                style={{
                  background: active ? 'rgba(255,255,255,0.08)' : 'transparent',
                  color: active ? '#fff' : 'rgba(255,255,255,0.4)',
                  border: '1px solid ' + (active ? 'rgba(255,255,255,0.12)' : 'transparent'),
                }}
              >
                {f.label}
                <span className="text-[9px]" style={{ color: 'rgba(255,255,255,0.3)' }}>{count}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* ═══ CONTENT ═══ */}
      <div className="max-w-7xl mx-auto px-8 pb-16">
        {loading ? (
          <div className="flex justify-center py-20">
            <div className="w-6 h-6 border-2 border-tertiary border-t-transparent rounded-full animate-spin" />
          </div>
        ) : projects.length === 0 ? (
          <EmptyState />
        ) : filtered.length === 0 ? (
          <div className="text-center py-20">
            <p className="text-sm" style={{ color: 'rgba(255,255,255,0.4)' }}>
              No matches. <button onClick={() => { setQuery(''); setStatusFilter('all') }} className="underline">Clear filters.</button>
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map(p => (
              <ProjectCard
                key={p.id}
                project={p}
                thumbnail={thumbnailFor(p)}
                menuOpen={menuOpenFor === p.id}
                copied={copiedFor === p.id}
                onOpen={() => router.push(`/studio?p=${p.id}`)}
                onMenuToggle={e => { e.stopPropagation(); setMenuOpenFor(curr => curr === p.id ? null : p.id) }}
                onDelete={() => handleDelete(p.id)}
                onCopyUrl={() => p.published_url && handleCopyUrl(p.published_url, p.id)}
                onDuplicate={() => handleDuplicate(p.id)}
              />
            ))}
          </div>
        )}
      </div>

      {/* ═══ FIRST-VISIT ONBOARDING ═══ */}
      {welcomeStep !== null && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6" style={{ background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(8px)' }}>
          <div className="w-full max-w-md rounded-2xl p-7" style={{ background: '#0a0a0a', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0px 24px 48px rgba(0,0,0,0.5)' }}>
            <div className="flex items-center gap-1.5 mb-4">
              {WELCOME_STEPS.map((_, i) => (
                <div key={i} className="h-1 flex-1 rounded-full" style={{ background: i <= welcomeStep ? 'var(--gold)' : 'rgba(255,255,255,0.1)' }} />
              ))}
            </div>
            <h2 className="text-[16px] font-semibold mb-2" style={{ fontFamily: 'var(--font-display)' }}>{WELCOME_STEPS[welcomeStep].title}</h2>
            <p className="text-[12px] leading-relaxed mb-6" style={{ color: 'rgba(255,255,255,0.6)' }}>{WELCOME_STEPS[welcomeStep].body}</p>
            <div className="flex items-center justify-between">
              <button onClick={dismissWelcome} className="text-[10px] hover:underline" style={{ color: 'rgba(255,255,255,0.35)' }}>Skip</button>
              <button
                onClick={() => welcomeStep < WELCOME_STEPS.length - 1 ? setWelcomeStep(welcomeStep + 1) : dismissWelcome()}
                className="py-2.5 px-5 rounded-lg text-[11px] font-semibold transition-colors"
                style={{ background: '#fff', color: '#000' }}
              >
                {WELCOME_STEPS[welcomeStep].cta}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function EmptyState() {
  return (
    <div className="text-center py-20 max-w-md mx-auto">
      <div className="w-16 h-16 rounded-2xl bg-surface-container flex items-center justify-center mx-auto mb-6">
        <span className="material-symbols-outlined text-3xl text-zinc-600">add_circle</span>
      </div>
      <h3 className="font-headline text-xl font-bold mb-2">No projects yet</h3>
      <p className="text-zinc-500 text-sm mb-8">
        Describe what you want — Z-Level generates cinematic keyframes, a Veo video, and a scroll-driven 3D site you can publish to a free subdomain.
      </p>
      <a href="/" className="inline-block bg-gradient-to-br from-primary to-primary-container px-8 py-3 rounded-lg text-on-primary font-bold text-sm active:scale-95 transition-all">
        Start your first project
      </a>
    </div>
  )
}

function ProjectCard({ project: p, thumbnail, menuOpen, copied, onOpen, onMenuToggle, onDelete, onCopyUrl, onDuplicate }: {
  project: ProjectRow
  thumbnail: string | null
  menuOpen: boolean
  copied: boolean
  onOpen: () => void
  onMenuToggle: (e: React.MouseEvent) => void
  onDelete: () => void
  onCopyUrl: () => void
  onDuplicate: () => void
}) {
  return (
    <div className="bg-surface-container rounded-xl overflow-hidden transition-all group cursor-pointer hover:-translate-y-0.5"
         style={{ border: '1px solid rgba(255,255,255,0.05)' }}
         onClick={onOpen}>
      {/* Thumbnail */}
      <div className="aspect-video bg-surface-container-low relative overflow-hidden">
        {thumbnail ? (
          <img
            src={thumbnail}
            alt=""
            className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none' }}
          />
        ) : null}
        {/* Fallback / overlay letter */}
        {!thumbnail && (
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="font-headline text-2xl font-black text-zinc-700">{(p.spec?.brandName || p.id)?.[0]?.toUpperCase()}</span>
          </div>
        )}
        {/* Top-right: status + menu */}
        <div className="absolute top-3 right-3 flex items-center gap-2">
          <span className={`text-[9px] font-bold uppercase tracking-widest px-2 py-1 rounded backdrop-blur ${
            p.status === 'complete' ? 'bg-tertiary/30 text-tertiary' :
            p.status === 'failed'   ? 'bg-red-500/30 text-red-300' :
                                      'bg-primary/30 text-primary'
          }`}>
            {p.status === 'complete' ? 'Ready' : p.status === 'failed' ? 'Failed' : 'Building'}
          </span>
          <div className="relative" onClick={e => e.stopPropagation()}>
            <button onClick={onMenuToggle} className="w-6 h-6 rounded-md flex items-center justify-center backdrop-blur transition-colors hover:bg-white/10" style={{ background: 'rgba(0,0,0,0.5)', color: '#fff' }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="12" cy="19" r="1.5"/></svg>
            </button>
            {menuOpen && (
              <div className="absolute right-0 top-full mt-1 w-48 rounded-lg z-20 overflow-hidden" style={{ background: '#0a0a0a', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0px 12px 24px rgba(0,0,0,0.5)' }}>
                <a href={`/api/export/${p.id}?format=static`} className="block px-3 py-2 text-[11px] hover:bg-white/[0.04]" onClick={e => e.stopPropagation()}>
                  Download static
                </a>
                <a href={`/api/export/${p.id}?format=nextjs`} className="block px-3 py-2 text-[11px] hover:bg-white/[0.04]" onClick={e => e.stopPropagation()}>
                  Download Next.js
                </a>
                <button onClick={(e) => { e.stopPropagation(); onDuplicate() }} className="block w-full text-left px-3 py-2 text-[11px] hover:bg-white/[0.04]">
                  Duplicate
                </button>
                {p.published_url && (
                  <>
                    <button onClick={(e) => { e.stopPropagation(); onCopyUrl() }} className="block w-full text-left px-3 py-2 text-[11px] hover:bg-white/[0.04]">
                      {copied ? '✓ Copied' : 'Copy live URL'}
                    </button>
                    <a href={p.published_url} target="_blank" rel="noreferrer" className="block px-3 py-2 text-[11px] hover:bg-white/[0.04]" onClick={e => e.stopPropagation()}>
                      Open live site ↗
                    </a>
                  </>
                )}
                <button onClick={(e) => { e.stopPropagation(); onDelete() }} className="block w-full text-left px-3 py-2 text-[11px] text-red-400 hover:bg-red-500/10" style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                  Delete
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      {/* Info */}
      <div className="p-5">
        <h3 className="font-bold text-sm mb-1 truncate">{p.spec?.brandName || 'Untitled Project'}</h3>
        <p className="text-zinc-500 text-xs mb-4 truncate">
          {p.spec?.headline ?? p.spec?.tagline ?? new Date(p.created_at).toLocaleDateString()}
        </p>
        <div className="flex items-center gap-2">
          <button onClick={(e) => { e.stopPropagation(); onOpen() }}
            className="flex-1 py-2 rounded-lg bg-surface-container-high text-xs font-bold text-center hover:bg-surface-container-highest transition-colors">
            {p.status === 'complete' ? 'Edit' : 'Open'}
          </button>
          {p.published_url && (
            <a href={p.published_url} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()}
              className="py-2 px-3 rounded-lg bg-tertiary/10 text-tertiary text-xs font-bold hover:bg-tertiary/20 transition-colors">
              Live ↗
            </a>
          )}
        </div>
      </div>
    </div>
  )
}
