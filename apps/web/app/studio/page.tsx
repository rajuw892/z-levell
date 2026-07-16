'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { SCENE_BLEND_MODES, SCENE_LOOKS, applySceneLook, sceneEditorValues, type SceneEditorValues } from '@/lib/scene-editor'

/* ════════════════════════════════════════════════════════════════════
   Z-LEVEL STUDIO — the single surface. "Lovable for 3D websites".
   Chat builds & refines; everything the old /generate builder did now lives
   here: live preview, code, per-section content editing, add-section,
   version history + revert, publish, custom slug, custom domain, GitHub
   push, and download (static / Next.js). No "advanced mode".
   ════════════════════════════════════════════════════════════════════ */

const STARTERS: { icon: string; title: string; prompt: string }[] = [
  { icon: 'directions_car', title: 'Electric hypercar', prompt: 'A cinematic product-reveal site for an electric hypercar inside a vast concrete hall — dramatic single-source lighting, a slow dolly push, spec highlights, and a reserve-now CTA.' },
  { icon: 'diamond', title: 'Luxury perfume', prompt: 'A luxury niche perfume house — a sculptural glass flacon of deep amber fragrance on black stone, nocturnal and expensive, a Tom-Ford-style cinematic reveal with tasting notes and a shop CTA.' },
  { icon: 'auto_awesome', title: 'AI SaaS', prompt: 'A modern SaaS landing page for an AI analytics platform — a luminous gradient hero, a feature grid, a stats band, three-tier pricing, and a customer testimonial.' },
  { icon: 'spa', title: 'Wellness brand', prompt: 'An organic wellness brand — soft natural light, botanical textures, calm editorial typography, an ingredients story, and a gentle “start your ritual” CTA.' },
]

const TABS = ['Preview', 'Code'] as const
const RIGHT_TABS = ['Content', 'Scene', 'Motion', 'Deploy', 'Leads', 'Stats'] as const

type Lead = { id: string; name: string; email: string; message: string; page: string; read: boolean; created_at: string }
type SiteStats = {
  lifetime: number; last24: number; last7d: number; last30d: number
  uniques7d: number; uniques30d: number
  topReferrers: { key: string; count: number }[]
  topPages: { key: string; count: number }[]
  devices: { mobile: number; desktop: number }
  byDay: { date: string; views: number }[]
}

const PHASES = [
  { label: 'Plan', icon: 'description', statuses: ['idle', 'parsing', 'spec-ready'] },
  { label: 'Keyframes', icon: 'approval', statuses: ['generating-images', 'images-ready'] },
  { label: 'Motion', icon: 'movie', statuses: ['generating-video', 'video-ready', 'extracting-frames'] },
  { label: 'Site', icon: 'deployed_code', statuses: ['building-scene', 'generating-site', 'exporting'] },
  { label: 'Live', icon: 'check_circle', statuses: ['complete'] },
]
const phaseIdx = (s: string) => { const i = PHASES.findIndex(p => p.statuses.includes(s)); return i >= 0 ? i : 0 }

// spec.sections[].type → the HTML section id the editor targets + a label.
const SECTION_MAP: Record<string, { id: string; label: string }> = {
  hero: { id: 'hero', label: 'Hero' },
  features: { id: 'features', label: 'Features' }, 'features-grid': { id: 'features', label: 'Features' },
  showcase: { id: 'showcase', label: 'Showcase' },
  stats: { id: 'stats', label: 'Stats' }, 'stats-counter': { id: 'stats', label: 'Stats' },
  testimonials: { id: 'testimonials', label: 'Testimonial' }, 'testimonials-single': { id: 'testimonials', label: 'Testimonial' },
  pricing: { id: 'pricing', label: 'Pricing' },
  timeline: { id: 'timeline', label: 'Timeline' },
  cta: { id: 'cta', label: 'Call to action' }, 'cta-split': { id: 'cta', label: 'Call to action' },
  contact: { id: 'contact', label: 'Contact' }, 'contact-minimal': { id: 'contact', label: 'Contact' },
}

// Style presets for the instant re-theme switcher (id + swatch color).
const PRESETS = [
  { id: 'apex', name: 'Apex', color: '#0071e3' },
  { id: 'forge', name: 'Forge', color: '#e31e24' },
  { id: 'noir', name: 'Noir', color: '#d4a853' },
  { id: 'nebula', name: 'Nebula', color: '#06b6d4' },
  { id: 'chrome', name: 'Chrome', color: '#00d4ff' },
  { id: 'garden', name: 'Garden', color: '#4ade80' },
]

type Msg = { id: number; role: 'user' | 'assistant'; content: string; files?: string[] }
type Version = { id: string; message: string | null; created_at: string; fileCount: number }
type SectionFields = { headline: string; sub: string; label: string; cta: string; loading?: boolean }

export default function StudioPage() {
  const router = useRouter()
  const [tab, setTab] = useState<(typeof TABS)[number]>('Preview')
  const [rightTab, setRightTab] = useState<(typeof RIGHT_TABS)[number]>('Motion')
  const [input, setInput] = useState('')

  // leads inbox (forms sprint)
  const [leads, setLeads] = useState<Lead[] | null>(null)
  const [leadsUnread, setLeadsUnread] = useState(0)

  // site analytics (analytics sprint)
  const [stats, setStats] = useState<SiteStats | null>(null)

  // conversation
  const [messages, setMessages] = useState<Msg[]>([])
  const idRef = useRef(1)
  const chatEndRef = useRef<HTMLDivElement>(null)

  // generation
  const [projectId, setProjectId] = useState<string | null>(null)
  const [project, setProject] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [actionLoading, setActionLoading] = useState(false)
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selectingCandidate, setSelectingCandidate] = useState(false) // keyframe picker
  const [enhancing, setEnhancing] = useState(false)                   // prompt enhancer
  const [productImg, setProductImg] = useState<{ b64: string; mime: string; preview: string } | null>(null)
  const [rethemeing, setRethemeing] = useState<string | null>(null)   // re-theme in flight
  const fileRef = useRef<HTMLInputElement>(null)
  const [duration, setDuration] = useState<4 | 8 | 12>(8)
  const [motion, setMotion] = useState<'subtle' | 'dynamic' | 'dramatic'>('dynamic')
  const [sceneDraft, setSceneDraft] = useState<SceneEditorValues | null>(null)
  const [sceneSaving, setSceneSaving] = useState(false)
  const [device, setDevice] = useState<'desktop' | 'tablet' | 'mobile'>('desktop')
  const [inspectorOpen, setInspectorOpen] = useState(false) // collapsed by default → full preview
  const [previewKey, setPreviewKey] = useState(0)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const previewFrameRef = useRef<HTMLIFrameElement>(null)
  const notifiedRef = useRef<Set<string>>(new Set())

  // code viewer
  const [codeFile, setCodeFile] = useState<string>('index.html')

  // publish / deploy
  const [publishing, setPublishing] = useState(false)
  const [publishedUrl, setPublishedUrl] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [downloadOpen, setDownloadOpen] = useState(false)

  // history
  const [historyOpen, setHistoryOpen] = useState(false)
  const [versions, setVersions] = useState<Version[]>([])
  const [reverting, setReverting] = useState<string | null>(null)

  // section editor
  const [expandedSection, setExpandedSection] = useState<string | null>(null)
  const [sectionFields, setSectionFields] = useState<Record<string, SectionFields>>({})
  const [sectionSaving, setSectionSaving] = useState<string | null>(null)
  const [addSectionOpen, setAddSectionOpen] = useState(false)
  const [sectionLibrary, setSectionLibrary] = useState<{ key: string; name: string; category: string; description: string }[]>([])
  const [addingSection, setAddingSection] = useState<string | null>(null)

  // slug + domain + github
  const [slugInput, setSlugInput] = useState('')
  const [slugStatus, setSlugStatus] = useState<{ checking?: boolean; available?: boolean; normalized?: string; previewUrl?: string; error?: string }>({})
  const [slugSaving, setSlugSaving] = useState(false)
  const [domainState, setDomainState] = useState<null | { domain: string | null; verified?: boolean; dns?: any }>(null)
  const [domainInput, setDomainInput] = useState('')
  const [domainSaving, setDomainSaving] = useState(false)
  const [domainVerifying, setDomainVerifying] = useState(false)
  const [domainMessage, setDomainMessage] = useState<string | null>(null)
  const [githubMe, setGithubMe] = useState<{ connected: boolean; configured: boolean; username?: string } | null>(null)
  const [pushRepoName, setPushRepoName] = useState('')
  const [pushPrivate, setPushPrivate] = useState(false)
  const [pushing, setPushing] = useState(false)
  const [pushedUrl, setPushedUrl] = useState<string | null>(null)
  const [pushError, setPushError] = useState<string | null>(null)

  const addMsg = (role: Msg['role'], content: string, files?: string[]) =>
    setMessages(m => [...m, { id: idRef.current++, role, content, files }])

  const refetch = useCallback(async () => {
    if (!projectId) return
    try { const r = await fetch(`/api/project/${projectId}`); if (r.ok) setProject(await r.json()) } catch { /* */ }
  }, [projectId])

  useEffect(() => {
    const p = new URLSearchParams(window.location.search).get('p')
    if (p) setProjectId(p)
  }, [])

  useEffect(() => {
    if (!projectId) return
    let active = true
    const tick = async () => {
      try {
        const r = await fetch(`/api/project/${projectId}`)
        if (r.status === 401) { router.push('/login'); return }
        if (!r.ok) return
        const d = await r.json()
        if (!active) return
        setProject(d)
        if (d.published_url) setPublishedUrl(d.published_url)
        if (d.status === 'complete' || d.status === 'failed') {
          if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null }
        }
      } catch { /* */ }
    }
    tick()
    pollRef.current = setInterval(tick, 1800)
    return () => { active = false; if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null } }
  }, [projectId, router])

  // derived
  const status: string | null = project?.status ?? (projectId ? 'idle' : null)
  const progress: number = project?.progress ?? 0
  const phase: string = project?.current_phase ?? 'Initializing'
  const assets = project?.assets as any
  const spec = project?.spec as any
  // Owner entitlements (from the project GET) — gate paid features in the UI.
  const ent = (project as any)?.entitlements as { canExport?: boolean; githubPush?: boolean; customDomain?: boolean; removeBranding?: boolean } | undefined
  const files: { path: string; content: string; type: string }[] = project?.website_code?.files ?? []
  const startFrame: string | undefined = assets?.keyframeStart?.filename
  const endFrame: string | undefined = assets?.keyframeEnd?.filename
  const candidates: any[] = assets?.keyframeCandidates ?? []
  const selectedIdx: number = assets?.selectedCandidateIndex ?? 0
  const currentPresetId: string = project?.style_preset_id ?? ''
  const sceneConfig = project?.scene_config as any
  const sceneConfigKey = JSON.stringify(sceneConfig ?? null)
  const brandName: string | undefined = spec?.brandName
  const isSpecReady = status === 'spec-ready'
  const isReady = status === 'images-ready'
  const isComplete = status === 'complete'
  const isFailed = status === 'failed'
  const isWorking = !!projectId && !isComplete && !isFailed && !isReady && !isSpecReady
  const busy = loading || actionLoading || editing || isWorking
  let savedSceneDraft: SceneEditorValues | null = null
  try { if (sceneConfig) savedSceneDraft = sceneEditorValues(sceneConfig) } catch { /* malformed legacy scene */ }
  const sceneDirty = !!sceneDraft && JSON.stringify(sceneDraft) !== JSON.stringify(savedSceneDraft)
  const activeSceneLook = sceneDraft
    ? SCENE_LOOKS.find(look => Object.entries(look.values).every(([key, value]) => sceneDraft?.[key as keyof SceneEditorValues] === value))?.id
    : undefined
  // Keyframe files reuse fixed names (keyframe-start.jpg / -end.jpg) and the
  // asset route caches for 1h, so after a regenerate the browser would show the
  // stale image at the identical URL. Bust the cache with the frames' byte
  // sizes — they change whenever new keyframes are generated.
  const frameVer = `${assets?.keyframeStart?.size ?? 0}-${assets?.keyframeEnd?.size ?? 0}`
  const assetUrl = (f: string) => `/api/project/${projectId}/asset/frames/${f}?v=${frameVer}`
  const curPhase = phaseIdx(status ?? 'idle')

  // A completed build has a real frame/depth scene. Keep the editor draft in
  // sync with saved settings, without resetting it on each polling response.
  useEffect(() => {
    if (!isComplete || !sceneConfig) { setSceneDraft(null); return }
    try { setSceneDraft(sceneEditorValues(sceneConfig)) } catch { setSceneDraft(null) }
  // JSON is deliberately used here: project polling returns new object
  // identities even when the persisted scene has not changed.
  }, [projectId, isComplete, sceneConfigKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // The generated page listens for this same-origin message. Creators can
  // therefore judge the grade and depth in context before saving a version.
  const previewSceneDraft = useCallback(() => {
    if (!sceneDraft || !previewFrameRef.current?.contentWindow) return
    previewFrameRef.current.contentWindow.postMessage(
      { type: 'zlevel:scene-preview', scene: sceneDraft },
      window.location.origin,
    )
  }, [sceneDraft])

  useEffect(() => { previewSceneDraft() }, [previewSceneDraft])

  const editableSections = (() => {
    const html = files.find(f => f.path === 'index.html')?.content || ''
    const labels: Record<string, string> = { hero: 'Hero', features: 'Features', showcase: 'Showcase', stats: 'Stats', testimonials: 'Testimonial', pricing: 'Pricing', timeline: 'Timeline', cta: 'Call to action', contact: 'Contact' }
    const seen = new Set<string>()
    const out: { id: string; label: string }[] = []
    const re = /<section[^>]*\bid="([a-z-]+)"/g
    let m: RegExpExecArray | null
    while ((m = re.exec(html)) !== null) { const id = m[1]; if (labels[id] && !seen.has(id)) { seen.add(id); out.push({ id, label: labels[id] }) } }
    if (!out.length) for (const s of (spec?.sections ?? [])) { const mm = SECTION_MAP[s.type]; if (mm && !seen.has(mm.id)) { seen.add(mm.id); out.push(mm) } }
    return out
  })()

  // announce transitions in chat
  useEffect(() => {
    if (!projectId || !status) return
    const key = `${projectId}:${status}`
    if (notifiedRef.current.has(key)) return
    if (isSpecReady) { notifiedRef.current.add(key); addMsg('assistant', 'Here’s the plan for your site — review it above. Approve to generate the keyframes (this uses credits), or tell me what to change and I’ll revise the plan for free.') }
    else if (isReady) { notifiedRef.current.add(key); addMsg('assistant', 'Your keyframes are ready — approve them to animate, or tell me what to change and I’ll regenerate.') }
    else if (isComplete) { notifiedRef.current.add(key); setPreviewKey(k => k + 1); addMsg('assistant', `✨ ${brandName || 'Your 3D site'} is live. Refine it by chatting, or use the panels for content, code, and deploy.`) }
    else if (isFailed) { notifiedRef.current.add(key); addMsg('assistant', 'That build failed and your credits were refunded. Want to try again?') }
  }, [projectId, status, isSpecReady, isReady, isComplete, isFailed, brandName])

  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages.length, editing, isWorking])

  // Auto-open the inspector at the approval gate (duration/motion controls matter there).
  useEffect(() => { if (isReady) setInspectorOpen(true); if (status && status !== 'idle' && rightTab === 'Content' && !isComplete) setRightTab('Motion') }, [isReady]) // eslint-disable-line

  // GitHub OAuth round-trip toast
  useEffect(() => {
    const u = new URL(window.location.href)
    const connected = u.searchParams.get('gh_connected'); const err = u.searchParams.get('gh_error')
    if (connected || err) {
      u.searchParams.delete('gh_connected'); u.searchParams.delete('gh_error')
      window.history.replaceState({}, '', u.toString())
      setRightTab('Deploy')
      if (connected) setGithubMe({ connected: true, configured: true, username: connected })
      if (err) setPushError(`GitHub connect failed: ${err}`)
    }
  }, [])

  // debounced slug check
  useEffect(() => {
    if (rightTab !== 'Deploy' || !slugInput.trim()) { setSlugStatus({}); return }
    const t = setTimeout(async () => {
      setSlugStatus(s => ({ ...s, checking: true }))
      try {
        const res = await fetch(`/api/project/${projectId}/slug?slug=${encodeURIComponent(slugInput)}`)
        const d = await res.json()
        setSlugStatus({ checking: false, available: d.available, normalized: d.normalized, previewUrl: d.previewUrl, error: d.reason })
      } catch { setSlugStatus({ checking: false, error: 'check failed' }) }
    }, 350)
    return () => clearTimeout(t)
  }, [slugInput, rightTab, projectId])

  // load domain + github state when Deploy tab opens
  useEffect(() => {
    if (rightTab !== 'Deploy' || !projectId || !isComplete) return
    if (domainState === null) {
      fetch(`/api/project/${projectId}/domain`).then(r => r.ok ? r.json() : { domain: null }).then(d => { setDomainState(d); setDomainInput(d.domain ?? '') }).catch(() => setDomainState({ domain: null }))
    }
    if (githubMe === null) {
      fetch('/api/github/me').then(r => r.json()).then(d => { setGithubMe(d); if (d.connected) setPushRepoName((brandName || 'site').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'zlevel-site') }).catch(() => {})
    }
    if (!slugInput) setSlugInput(project?.slug ?? (brandName || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''))
  }, [rightTab, projectId, isComplete]) // eslint-disable-line

  // Leads: unread badge once the site is live + full list when the tab opens
  // (opening the tab marks everything read).
  useEffect(() => {
    if (!projectId || !isComplete) return
    fetch(`/api/project/${projectId}/leads`).then(r => (r.ok ? r.json() : null)).then(d => {
      if (!d) return
      setLeadsUnread(d.unread ?? 0)
      if (rightTab === 'Leads') {
        setLeads(d.leads ?? [])
        if ((d.unread ?? 0) > 0) {
          fetch(`/api/project/${projectId}/leads`, {
            method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ markAllRead: true }),
          }).then(() => setLeadsUnread(0)).catch(() => {})
        }
      }
    }).catch(() => {})
  }, [projectId, isComplete, rightTab])

  // Site analytics: fetch fresh each time the Stats tab opens.
  useEffect(() => {
    if (rightTab !== 'Stats' || !projectId || !isComplete) return
    fetch(`/api/project/${projectId}/analytics`).then(r => (r.ok ? r.json() : null)).then(d => { if (d) setStats(d) }).catch(() => {})
  }, [rightTab, projectId, isComplete])

  // ── build & edit ──
  const startBuild = async (text: string) => {
    setLoading(true); setError(null); notifiedRef.current = new Set()
    try {
      const r = await fetch('/api/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: text, productImageBase64: productImg?.b64, productImageMimeType: productImg?.mime }) })
      const d = await r.json()
      if (d.projectId) { setProject(null); setProjectId(d.projectId); setProductImg(null); window.history.replaceState(null, '', `/studio?p=${d.projectId}`); setTab('Preview'); return }
      if (d.code === 'INSUFFICIENT_CREDITS') { addMsg('assistant', 'You’re out of credits — top up to keep building.'); router.push('/billing'); return }
      if (r.status === 401) { router.push('/login'); return }
      addMsg('assistant', d.error || 'Could not start the build.')
    } catch (e) { addMsg('assistant', 'Network error starting the build.'); setError(String(e)) }
    finally { setLoading(false) }
  }

  const sendEdit = async (text: string) => {
    if (!projectId) return
    setEditing(true); setError(null)
    try {
      const r = await fetch(`/api/project/${projectId}/edit`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: text }) })
      const d = await r.json()
      if (r.status === 401) { router.push('/login'); return }
      if (d.code === 'INSUFFICIENT_CREDITS') { addMsg('assistant', 'You’re out of credits — top up to keep editing.'); router.push('/billing'); return }
      if (d.error) { addMsg('assistant', `I hit an error: ${d.error}`); return }
      addMsg('assistant', d.reply || 'Done.', d.filesChanged?.length ? d.filesChanged : undefined)
      setPreviewKey(k => k + 1); refetch()
    } catch (e) { addMsg('assistant', 'Network error applying the change.'); setError(String(e)) }
    finally { setEditing(false) }
  }

  const send = () => {
    const text = input.trim()
    if (!text || loading || editing || isWorking || actionLoading) return
    setInput(''); addMsg('user', text)
    if (!projectId || isFailed) startBuild(text)
    else if (isSpecReady) act('regenerate-spec', text) // at the plan gate, chat = revise the plan (free)
    else if (isReady) act('regenerate-image', text)   // at the keyframe gate, chat = guided regenerate
    else if (isComplete) sendEdit(text)
  }

  const act = async (action: 'approve-spec' | 'regenerate-spec' | 'approve-image' | 'regenerate-image', tweakNote?: string) => {
    if (!projectId || actionLoading) return
    setActionLoading(true); setError(null)
    try {
      const extra = action === 'approve-image' ? { duration, motion } : (tweakNote ? { tweakNote } : {})
      const r = await fetch(`/api/project/${projectId}/action`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...extra }) })
      const d = await r.json()
      if (r.status === 401) { router.push('/login'); return }
      if (d.code === 'INSUFFICIENT_CREDITS') { router.push('/billing'); return }
      if (d.next) {
        const msg =
          action === 'approve-image' ? `Animating your keyframes with Veo (${duration}s, ${motion}).`
          : action === 'approve-spec' ? 'Plan approved — generating your cinematic keyframes…'
          : action === 'regenerate-spec' ? (tweakNote ? `Revising the plan: “${tweakNote}”…` : 'Regenerating the plan…')
          : tweakNote ? `Regenerating with your change: “${tweakNote}”…` : 'Regenerating fresh keyframes…'
        addMsg('assistant', msg)
        const opt =
          action === 'approve-image' ? { progress: 38, phase: 'Animating keyframes' }
          : action === 'approve-spec' ? { progress: 16, phase: 'Generating keyframes' }
          : action === 'regenerate-spec' ? { progress: 6, phase: 'Revising the plan' }
          : { progress: 8, phase: 'Regenerating keyframes' }
        setProject((p: any) => p ? { ...p, status: d.next, progress: opt.progress, current_phase: opt.phase } : p)
        if (!pollRef.current) pollRef.current = setInterval(refetch, 1800)
      } else if (d.error) setError(d.error)
    } catch (e) { setError(String(e)) }
    finally { setActionLoading(false) }
  }

  // Keyframe picker — choose which of the generated candidate pairs to animate.
  const pickCandidate = async (index: number) => {
    if (!projectId || selectingCandidate || index === selectedIdx) return
    setSelectingCandidate(true)
    try {
      const r = await fetch(`/api/project/${projectId}/keyframes/select`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ index }) })
      if (r.ok) await refetch()
    } catch (e) { console.error(e) }
    finally { setSelectingCandidate(false) }
  }

  // Prompt enhancer — expand the composer text into a cinematic brief.
  const enhance = async () => {
    const text = input.trim()
    if (!text || enhancing) return
    setEnhancing(true)
    try {
      const r = await fetch('/api/enhance', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: text }) })
      if (r.status === 401) { router.push('/login'); return }
      const d = await r.json()
      if (d.enhanced) setInput(d.enhanced)
    } catch (e) { console.error(e) }
    finally { setEnhancing(false) }
  }

  // Product image — read a file to base64 for image-to-keyframe generation.
  const onPickImage = (file?: File) => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = reader.result as string
      const [head, b64] = dataUrl.split(',')
      const mime = head.match(/:(.*?);/)?.[1] || 'image/jpeg'
      setProductImg({ b64, mime, preview: dataUrl })
    }
    reader.readAsDataURL(file)
  }

  // Instant re-theme — rebuild the site under a new preset (no Veo, free).
  const retheme = async (presetId: string) => {
    if (!projectId || rethemeing || presetId === currentPresetId) return
    setRethemeing(presetId)
    try {
      const r = await fetch(`/api/project/${projectId}/retheme`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ presetId }) })
      const d = await r.json()
      if (r.ok && d.ok) { await refetch(); setPreviewKey(k => k + 1); addMsg('assistant', `Re-themed to ${PRESETS.find(p => p.id === presetId)?.name || presetId}.`) }
      else if (d.error) addMsg('assistant', `Re-theme failed: ${d.error}`)
    } catch (e) { console.error(e) }
    finally { setRethemeing(null) }
  }

  // Direct 3D controls rebuild only the scene shell (CSS + runtime config).
  // It is instant, preserves copy and frames, and never spends generation credits.
  const saveScene = async () => {
    if (!projectId || !sceneDraft || sceneSaving) return
    setSceneSaving(true)
    try {
      const r = await fetch(`/api/project/${projectId}/scene`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sceneDraft),
      })
      const d = await r.json()
      if (r.ok && d.ok) {
        await refetch()
        setPreviewKey(k => k + 1)
        fetchVersions()
        addMsg('assistant', 'Scene settings applied — camera, depth, and ambient grade are updated.')
      } else if (d.error) {
        addMsg('assistant', `Scene update failed: ${d.error}`)
      }
    } catch (e) {
      console.error(e)
      addMsg('assistant', 'Network error applying the scene settings.')
    } finally { setSceneSaving(false) }
  }

  const discardSceneDraft = () => {
    if (savedSceneDraft) setSceneDraft(savedSceneDraft)
  }

  const reset = () => {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null }
    setProjectId(null); setProject(null); setError(null); setInput(''); setMessages([]); setPublishedUrl(null)
    setDomainState(null); setGithubMe(null); setVersions([]); notifiedRef.current = new Set()
    window.history.replaceState(null, '', '/studio')
  }

  // ── deploy actions ──
  const publish = async () => {
    if (!projectId || publishing) return
    setPublishing(true)
    try {
      const r = await fetch(`/api/project/${projectId}/publish`, { method: 'POST' })
      const d = await r.json()
      if (d.ok && d.url) { setPublishedUrl(d.url); addMsg('assistant', `🚀 Published to ${d.url}`) }
      else if (d.code === 'INSUFFICIENT_CREDITS') router.push('/billing')
    } catch (e) { console.error(e) }
    finally { setPublishing(false) }
  }

  const copyUrl = () => { if (publishedUrl) { navigator.clipboard?.writeText(publishedUrl); setCopied(true); setTimeout(() => setCopied(false), 1500) } }

  const fetchVersions = useCallback(async () => {
    if (!projectId) return
    try { const r = await fetch(`/api/project/${projectId}/versions`); if (r.ok) setVersions((await r.json()).versions ?? []) } catch { /* */ }
  }, [projectId])
  useEffect(() => { if (historyOpen) fetchVersions() }, [historyOpen, fetchVersions])

  const revertVersion = async (vid: string) => {
    if (reverting) return
    setReverting(vid)
    try {
      const r = await fetch(`/api/project/${projectId}/versions/${vid}/revert`, { method: 'POST' })
      if (r.ok) { await refetch(); setPreviewKey(k => k + 1); await fetchVersions(); addMsg('assistant', 'Reverted to an earlier version.') }
    } catch (e) { console.error(e) }
    finally { setReverting(null); setHistoryOpen(false) }
  }

  // ── section editor ──
  const openSection = async (id: string) => {
    if (expandedSection === id) { setExpandedSection(null); return }
    setExpandedSection(id)
    if (sectionFields[id] && !sectionFields[id].loading) return
    setSectionFields(p => ({ ...p, [id]: { headline: '', sub: '', label: '', cta: '', loading: true } }))
    try {
      const r = await fetch(`/api/project/${projectId}/sections/${id}`)
      if (!r.ok) return
      const d = await r.json()
      setSectionFields(p => ({ ...p, [id]: { headline: d.fields?.headline ?? '', sub: d.fields?.sub ?? '', label: d.fields?.label ?? '', cta: d.fields?.cta ?? '', loading: false } }))
    } catch (e) { console.error(e) }
  }
  const setField = (id: string, f: keyof SectionFields, v: string) => setSectionFields(p => ({ ...p, [id]: { ...p[id], [f]: v } }))
  const saveSection = async (id: string) => {
    if (sectionSaving) return
    const fields = sectionFields[id]; if (!fields) return
    setSectionSaving(id)
    try {
      const edits = (['headline', 'sub', 'label', 'cta'] as const).map(f => ({ field: f, value: fields[f] })).filter(e => e.value !== '')
      const r = await fetch(`/api/project/${projectId}/sections/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ edits }) })
      if (r.ok) { setPreviewKey(k => k + 1); fetchVersions() }
    } catch (e) { console.error(e) }
    finally { setSectionSaving(null) }
  }

  const openAddSection = () => {
    setAddSectionOpen(true)
    if (!sectionLibrary.length) fetch(`/api/project/${projectId}/sections`).then(r => r.json()).then(d => setSectionLibrary(d.library ?? [])).catch(console.error)
  }
  const addSection = async (type: string) => {
    if (addingSection) return
    setAddingSection(type)
    try {
      const r = await fetch(`/api/project/${projectId}/sections`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type }) })
      if (r.ok) { setAddSectionOpen(false); setPreviewKey(k => k + 1); await refetch(); fetchVersions() }
    } catch (e) { console.error(e) }
    finally { setAddingSection(null) }
  }

  const saveSlug = async () => {
    if (slugSaving || !slugStatus.available) return
    setSlugSaving(true)
    try {
      const r = await fetch(`/api/project/${projectId}/slug`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug: slugInput }) })
      const d = await r.json()
      if (r.ok) { await refetch(); if (d.url) setPublishedUrl(d.url); setSlugStatus(s => ({ ...s, error: undefined })) }
      else setSlugStatus(s => ({ ...s, error: d.error }))
    } finally { setSlugSaving(false) }
  }
  const saveDomain = async () => {
    if (domainSaving || !domainInput.trim()) return
    setDomainSaving(true); setDomainMessage(null)
    try {
      const r = await fetch(`/api/project/${projectId}/domain`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ domain: domainInput.trim() }) })
      const d = await r.json()
      if (r.ok) setDomainState(d)
      else if (d.code === 'UPGRADE_REQUIRED') setDomainMessage('Custom domains need a Pro plan — upgrade in Billing.')
      else setDomainMessage(d.error ?? 'save failed')
    } catch (e) { setDomainMessage((e as Error).message) }
    finally { setDomainSaving(false) }
  }
  const verifyDomain = async () => {
    if (domainVerifying) return
    setDomainVerifying(true); setDomainMessage(null)
    try {
      const r = await fetch(`/api/project/${projectId}/domain/verify`, { method: 'POST' })
      const d = await r.json()
      if (d.ok) { setDomainState(s => s ? { ...s, verified: true } : s); setDomainMessage('Verified ✓') } else setDomainMessage(d.details ?? 'verify failed')
    } catch (e) { setDomainMessage((e as Error).message) }
    finally { setDomainVerifying(false) }
  }
  const doPush = async () => {
    if (!pushRepoName.trim() || pushing) return
    setPushing(true); setPushError(null)
    try {
      const r = await fetch(`/api/project/${projectId}/github/push`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ repoName: pushRepoName.trim(), isPrivate: pushPrivate }) })
      const d = await r.json()
      if (r.ok && d.htmlUrl) setPushedUrl(d.htmlUrl)
      else if (d.code === 'NEEDS_GITHUB') setGithubMe({ connected: false, configured: true })
      else if (d.code === 'UPGRADE_REQUIRED') setPushError('GitHub push needs a Pro plan — upgrade in Billing.')
      else setPushError(d.error ?? 'Push failed')
    } catch (e) { setPushError((e as Error).message) }
    finally { setPushing(false) }
  }

  const gridBg = { backgroundColor: '#131314', backgroundImage: 'linear-gradient(rgba(255,255,255,0.025) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.025) 1px, transparent 1px)', backgroundSize: '24px 24px' }
  const deviceW = device === 'desktop' ? '100%' : device === 'tablet' ? '820px' : '390px'
  const placeholder = !projectId || isFailed ? 'Describe the 3D website you want to build…' : isSpecReady ? 'Tell me what to change about the plan — or approve it above' : isReady ? 'Describe a change to regenerate — “warmer light”, “tighter crop”… or approve above' : isComplete ? 'Make a change — “warmer palette”, “add a pricing section”…' : 'Building…'
  const lang = (p: string) => p.endsWith('.css') ? 'css' : p.endsWith('.js') ? 'js' : 'html'

  return (
    <div className="h-screen flex flex-col font-body text-on-surface" style={{ background: '#131314' }}>
      {/* Mobile fallback — the three-pane editor needs width; show a clean notice
          instead of a broken overflow. Desktop (md+) is unaffected. */}
      <div className="md:hidden fixed inset-0 z-[200] flex flex-col items-center justify-center text-center px-8" style={{ background: '#131314' }}>
        <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-4" style={{ background: 'linear-gradient(135deg,#2e5bff,#00dbe9)' }}><span className="material-symbols-outlined" style={{ color: '#001356' }}>desktop_windows</span></div>
        <h1 className="font-headline text-xl font-bold mb-2">Studio works best on desktop</h1>
        <p className="text-[13px] text-on-surface-variant/60 mb-6 max-w-xs leading-relaxed">The three-pane editor needs a wider screen. Open Z-Level on a laptop to build and edit — your projects are saved.</p>
        <a href="/dashboard" className="px-5 py-3 rounded-xl text-[13px] font-bold text-on-primary" style={{ background: '#2e5bff' }}>Go to dashboard</a>
      </div>
      <style>{`@keyframes z-sweep{0%{background-position:135% 0}100%{background-position:-35% 0}}`}</style>
      {/* ─── TOP BAR ─── */}
      <header className="h-14 flex-shrink-0 flex items-center justify-between px-4 border-b border-outline-variant/15" style={{ background: '#1c1b1c' }}>
        <div className="flex items-center gap-3">
          <button onClick={reset} className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg flex items-center justify-center font-headline font-black text-[13px]" style={{ background: 'linear-gradient(135deg, #2e5bff, #00dbe9)', color: '#001356' }}>Z</div>
            <span className="font-headline font-bold tracking-tight text-[15px]">Studio</span>
          </button>
          <span className="text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full text-tertiary" style={{ background: 'rgba(0,219,233,0.1)' }}>Free</span>
          <div className="h-5 w-px bg-outline-variant/20 mx-1" />
          {status && status !== 'idle' ? (
            <div className="flex items-center gap-2 text-[12px]">
              <span className={`w-1.5 h-1.5 rounded-full ${isFailed ? 'bg-red-400' : isComplete ? 'bg-emerald-400' : 'bg-tertiary'}`} style={!isComplete && !isFailed ? { boxShadow: '0 0 8px #00dbe9', animation: 'pulse 1.6s ease-in-out infinite' } : {}} />
              <span className="text-on-surface-variant">{isFailed ? 'Build failed' : isComplete ? (brandName || 'Site') + ' · live' : `${phase} · ${progress}%`}</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-[12px] text-on-surface-variant"><span className="w-1.5 h-1.5 rounded-full bg-tertiary" style={{ boxShadow: '0 0 8px #00dbe9' }} />New build · <span className="text-on-surface-variant/70">describe it to begin</span></div>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg" style={{ background: '#131314', border: '1px solid rgba(67,70,86,0.4)' }}>
          {TABS.map(t => (<button key={t} onClick={() => setTab(t)} className={`px-4 py-1.5 rounded-md text-[12px] font-medium transition-all ${tab === t ? 'text-on-surface' : 'text-on-surface-variant/60 hover:text-on-surface-variant'}`} style={tab === t ? { background: '#2a2a2b', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.05)' } : {}}>{t}</button>))}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 mr-1 text-on-surface-variant/50">
            {([['desktop_windows', 'desktop'], ['tablet_mac', 'tablet'], ['smartphone', 'mobile']] as const).map(([i, d]) => (<button key={i} onClick={() => setDevice(d)} className={`w-7 h-7 rounded-md flex items-center justify-center hover:text-on-surface hover:bg-white/5 transition-colors ${device === d ? 'text-on-surface bg-white/5' : ''}`}><span className="material-symbols-outlined text-[16px]">{i}</span></button>))}
          </div>
          {/* Open preview in a new tab */}
          <button onClick={() => isComplete && window.open(`/api/project/${projectId}/preview/`, '_blank')} disabled={!isComplete} title="Open preview in new tab" className="w-8 h-8 rounded-lg flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-white/5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed" style={{ border: '1px solid rgba(67,70,86,0.4)' }}><span className="material-symbols-outlined text-[16px]">open_in_new</span></button>
          {/* Toggle the right inspector (Content / Motion / Deploy) */}
          <button onClick={() => setInspectorOpen(o => !o)} title="Toggle panel" className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors" style={inspectorOpen ? { background: 'rgba(46,91,255,0.14)', color: '#b8c3ff', border: '1px solid rgba(184,195,255,0.3)' } : { border: '1px solid rgba(67,70,86,0.4)' }}><span className="material-symbols-outlined text-[16px]">tune</span></button>
          {/* History */}
          <button onClick={() => isComplete && setHistoryOpen(true)} disabled={!isComplete} title="Version history" className="w-8 h-8 rounded-lg flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-white/5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed" style={{ border: '1px solid rgba(67,70,86,0.4)' }}><span className="material-symbols-outlined text-[16px]">history</span></button>
          {/* Download */}
          <div className="relative">
            <button onClick={() => isComplete && setDownloadOpen(o => !o)} disabled={!isComplete} title="Download" className="w-8 h-8 rounded-lg flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-white/5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed" style={{ border: '1px solid rgba(67,70,86,0.4)' }}><span className="material-symbols-outlined text-[16px]">download</span></button>
            {downloadOpen && (
              <div className="absolute right-0 mt-2 w-52 rounded-xl p-1.5 z-50" style={{ background: '#201f20', border: '1px solid rgba(67,70,86,0.5)', boxShadow: '0 16px 48px rgba(0,0,0,0.5)' }}>
                {ent && !ent.canExport ? (
                  <a href="/billing" onClick={() => setDownloadOpen(false)} className="flex items-center gap-2 px-3 py-2 rounded-lg text-[12.5px] hover:bg-white/5"><span className="material-symbols-outlined text-[16px] text-tertiary">lock</span> Export code — upgrade to Pro</a>
                ) : (<>
                  <a href={`/api/export/${projectId}?format=static`} onClick={() => setDownloadOpen(false)} className="flex items-center gap-2 px-3 py-2 rounded-lg text-[12.5px] hover:bg-white/5"><span className="material-symbols-outlined text-[16px] text-tertiary">html</span> Static site (.zip)</a>
                  <a href={`/api/export/${projectId}?format=nextjs`} onClick={() => setDownloadOpen(false)} className="flex items-center gap-2 px-3 py-2 rounded-lg text-[12.5px] hover:bg-white/5"><span className="material-symbols-outlined text-[16px] text-primary">deployed_code</span> Next.js project (.zip)</a>
                </>)}
              </div>
            )}
          </div>
          {/* Publish */}
          {publishedUrl ? (
            <a href={publishedUrl} target="_blank" rel="noreferrer" className="px-3 py-1.5 rounded-lg text-[12px] font-bold text-on-primary flex items-center gap-1.5" style={{ background: '#2e5bff', boxShadow: '0 0 20px rgba(46,91,255,0.35)' }}><span className="material-symbols-outlined text-[14px]">open_in_new</span> Live</a>
          ) : (
            <button onClick={publish} disabled={!isComplete || publishing} className="px-4 py-1.5 rounded-lg text-[12px] font-bold text-on-primary disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5" style={{ background: '#2e5bff', boxShadow: isComplete ? '0 0 20px rgba(46,91,255,0.35)' : 'none' }}>{publishing && <span className="material-symbols-outlined text-[14px] animate-spin">progress_activity</span>}Publish</button>
          )}
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden">
        {/* ─── LEFT: CHAT ─── */}
        <aside className="w-[360px] flex-shrink-0 flex flex-col border-r border-outline-variant/15" style={{ background: '#1c1b1c' }}>
          <div className="flex-1 overflow-y-auto px-4 py-5">
            {messages.length === 0 && !projectId ? (
              <div>
                <h1 className="font-headline text-[24px] font-bold tracking-tight mb-1">Build a 3D website</h1>
                <p className="text-[13px] text-on-surface-variant/70 leading-relaxed mb-6">Describe what you want. I’ll generate a cinematic, scroll-driven site — then refine it just by chatting.</p>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-on-surface-variant/40 mb-3">Try a starting point</p>
                <div className="space-y-2">
                  {STARTERS.map(s => (<button key={s.title} onClick={() => setInput(s.prompt)} className="w-full text-left rounded-xl p-3 flex items-start gap-3 transition-all hover:bg-white/[0.03]" style={{ background: '#201f20', border: '1px solid rgba(67,70,86,0.25)' }}><div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: '#2a2a2b', color: '#c4c5d9' }}><span className="material-symbols-outlined text-[18px]">{s.icon}</span></div><div className="min-w-0 flex-1"><div className="text-[13px] font-semibold">{s.title}</div><p className="text-[11px] text-on-surface-variant/55 leading-snug mt-0.5 line-clamp-2">{s.prompt}</p></div></button>))}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {messages.map(m => m.role === 'user' ? (
                  <div key={m.id} className="flex justify-end"><div className="max-w-[85%] rounded-2xl rounded-br-md px-3.5 py-2.5 text-[12.5px] leading-relaxed" style={{ background: 'rgba(46,91,255,0.14)', border: '1px solid rgba(184,195,255,0.25)' }}>{m.content}</div></div>
                ) : (
                  <div key={m.id} className="flex gap-2.5">
                    <div className="w-6 h-6 rounded-md flex-shrink-0 flex items-center justify-center font-headline font-black text-[10px] mt-0.5" style={{ background: 'linear-gradient(135deg,#2e5bff,#00dbe9)', color: '#001356' }}>Z</div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[12.5px] leading-relaxed text-on-surface-variant whitespace-pre-wrap">{m.content}</div>
                      {m.files && m.files.length > 0 && (<div className="flex flex-wrap gap-1.5 mt-2">{m.files.map(f => (<span key={f} className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-md text-tertiary" style={{ background: 'rgba(0,219,233,0.08)', border: '1px solid rgba(0,219,233,0.15)' }}><span className="material-symbols-outlined text-[11px]">edit_document</span>{f}</span>))}</div>)}
                    </div>
                  </div>
                ))}
                {(isWorking || editing) && (<div className="flex gap-2.5"><div className="w-6 h-6 rounded-md flex-shrink-0 flex items-center justify-center mt-0.5" style={{ background: 'linear-gradient(135deg,#2e5bff,#00dbe9)' }}><span className="material-symbols-outlined text-[13px] animate-spin" style={{ color: '#001356' }}>progress_activity</span></div><div className="text-[12.5px] text-on-surface-variant/70 mt-0.5">{editing ? 'Applying your change…' : `${phase}${progress ? ` · ${progress}%` : ''}`}</div></div>)}
                <div ref={chatEndRef} />
              </div>
            )}
          </div>
          <div className="flex-shrink-0 p-3 border-t border-outline-variant/15">
            {error && <p className="text-[10.5px] text-red-400 mb-2 px-1">{error}</p>}
            {!projectId && productImg && (
              <div className="flex items-center gap-2 mb-2 px-1">
                <img src={productImg.preview} alt="product" className="w-9 h-9 rounded-lg object-cover" style={{ border: '1px solid rgba(67,70,86,0.4)' }} />
                <span className="text-[11px] text-on-surface-variant/60 flex-1 leading-snug">Product image attached — Imagen builds the keyframes around it, Veo animates it.</span>
                <button onClick={() => setProductImg(null)} className="text-on-surface-variant/40 hover:text-on-surface"><span className="material-symbols-outlined text-[16px]">close</span></button>
              </div>
            )}
            <div className="rounded-xl p-2.5" style={{ background: '#131314', border: '1px solid rgba(67,70,86,0.4)' }}>
              <div className="flex items-start gap-2">
                <span className="material-symbols-outlined text-tertiary text-[18px] mt-1 opacity-70">auto_awesome</span>
                <textarea value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }} rows={2} disabled={busy && !isComplete} placeholder={placeholder} className="flex-1 bg-transparent text-[12.5px] resize-none outline-none placeholder:text-on-surface-variant/35 leading-relaxed disabled:opacity-50" />
              </div>
              <div className="flex items-center justify-between mt-1.5">
                <div className="flex items-center gap-1">
                  {!projectId && (<>
                    <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={e => { onPickImage(e.target.files?.[0]); if (fileRef.current) fileRef.current.value = '' }} />
                    <button onClick={() => fileRef.current?.click()} title="Attach a product / brand image" className="w-7 h-7 rounded-md flex items-center justify-center text-on-surface-variant/60 hover:text-on-surface hover:bg-white/5"><span className="material-symbols-outlined text-[16px]">image</span></button>
                  </>)}
                  <button onClick={enhance} disabled={enhancing || !input.trim()} title="Enhance prompt into a cinematic brief" className="flex items-center gap-1 px-2 h-7 rounded-md text-[11px] font-medium text-tertiary hover:bg-white/5 disabled:opacity-40 disabled:cursor-not-allowed">{enhancing ? <span className="material-symbols-outlined text-[15px] animate-spin">progress_activity</span> : <span className="material-symbols-outlined text-[15px]">auto_fix_high</span>} Enhance</button>
                </div>
                <button onClick={send} disabled={busy || !input.trim()} className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 disabled:opacity-40 disabled:cursor-not-allowed" style={{ background: 'linear-gradient(135deg,#2e5bff,#00dbe9)', color: '#001356' }}>{loading || editing ? <span className="material-symbols-outlined text-[16px] animate-spin">progress_activity</span> : <span className="material-symbols-outlined text-[16px]">arrow_upward</span>}</button>
              </div>
            </div>
            <div className="flex items-center justify-between mt-2 px-1"><span className="text-[10px] text-on-surface-variant/40">{isComplete ? 'Enter to send · edits cost 1 credit' : isSpecReady ? 'Enter to revise the plan · free' : busy ? 'Working…' : 'Enter to build'}</span>{projectId && <button onClick={reset} className="text-[10px] font-medium text-on-surface-variant/50 hover:text-on-surface-variant">New build</button>}</div>
          </div>
        </aside>

        {/* ─── CENTER ─── */}
        <main className="flex-1 relative overflow-hidden" style={gridBg}>
          <div className="absolute top-1/3 left-1/2 -translate-x-1/2 w-[480px] h-[320px] rounded-full pointer-events-none" style={{ background: 'radial-gradient(ellipse, rgba(46,91,255,0.10), transparent 70%)', filter: 'blur(40px)' }} />
          <div className="relative z-10 h-full overflow-y-auto">
            {tab === 'Code' ? (
              files.length ? (
                <div className="h-full flex">
                  <div className="w-44 flex-shrink-0 border-r border-outline-variant/15 p-2 overflow-y-auto" style={{ background: 'rgba(28,27,28,0.6)' }}>
                    {files.map(f => (<button key={f.path} onClick={() => setCodeFile(f.path)} className={`w-full text-left px-2.5 py-1.5 rounded-md text-[11.5px] font-mono mb-0.5 flex items-center gap-2 ${codeFile === f.path ? 'text-on-surface' : 'text-on-surface-variant/55 hover:text-on-surface-variant'}`} style={codeFile === f.path ? { background: '#2a2a2b' } : {}}><span className="material-symbols-outlined text-[13px]">{lang(f.path) === 'css' ? 'css' : lang(f.path) === 'js' ? 'javascript' : 'html'}</span>{f.path}</button>))}
                  </div>
                  <div className="flex-1 overflow-auto"><pre className="text-[11px] leading-[1.6] p-4 font-mono text-on-surface-variant whitespace-pre"><code>{files.find(f => f.path === codeFile)?.content ?? files[0]?.content}</code></pre></div>
                </div>
              ) : (<div className="h-full flex items-center justify-center text-center p-10"><div className="max-w-sm"><div className="w-12 h-12 rounded-xl mx-auto mb-4 flex items-center justify-center" style={{ background: '#201f20', border: '1px solid rgba(67,70,86,0.3)' }}><span className="material-symbols-outlined text-on-surface-variant/50">code</span></div><h2 className="font-headline text-[18px] font-bold tracking-tight mb-2">Code appears after the build</h2><p className="text-[12.5px] text-on-surface-variant/55">Generated HTML, CSS, and the scroll engine show here once your build completes.</p></div></div>)
            ) : !projectId ? (
              <div className="h-full flex items-center justify-center"><div className="flex flex-col items-center text-center px-8 max-w-lg"><div className="relative mb-10" style={{ perspective: '1200px' }}><div className="absolute -top-4 left-1/2 -translate-x-1/2 w-64 h-36 rounded-2xl opacity-40" style={{ background: '#201f20', border: '1px solid rgba(67,70,86,0.4)', transform: 'translateY(-18px) scale(0.9)' }} /><div className="relative w-72 h-44 rounded-2xl flex flex-col items-center justify-center gap-3" style={{ background: 'rgba(32,31,32,0.6)', backdropFilter: 'blur(12px)', border: '1px solid rgba(255,255,255,0.08)', boxShadow: '0 24px 60px rgba(0,0,0,0.5)' }}><div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: 'linear-gradient(135deg,#2e5bff,#00dbe9)' }}><span className="material-symbols-outlined text-[20px]" style={{ color: '#001356' }}>view_in_ar</span></div><div className="w-32 h-2 rounded-full" style={{ background: 'rgba(196,197,217,0.15)' }} /><div className="w-44 h-2 rounded-full" style={{ background: 'rgba(196,197,217,0.10)' }} /><div className="w-20 h-3 rounded-full mt-1" style={{ background: 'linear-gradient(90deg,#d3bbff,#7df4ff)' }} /></div></div><h2 className="font-headline text-[28px] font-bold tracking-tight mb-3">Describe it. Watch it build.</h2><p className="text-[13.5px] text-on-surface-variant/60 leading-relaxed">Your cinematic 3D site renders here as each step completes — then keep chatting to refine it live.</p></div></div>
            ) : isComplete ? (
              <div className="h-full flex flex-col p-6">
                <div className="flex-1 mx-auto w-full relative transition-all duration-300 overflow-hidden rounded-2xl" style={{ maxWidth: deviceW, background: '#0e0e0f', border: '1px solid rgba(67,70,86,0.4)', boxShadow: '0 24px 60px rgba(0,0,0,0.5)' }}>
                  <iframe ref={previewFrameRef} key={`${projectId}-${previewKey}`} src={`/api/project/${projectId}/preview/`} onLoad={previewSceneDraft} className="w-full h-full" style={{ border: 'none' }} title="Live preview" />
                  <button onClick={() => window.open(`/api/project/${projectId}/preview/`, '_blank')} title="Open in new tab" className="absolute top-3 right-3 w-8 h-8 rounded-lg flex items-center justify-center backdrop-blur-md transition-colors hover:bg-white/10" style={{ background: 'rgba(20,20,21,0.65)', border: '1px solid rgba(255,255,255,0.12)' }}><span className="material-symbols-outlined text-[15px] text-white/80">open_in_new</span></button>
                </div>
              </div>
            ) : isFailed ? (
              <div className="h-full flex items-center justify-center text-center px-8"><div className="max-w-sm"><div className="w-12 h-12 rounded-xl mx-auto mb-4 flex items-center justify-center" style={{ background: 'rgba(239,68,68,0.1)' }}><span className="material-symbols-outlined text-red-400">error</span></div><h2 className="font-headline text-[18px] font-bold tracking-tight mb-2">Build failed</h2><p className="text-[12.5px] text-on-surface-variant/55 leading-relaxed mb-5 break-words">{project?.error || 'Something went wrong. Your credits were refunded — describe it again in the chat.'}</p></div></div>
            ) : isSpecReady ? (
              <div className="h-full overflow-y-auto p-8 flex items-start justify-center">
                <div className="w-full max-w-2xl py-4">
                  <div className="text-center mb-6">
                    <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-tertiary">Step 1 · Review the plan</span>
                    <h2 className="font-headline text-[24px] font-bold tracking-tight mt-1 mb-1">{spec?.brandName || 'Your plan'}</h2>
                    <p className="text-[12.5px] text-on-surface-variant/55">Approve to generate keyframes (uses credits), or tell me what to change in the chat — revising the plan is free.</p>
                  </div>
                  <div className="rounded-2xl p-5 mb-5 space-y-4 text-left" style={{ background: '#201f20', border: '1px solid rgba(67,70,86,0.3)' }}>
                    {spec?.headline && (<div><p className="text-[10px] uppercase tracking-wider text-on-surface-variant/40 mb-1">Headline</p><p className="font-headline text-[18px] font-bold leading-snug">{spec.headline}</p>{spec?.subheadline && <p className="text-[13px] text-on-surface-variant/60 mt-1">{spec.subheadline}</p>}</div>)}
                    {spec?.tagline && (<div><p className="text-[10px] uppercase tracking-wider text-on-surface-variant/40 mb-1">Tagline</p><p className="text-[13px] text-on-surface-variant/80">{spec.tagline}</p></div>)}
                    {Array.isArray(spec?.sections) && spec.sections.length > 0 && (<div><p className="text-[10px] uppercase tracking-wider text-on-surface-variant/40 mb-1.5">Sections · {spec.sections.length}</p><div className="flex flex-wrap gap-1.5">{spec.sections.map((s: any, i: number) => (<span key={i} className="px-2 py-1 rounded-md text-[11px] text-on-surface-variant/70" style={{ background: '#131314', border: '1px solid rgba(67,70,86,0.3)' }}>{SECTION_MAP[s.type]?.label || s.type}</span>))}</div></div>)}
                    {Array.isArray(spec?.colorPalette) && spec.colorPalette.length > 0 && (<div><p className="text-[10px] uppercase tracking-wider text-on-surface-variant/40 mb-1.5">Palette</p><div className="flex items-center gap-1.5">{spec.colorPalette.slice(0, 6).map((c: string, i: number) => (<span key={i} className="w-7 h-7 rounded-md" style={{ background: c, border: '1px solid rgba(255,255,255,0.12)' }} title={c} />))}</div></div>)}
                  </div>
                  <div className="flex items-center justify-center gap-3">
                    <button onClick={() => act('regenerate-spec')} disabled={actionLoading} className="px-5 py-3 rounded-xl text-[13px] font-medium text-on-surface-variant hover:text-on-surface transition-colors flex items-center gap-2 disabled:opacity-50" style={{ border: '1px solid rgba(67,70,86,0.4)' }}><span className="material-symbols-outlined text-[16px]">refresh</span> Regenerate plan</button>
                    <button onClick={() => act('approve-spec')} disabled={actionLoading} className="px-6 py-3 rounded-xl text-[13px] font-bold text-on-primary flex items-center gap-2 disabled:opacity-50" style={{ background: '#2e5bff', boxShadow: '0 0 20px rgba(46,91,255,0.3)' }}>{actionLoading ? <span className="material-symbols-outlined text-[16px] animate-spin">progress_activity</span> : <span className="material-symbols-outlined text-[16px]">check</span>}Approve &amp; generate keyframes</button>
                  </div>
                  <p className="text-center text-[11px] text-on-surface-variant/40 mt-3">Generating keyframes uses credits · reviewing and revising the plan is free.</p>
                </div>
              </div>
            ) : isReady ? (
              <div className="h-full flex items-center justify-center p-8"><div className="w-full max-w-2xl"><div className="text-center mb-6"><span className="text-[10px] font-bold uppercase tracking-[0.18em] text-tertiary">Step 2 · Approve</span><h2 className="font-headline text-[24px] font-bold tracking-tight mt-1 mb-1">Your keyframes are ready</h2><p className="text-[12.5px] text-on-surface-variant/55">Approve to animate, or ask for changes in the chat.</p></div><div className="grid grid-cols-2 gap-4 mb-5">{[{ label: 'Start frame', f: startFrame }, { label: 'End frame', f: endFrame }].map(({ label, f }) => (<div key={label} className="rounded-2xl overflow-hidden" style={{ background: '#201f20', border: '1px solid rgba(67,70,86,0.3)' }}><div className="aspect-video relative">{f ? <img src={assetUrl(f)} alt={label} className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center"><span className="material-symbols-outlined text-on-surface-variant/30">image</span></div>}</div><div className="px-3 py-2 text-[11px] font-medium text-on-surface-variant/70">{label}</div></div>))}</div>{candidates.length > 1 && (<div className="mb-5"><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-on-surface-variant/40 mb-2 text-center">{candidates.length} variants — pick your favorite</p><div className="flex items-center justify-center gap-2 flex-wrap">{candidates.map((c, i) => (<button key={i} onClick={() => pickCandidate(i)} disabled={selectingCandidate} className="relative rounded-lg overflow-hidden transition-all disabled:opacity-60" style={{ width: 92, border: i === selectedIdx ? '2px solid #2e5bff' : '2px solid rgba(67,70,86,0.4)', boxShadow: i === selectedIdx ? '0 0 14px rgba(46,91,255,0.4)' : 'none' }}><div className="aspect-video" style={{ background: '#201f20' }}>{c?.start?.filename && <img src={assetUrl(c.start.filename)} alt={`Variant ${i + 1}`} className="w-full h-full object-cover" />}</div>{i === selectedIdx && <div className="absolute top-1 right-1 w-4 h-4 rounded-full flex items-center justify-center" style={{ background: '#2e5bff' }}><span className="material-symbols-outlined text-[11px] text-white">check</span></div>}</button>))}</div></div>)}<div className="flex items-center justify-center gap-3"><button onClick={() => act('regenerate-image')} disabled={actionLoading} className="px-5 py-3 rounded-xl text-[13px] font-medium text-on-surface-variant hover:text-on-surface transition-colors flex items-center gap-2 disabled:opacity-50" style={{ border: '1px solid rgba(67,70,86,0.4)' }}><span className="material-symbols-outlined text-[16px]">refresh</span> Regenerate</button><button onClick={() => act('approve-image')} disabled={actionLoading} className="px-6 py-3 rounded-xl text-[13px] font-bold text-on-primary flex items-center gap-2 disabled:opacity-50" style={{ background: '#2e5bff', boxShadow: '0 0 20px rgba(46,91,255,0.3)' }}>{actionLoading ? <span className="material-symbols-outlined text-[16px] animate-spin">progress_activity</span> : <span className="material-symbols-outlined text-[16px]">movie</span>}Approve &amp; animate · {duration}s</button></div></div></div>
            ) : (
              <div className="h-full flex items-center justify-center"><div className="flex flex-col items-center text-center px-8 max-w-md w-full"><div className="relative mb-9" style={{ perspective: '1200px' }}><div className="absolute inset-0 rounded-2xl" style={{ background: 'radial-gradient(circle, rgba(0,219,233,0.18), transparent 70%)', filter: 'blur(28px)', animation: 'pulse 2s ease-in-out infinite' }} /><div className="relative w-72 h-44 rounded-2xl flex flex-col items-center justify-center gap-3" style={{ background: 'rgba(32,31,32,0.7)', backdropFilter: 'blur(12px)', border: '1px solid rgba(184,195,255,0.2)', boxShadow: '0 24px 60px rgba(0,0,0,0.5)' }}>
                      <div style={{ fontFamily: "'Marcellus', Georgia, serif", fontWeight: 700, fontSize: 76, lineHeight: 1, backgroundImage: 'linear-gradient(100deg, #1e3aff 0%, #2e5bff 38%, #6f97ff 47%, #aac4ff 50%, #6f97ff 53%, #2e5bff 62%, #1e3aff 100%)', backgroundSize: '250% 100%', WebkitBackgroundClip: 'text', backgroundClip: 'text', WebkitTextFillColor: 'transparent', color: 'transparent', animation: 'z-sweep 2.4s cubic-bezier(0.5,0,0.2,1) infinite', filter: 'drop-shadow(0 0 7px rgba(46,91,255,0.95)) drop-shadow(0 0 20px rgba(46,91,255,0.6)) drop-shadow(0 0 46px rgba(46,91,255,0.4))' }}>Z</div>
                      <div className="font-headline text-[28px] font-black">{progress}%</div></div></div><h2 className="font-headline text-[22px] font-bold tracking-tight mb-2">{phase}</h2><p className="text-[12.5px] text-on-surface-variant/55 leading-relaxed mb-6">Your hero frames and motion are being generated. This updates live as each step completes.</p><div className="w-full h-1.5 rounded-full overflow-hidden" style={{ background: '#201f20' }}><div className="h-full rounded-full transition-all duration-700" style={{ width: `${Math.max(4, progress)}%`, background: 'linear-gradient(90deg,#2e5bff,#00dbe9)' }} /></div><div className="flex items-center gap-1.5 mt-5">{PHASES.map((p, i) => (<div key={p.label} className="h-1 rounded-full transition-all" style={{ width: i === curPhase ? 28 : 14, background: i <= curPhase ? '#00dbe9' : '#2a2a2b' }} />))}</div></div></div>
            )}
          </div>
        </main>

        {/* ─── RIGHT: inspector (Content / Motion / Deploy) — collapsible ─── */}
        <aside className={`${inspectorOpen ? 'w-[320px] border-l' : 'w-0'} flex-shrink-0 flex flex-col border-outline-variant/15 overflow-hidden transition-[width] duration-200`} style={{ background: '#1c1b1c' }}>
          <div className="flex items-center gap-1 p-1 m-3 mb-0 rounded-lg" style={{ background: '#131314', border: '1px solid rgba(67,70,86,0.4)' }}>
            {RIGHT_TABS.map(t => (<button key={t} onClick={() => setRightTab(t)} className={`relative flex-1 py-1.5 rounded-md text-[11.5px] font-medium transition-all ${rightTab === t ? 'text-on-surface' : 'text-on-surface-variant/55 hover:text-on-surface-variant'}`} style={rightTab === t ? { background: '#2a2a2b' } : {}}>{t}{t === 'Leads' && leadsUnread > 0 && <span className="absolute top-1 right-1.5 min-w-[14px] h-[14px] px-0.5 rounded-full text-[9px] font-bold flex items-center justify-center text-white" style={{ background: '#2e5bff' }}>{leadsUnread > 99 ? '99+' : leadsUnread}</span>}</button>))}
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            {/* ── CONTENT ── */}
            {rightTab === 'Content' && (
              !isComplete ? (<p className="text-[12px] text-on-surface-variant/50 mt-4 text-center">Content editing unlocks once your site is built.</p>) : (
                <div className="space-y-2">
                  <div className="mb-4">
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-on-surface-variant/40 mb-2">Style</p>
                    <div className="grid grid-cols-3 gap-2">
                      {PRESETS.map(p => (
                        <button key={p.id} onClick={() => retheme(p.id)} disabled={!!rethemeing} className="rounded-lg p-2 flex flex-col items-center gap-1.5 transition-all disabled:opacity-60 hover:bg-white/[0.03]" style={{ background: currentPresetId === p.id ? 'rgba(46,91,255,0.1)' : '#201f20', border: currentPresetId === p.id ? '1px solid rgba(184,195,255,0.4)' : '1px solid rgba(67,70,86,0.25)' }}>
                          <span className="w-6 h-6 rounded-full flex items-center justify-center" style={{ background: p.color }}>{rethemeing === p.id && <span className="material-symbols-outlined text-[12px] animate-spin text-white">progress_activity</span>}</span>
                          <span className="text-[10.5px] font-medium">{p.name}</span>
                        </button>
                      ))}
                    </div>
                    <p className="text-[10px] text-on-surface-variant/40 mt-1.5 px-0.5">Re-themes instantly — reuses your video, no extra credits.</p>
                  </div>
                  <div className="flex items-center justify-between mb-1"><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-on-surface-variant/40">Sections</p><button onClick={openAddSection} className="text-[10px] font-medium text-tertiary hover:underline flex items-center gap-0.5"><span className="material-symbols-outlined text-[12px]">add</span> Add</button></div>
                  {editableSections.map(s => {
                    const open = expandedSection === s.id; const f = sectionFields[s.id]
                    return (
                      <div key={s.id} className="rounded-xl overflow-hidden" style={{ background: '#201f20', border: '1px solid rgba(67,70,86,0.25)' }}>
                        <button onClick={() => openSection(s.id)} className="w-full flex items-center justify-between px-3 py-2.5 text-left"><span className="text-[12.5px] font-semibold">{s.label}</span><span className="material-symbols-outlined text-[16px] text-on-surface-variant/40">{open ? 'expand_less' : 'expand_more'}</span></button>
                        {open && (<div className="px-3 pb-3 space-y-2">
                          {f?.loading ? <p className="text-[11px] text-on-surface-variant/40 py-2">Loading…</p> : (<>
                            {(['label', 'headline', 'sub', 'cta'] as const).map(field => (f && f[field] !== undefined && (field === 'label' || field === 'headline' || field === 'sub' || field === 'cta')) && (
                              <div key={field}><label className="text-[9px] uppercase tracking-wider text-on-surface-variant/40 block mb-1">{field === 'sub' ? 'Subtext' : field}</label>{field === 'sub' ? <textarea value={f[field]} onChange={e => setField(s.id, field, e.target.value)} rows={2} className="w-full bg-[#131314] rounded-lg px-2.5 py-2 text-[12px] outline-none resize-none border border-outline-variant/30 focus:border-primary/40" /> : <input value={f[field]} onChange={e => setField(s.id, field, e.target.value)} className="w-full bg-[#131314] rounded-lg px-2.5 py-2 text-[12px] outline-none border border-outline-variant/30 focus:border-primary/40" />}</div>
                            ))}
                            <button onClick={() => saveSection(s.id)} disabled={sectionSaving === s.id} className="w-full py-2 rounded-lg text-[11.5px] font-semibold text-on-primary disabled:opacity-50 flex items-center justify-center gap-1.5" style={{ background: '#2e5bff' }}>{sectionSaving === s.id ? <span className="material-symbols-outlined text-[14px] animate-spin">progress_activity</span> : <span className="material-symbols-outlined text-[14px]">check</span>}Save</button>
                          </>)}
                        </div>)}
                      </div>
                    )
                  })}
                  <p className="text-[10.5px] text-on-surface-variant/40 leading-relaxed mt-2 px-1">Tip: you can also just tell the chat what to change — “make the hero headline shorter”.</p>
                </div>
              )
            )}

            {/* ── SCENE ── */}
            {rightTab === 'Scene' && (
              !isComplete ? (<p className="text-[12px] text-on-surface-variant/50 mt-4 text-center">Scene controls unlock once the 3D site is built.</p>) : !sceneDraft ? (
                <p className="text-[12px] text-on-surface-variant/50 mt-4 text-center">Loading the 3D scene…</p>
              ) : (
                <div className="space-y-5">
                  <div>
                    <div className="flex items-center justify-between gap-3 mb-1"><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-on-surface-variant/40">3D scene</p><span className={`text-[9px] font-bold uppercase tracking-[0.12em] ${sceneDirty ? 'text-amber-300' : 'text-emerald-400'}`}>{sceneDirty ? 'Previewing changes' : 'Saved'}</span></div>
                    <p className="text-[12px] leading-relaxed text-on-surface-variant/60">Tune the depth camera and film grade without regenerating video or copy.</p>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2"><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-on-surface-variant/45">Scene looks</p><span className="text-[9px] text-tertiary">Live preview</span></div>
                    <div className="grid grid-cols-2 gap-2">
                      {SCENE_LOOKS.map(look => (
                        <button key={look.id} type="button" onClick={() => setSceneDraft(draft => draft ? applySceneLook(draft, look.id) : draft)} className="rounded-xl p-2.5 text-left transition-all hover:brightness-110" style={{ background: activeSceneLook === look.id ? 'rgba(46,91,255,0.14)' : '#201f20', border: activeSceneLook === look.id ? '1px solid rgba(125,244,255,0.46)' : '1px solid rgba(67,70,86,0.25)', boxShadow: activeSceneLook === look.id ? '0 0 16px rgba(0,219,233,0.10)' : 'none' }}>
                          <span className="block h-8 rounded-lg mb-2" style={{ background: look.swatch }} />
                          <span className="block text-[11px] font-semibold">{look.name}</span>
                          <span className="block mt-0.5 text-[9.5px] leading-snug text-on-surface-variant/45">{look.description}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl p-3 space-y-4" style={{ background: '#201f20', border: '1px solid rgba(67,70,86,0.25)' }}>
                    <div className="flex items-center gap-2"><span className="material-symbols-outlined text-[16px] text-tertiary">3d_rotation</span><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-on-surface-variant/45">Camera</p></div>
                    <label className="block">
                      <div className="flex justify-between mb-1.5"><span className="text-[12px] text-on-surface-variant/75">Depth response</span><span className="text-[11px] font-mono text-tertiary">{Math.round(sceneDraft.parallaxDepth * 100)}%</span></div>
                      <input aria-label="Depth response" type="range" min="0" max="1" step="0.05" value={sceneDraft.parallaxDepth} onChange={e => setSceneDraft(s => s ? { ...s, parallaxDepth: Number(e.target.value) } : s)} className="w-full accent-[#00dbe9]" />
                      <p className="mt-1 text-[10px] leading-relaxed text-on-surface-variant/40">How far the camera moves between foreground and background.</p>
                    </label>
                    <label className="block">
                      <div className="flex justify-between mb-1.5"><span className="text-[12px] text-on-surface-variant/75">Scroll tempo</span><span className="text-[11px] font-mono text-tertiary">{sceneDraft.scrollMultiplier.toFixed(2)}×</span></div>
                      <input aria-label="Scroll tempo" type="range" min="0.35" max="2.5" step="0.05" value={sceneDraft.scrollMultiplier} onChange={e => setSceneDraft(s => s ? { ...s, scrollMultiplier: Number(e.target.value) } : s)} className="w-full accent-[#2e5bff]" />
                    </label>
                  </div>

                  <div className="rounded-xl p-3 space-y-3" style={{ background: '#201f20', border: '1px solid rgba(67,70,86,0.25)' }}>
                    <div className="flex items-center gap-2"><span className="material-symbols-outlined text-[16px] text-primary">flare</span><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-on-surface-variant/45">Film grade</p></div>
                    <div className="flex items-center gap-2">
                      <input aria-label="Overlay color" type="color" value={sceneDraft.overlayColor} onChange={e => setSceneDraft(s => s ? { ...s, overlayColor: e.target.value } : s)} className="w-9 h-9 rounded cursor-pointer bg-transparent" />
                      <input aria-label="Overlay hex color" value={sceneDraft.overlayColor} onChange={e => { const color = e.target.value; if (/^#[0-9a-fA-F]{0,6}$/.test(color)) setSceneDraft(s => s ? { ...s, overlayColor: color } : s) }} className="min-w-0 flex-1 bg-[#131314] rounded-lg px-2.5 py-2 text-[12px] font-mono uppercase outline-none border border-outline-variant/30 focus:border-primary/40" />
                      <select aria-label="Blend mode" value={sceneDraft.blendMode} onChange={e => setSceneDraft(s => s ? { ...s, blendMode: e.target.value as SceneEditorValues['blendMode'] } : s)} className="w-[88px] bg-[#131314] rounded-lg px-2 py-2 text-[11px] capitalize outline-none border border-outline-variant/30">
                        {SCENE_BLEND_MODES.map(mode => <option key={mode} value={mode}>{mode}</option>)}
                      </select>
                    </div>
                    <label className="block"><div className="flex justify-between mb-1.5"><span className="text-[12px] text-on-surface-variant/75">Overlay intensity</span><span className="text-[11px] font-mono text-tertiary">{Math.round(sceneDraft.overlayOpacity * 100)}%</span></div><input aria-label="Overlay intensity" type="range" min="0" max="1" step="0.05" value={sceneDraft.overlayOpacity} onChange={e => setSceneDraft(s => s ? { ...s, overlayOpacity: Number(e.target.value) } : s)} className="w-full accent-[#00dbe9]" /></label>
                    <label className="block"><div className="flex justify-between mb-1.5"><span className="text-[12px] text-on-surface-variant/75">Vignette</span><span className="text-[11px] font-mono text-tertiary">{Math.round(sceneDraft.vignetteStrength * 100)}%</span></div><input aria-label="Vignette" type="range" min="0" max="1" step="0.05" value={sceneDraft.vignetteStrength} onChange={e => setSceneDraft(s => s ? { ...s, vignetteStrength: Number(e.target.value) } : s)} className="w-full accent-[#2e5bff]" /></label>
                  </div>

                  <div className="rounded-xl p-1.5" style={{ background: '#201f20', border: '1px solid rgba(67,70,86,0.25)' }}>
                    {([
                      ['noiseGrain', 'Film grain', 'Grain in the highlights and shadows'],
                      ['scanlines', 'Scanlines', 'A subtle analogue display texture'],
                    ] as const).map(([key, title, sub]) => (
                      <button key={key} type="button" onClick={() => setSceneDraft(s => s ? { ...s, [key]: !s[key] } : s)} className="w-full flex items-center gap-3 text-left p-2.5 rounded-lg hover:bg-white/[0.03]">
                        <span className={`w-8 h-5 rounded-full p-0.5 transition-colors ${sceneDraft[key] ? 'bg-primary' : 'bg-white/10'}`}><span className={`block w-4 h-4 bg-white rounded-full transition-transform ${sceneDraft[key] ? 'translate-x-3' : ''}`} /></span>
                        <span className="min-w-0"><span className="block text-[12px] font-medium">{title}</span><span className="block text-[10px] text-on-surface-variant/45 mt-0.5">{sub}</span></span>
                      </button>
                    ))}
                  </div>

                  <div className="flex gap-2">
                    {sceneDirty && <button type="button" onClick={discardSceneDraft} disabled={sceneSaving} className="px-3 py-2.5 rounded-xl text-[11.5px] font-semibold text-on-surface-variant hover:text-on-surface disabled:opacity-50" style={{ border: '1px solid rgba(67,70,86,0.45)' }}>Discard</button>}
                    <button onClick={saveScene} disabled={!sceneDirty || sceneSaving || !/^#[0-9a-fA-F]{6}$/.test(sceneDraft.overlayColor)} className="flex-1 py-2.5 rounded-xl text-[12px] font-bold text-on-primary disabled:opacity-50 flex items-center justify-center gap-2" style={{ background: '#2e5bff', boxShadow: sceneDirty ? '0 0 20px rgba(46,91,255,0.22)' : 'none' }}>
                      {sceneSaving ? <span className="material-symbols-outlined text-[15px] animate-spin">progress_activity</span> : <span className="material-symbols-outlined text-[15px]">view_in_ar</span>}
                      {sceneSaving ? 'Applying scene…' : sceneDirty ? 'Save scene version' : 'Scene saved'}
                    </button>
                  </div>
                  <p className="text-center text-[10px] leading-relaxed text-on-surface-variant/40 px-2">Preview changes are temporary until saved. Saving updates publish output and code export with no generation credits.</p>
                </div>
              )
            )}

            {/* ── MOTION ── */}
            {rightTab === 'Motion' && (<div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-on-surface-variant/40 mb-2.5">Motion source</p>
              <div className="rounded-xl p-3 mb-2" style={{ background: '#201f20', border: '1px solid rgba(67,70,86,0.25)' }}>
                <div className="flex items-center justify-between mb-3"><div className="flex items-center gap-2"><span className="material-symbols-outlined text-tertiary text-[16px]">movie</span><span className="text-[12.5px] font-semibold">Veo 3.1 Fast</span></div></div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <button onClick={() => setDuration(d => d === 4 ? 8 : d === 8 ? 12 : 4)} className="rounded-lg py-2 transition-colors hover:bg-white/5" style={{ background: '#131314' }}><div className="text-[13px] font-bold font-headline text-primary">{duration}s</div><div className="text-[9px] uppercase tracking-wider text-on-surface-variant/40 mt-0.5">Duration</div></button>
                  {[['FPS', '24'], ['Res', '1080p']].map(([k, v]) => (<div key={k} className="rounded-lg py-2" style={{ background: '#131314' }}><div className="text-[13px] font-bold font-headline">{v}</div><div className="text-[9px] uppercase tracking-wider text-on-surface-variant/40 mt-0.5">{k}</div></div>))}
                </div>
                <div className="grid grid-cols-3 gap-1.5 mt-2">{(['subtle', 'dynamic', 'dramatic'] as const).map(m => (<button key={m} onClick={() => setMotion(m)} className={`py-1.5 rounded-lg text-[10.5px] font-medium capitalize transition-all ${motion === m ? 'text-on-surface' : 'text-on-surface-variant/50 hover:text-on-surface-variant'}`} style={motion === m ? { background: 'rgba(46,91,255,0.12)', border: '1px solid rgba(184,195,255,0.3)' } : { background: '#131314', border: '1px solid transparent' }}>{m}</button>))}</div>
              </div>
              <div className="flex items-center justify-between mt-5 mb-2.5"><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-on-surface-variant/40">Keyframes</p>{isReady && <span className="text-[10px] font-medium text-tertiary flex items-center gap-0.5"><span className="w-1.5 h-1.5 rounded-full bg-tertiary" style={{ boxShadow: '0 0 6px #00dbe9' }} /> Ready</span>}</div>
              {[{ n: '01', label: 'Start frame', sub: 'Establishing shot', f: startFrame, icon: 'image' }, { n: '02', label: 'End frame', sub: 'The reveal', f: endFrame, icon: 'flag' }].map(f => (<div key={f.n} className="rounded-xl p-2.5 mb-2 flex items-center gap-3" style={{ background: '#201f20', border: '1px solid rgba(67,70,86,0.25)' }}><div className="w-16 h-12 rounded-lg flex-shrink-0 overflow-hidden flex items-center justify-center" style={{ background: '#131314', border: '1px solid rgba(67,70,86,0.4)' }}>{f.f && projectId ? <img src={assetUrl(f.f)} alt={f.label} className="w-full h-full object-cover" /> : <span className="material-symbols-outlined text-on-surface-variant/30 text-[18px]">{f.icon}</span>}</div><div className="min-w-0 flex-1"><div className="flex items-center gap-2"><span className="text-[10px] font-mono text-on-surface-variant/35">{f.n}</span><span className="text-[12.5px] font-semibold">{f.label}</span></div><p className="text-[11px] text-on-surface-variant/50 mt-0.5">{f.sub}</p></div></div>))}
            </div>)}

            {/* ── DEPLOY ── */}
            {rightTab === 'Deploy' && (
              !isComplete ? (<p className="text-[12px] text-on-surface-variant/50 mt-4 text-center">Deploy options unlock once your site is built.</p>) : (
                <div className="space-y-5">
                  {/* Publish */}
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-on-surface-variant/40 mb-2">Publish</p>
                    {publishedUrl ? (
                      <div className="rounded-xl p-3" style={{ background: '#201f20', border: '1px solid rgba(0,219,233,0.2)' }}>
                        <div className="flex items-center gap-2 mb-2 text-[11px] text-tertiary"><span className="w-1.5 h-1.5 rounded-full bg-emerald-400" /> Live</div>
                        <div className="flex items-center gap-1.5"><a href={publishedUrl} target="_blank" rel="noreferrer" className="flex-1 truncate text-[11.5px] text-primary hover:underline">{publishedUrl.replace(/^https?:\/\//, '')}</a><button onClick={copyUrl} className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-white/5"><span className="material-symbols-outlined text-[14px] text-on-surface-variant">{copied ? 'check' : 'content_copy'}</span></button></div>
                        <button onClick={publish} disabled={publishing} className="w-full mt-2 py-1.5 rounded-lg text-[11px] font-medium text-on-surface-variant hover:text-on-surface" style={{ border: '1px solid rgba(67,70,86,0.4)' }}>{publishing ? 'Re-publishing…' : 'Re-publish latest'}</button>
                      </div>
                    ) : (<button onClick={publish} disabled={publishing} className="w-full py-2.5 rounded-xl text-[12.5px] font-bold text-on-primary disabled:opacity-50 flex items-center justify-center gap-2" style={{ background: '#2e5bff' }}>{publishing && <span className="material-symbols-outlined text-[15px] animate-spin">progress_activity</span>}Publish site</button>)}
                  </div>

                  {/* Custom slug */}
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-on-surface-variant/40 mb-2">Subdomain</p>
                    <div className="flex items-center gap-1.5"><input value={slugInput} onChange={e => setSlugInput(e.target.value)} placeholder="your-brand" className="flex-1 bg-[#131314] rounded-lg px-2.5 py-2 text-[12px] outline-none border border-outline-variant/30 focus:border-primary/40" /><button onClick={saveSlug} disabled={slugSaving || !slugStatus.available} className="px-3 py-2 rounded-lg text-[11px] font-semibold text-on-primary disabled:opacity-40" style={{ background: '#2e5bff' }}>Save</button></div>
                    <p className="text-[10px] mt-1 px-0.5 h-3">{slugStatus.checking ? <span className="text-on-surface-variant/40">checking…</span> : slugStatus.available ? <span className="text-emerald-400">✓ {slugStatus.previewUrl}</span> : slugStatus.error ? <span className="text-red-400">{slugStatus.error}</span> : null}</p>
                  </div>

                  {/* Custom domain */}
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-on-surface-variant/40 mb-2">Custom domain</p>
                    <div className="flex items-center gap-1.5"><input value={domainInput} onChange={e => setDomainInput(e.target.value)} placeholder="www.yourbrand.com" className="flex-1 bg-[#131314] rounded-lg px-2.5 py-2 text-[12px] outline-none border border-outline-variant/30 focus:border-primary/40" /><button onClick={saveDomain} disabled={domainSaving || !domainInput.trim()} className="px-3 py-2 rounded-lg text-[11px] font-semibold text-on-primary disabled:opacity-40" style={{ background: '#2e5bff' }}>Save</button></div>
                    {domainState?.dns && (<div className="rounded-lg p-2.5 mt-2 text-[10px] font-mono space-y-1" style={{ background: '#131314', border: '1px solid rgba(67,70,86,0.3)' }}>
                      <div className="text-on-surface-variant/40 font-sans uppercase tracking-wider text-[9px] mb-1">Add these DNS records</div>
                      <div className="text-on-surface-variant/70">CNAME {domainState.dns.cname?.host} → {domainState.dns.cname?.target}</div>
                      <div className="text-on-surface-variant/70 break-all">TXT {domainState.dns.txt?.host} → {domainState.dns.txt?.value}</div>
                    </div>)}
                    {domainState?.domain && (<div className="flex items-center gap-2 mt-2"><button onClick={verifyDomain} disabled={domainVerifying} className="flex-1 py-1.5 rounded-lg text-[11px] font-medium text-on-surface-variant hover:text-on-surface disabled:opacity-50" style={{ border: '1px solid rgba(67,70,86,0.4)' }}>{domainVerifying ? 'Verifying…' : domainState.verified ? 'Verified ✓' : 'Verify DNS'}</button></div>)}
                    {domainMessage && <p className="text-[10px] mt-1 text-on-surface-variant/60">{domainMessage}</p>}
                  </div>

                  {/* GitHub */}
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-on-surface-variant/40 mb-2">GitHub</p>
                    {pushedUrl ? (<a href={pushedUrl} target="_blank" rel="noreferrer" className="block text-[11.5px] text-primary hover:underline truncate">{pushedUrl.replace(/^https?:\/\//, '')}</a>) : githubMe?.connected ? (<div className="space-y-1.5"><input value={pushRepoName} onChange={e => setPushRepoName(e.target.value)} placeholder="repo-name" className="w-full bg-[#131314] rounded-lg px-2.5 py-2 text-[12px] outline-none border border-outline-variant/30 focus:border-primary/40" /><label className="flex items-center gap-2 text-[11px] text-on-surface-variant/60"><input type="checkbox" checked={pushPrivate} onChange={e => setPushPrivate(e.target.checked)} /> Private repo</label><button onClick={doPush} disabled={pushing || !pushRepoName.trim()} className="w-full py-2 rounded-lg text-[11.5px] font-semibold text-on-primary disabled:opacity-50 flex items-center justify-center gap-1.5" style={{ background: '#2e5bff' }}>{pushing ? <span className="material-symbols-outlined text-[14px] animate-spin">progress_activity</span> : <span className="material-symbols-outlined text-[14px]">upload</span>}Push to GitHub</button></div>) : (<a href="/api/github/connect" className="w-full py-2 rounded-lg text-[11.5px] font-medium text-on-surface-variant hover:text-on-surface flex items-center justify-center gap-1.5" style={{ border: '1px solid rgba(67,70,86,0.4)' }}><span className="material-symbols-outlined text-[14px]">link</span> Connect GitHub</a>)}
                    {pushError && <p className="text-[10px] mt-1 text-red-400">{pushError}</p>}
                  </div>

                  {/* Download */}
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-on-surface-variant/40 mb-2">Download</p>
                    <div className="grid grid-cols-2 gap-2">
                      {ent && !ent.canExport ? (
                        <a href="/billing" className="col-span-2 py-2 rounded-lg text-[11px] font-medium text-center text-on-surface-variant hover:text-on-surface flex items-center justify-center gap-1.5" style={{ border: '1px solid rgba(67,70,86,0.4)' }}><span className="material-symbols-outlined text-[13px]">lock</span> Export code — upgrade to Pro</a>
                      ) : (<>
                        <a href={`/api/export/${projectId}?format=static`} className="py-2 rounded-lg text-[11px] font-medium text-center text-on-surface-variant hover:text-on-surface" style={{ border: '1px solid rgba(67,70,86,0.4)' }}>Static .zip</a>
                        <a href={`/api/export/${projectId}?format=nextjs`} className="py-2 rounded-lg text-[11px] font-medium text-center text-on-surface-variant hover:text-on-surface" style={{ border: '1px solid rgba(67,70,86,0.4)' }}>Next.js .zip</a>
                      </>)}
                    </div>
                  </div>
                </div>
              )
            )}

            {/* ── LEADS ── */}
            {rightTab === 'Leads' && (
              !isComplete ? (<p className="text-[12px] text-on-surface-variant/50 mt-4 text-center">Leads appear here once your site is published.</p>) : leads === null ? (
                <p className="text-[12px] text-on-surface-variant/50 mt-4 text-center">Loading…</p>
              ) : leads.length === 0 ? (
                <div className="mt-6 text-center px-2">
                  <span className="material-symbols-outlined text-[28px] text-on-surface-variant/30">inbox</span>
                  <p className="text-[12px] text-on-surface-variant/50 mt-2">No leads yet. Your published site&apos;s contact form delivers straight here — and to your email.</p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-on-surface-variant/40">{leads.length} lead{leads.length === 1 ? '' : 's'}</p>
                  {leads.map(l => (
                    <div key={l.id} className="rounded-xl p-3" style={{ background: '#201f20', border: l.read ? '1px solid rgba(67,70,86,0.25)' : '1px solid rgba(46,91,255,0.35)' }}>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <p className="text-[12px] font-semibold truncate">{l.name || 'Anonymous'}</p>
                        <span className="text-[10px] text-on-surface-variant/40 flex-shrink-0">{new Date(l.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
                      </div>
                      {l.email && <a href={`mailto:${l.email}`} className="block text-[11px] text-primary hover:underline truncate mb-1.5">{l.email}</a>}
                      {l.message && <p className="text-[11.5px] leading-[1.6] text-on-surface-variant/70 whitespace-pre-wrap break-words">{l.message}</p>}
                      {l.page && <p className="text-[9.5px] text-on-surface-variant/35 mt-1.5">from {l.page}</p>}
                    </div>
                  ))}
                </div>
              )
            )}

            {/* ── STATS ── */}
            {rightTab === 'Stats' && (
              !isComplete ? (<p className="text-[12px] text-on-surface-variant/50 mt-4 text-center">Analytics appear once your site is published.</p>) : stats === null ? (
                <p className="text-[12px] text-on-surface-variant/50 mt-4 text-center">Loading…</p>
              ) : (
                <div className="space-y-5">
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { label: 'Views · 30d', value: stats.last30d },
                      { label: 'Visitors · 30d', value: stats.uniques30d },
                      { label: 'Views · 24h', value: stats.last24 },
                      { label: 'All time', value: stats.lifetime },
                    ].map(s => (
                      <div key={s.label} className="rounded-xl p-3" style={{ background: '#201f20', border: '1px solid rgba(67,70,86,0.25)' }}>
                        <p className="font-headline text-[20px] font-bold leading-none">{s.value.toLocaleString()}</p>
                        <p className="text-[9.5px] uppercase tracking-[0.12em] text-on-surface-variant/40 mt-1.5">{s.label}</p>
                      </div>
                    ))}
                  </div>

                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-on-surface-variant/40 mb-2">Last 14 days</p>
                    <div className="flex items-end gap-[3px] h-14">
                      {stats.byDay.map(d => {
                        const max = Math.max(...stats.byDay.map(x => x.views), 1)
                        return <div key={d.date} title={`${d.date}: ${d.views}`} className="flex-1 rounded-sm" style={{ height: `${Math.max(4, (d.views / max) * 100)}%`, background: d.views ? '#2e5bff' : 'rgba(67,70,86,0.35)' }} />
                      })}
                    </div>
                  </div>

                  {stats.topPages.length > 0 && (
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-on-surface-variant/40 mb-2">Top pages</p>
                      <div className="space-y-1">
                        {stats.topPages.slice(0, 5).map(p => (
                          <div key={p.key} className="flex items-center justify-between gap-2 text-[11.5px]"><span className="truncate text-on-surface-variant/70">{p.key}</span><span className="text-on-surface-variant/40 flex-shrink-0">{p.count.toLocaleString()}</span></div>
                        ))}
                      </div>
                    </div>
                  )}

                  {stats.topReferrers.length > 0 && (
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-on-surface-variant/40 mb-2">Traffic sources</p>
                      <div className="space-y-1">
                        {stats.topReferrers.slice(0, 5).map(r => (
                          <div key={r.key} className="flex items-center justify-between gap-2 text-[11.5px]"><span className="truncate text-on-surface-variant/70">{r.key}</span><span className="text-on-surface-variant/40 flex-shrink-0">{r.count.toLocaleString()}</span></div>
                        ))}
                      </div>
                    </div>
                  )}

                  {(stats.devices.mobile + stats.devices.desktop) > 0 && (
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-on-surface-variant/40 mb-2">Devices</p>
                      <div className="h-2 rounded-full overflow-hidden flex" style={{ background: 'rgba(67,70,86,0.35)' }}>
                        <div style={{ width: `${(stats.devices.desktop / (stats.devices.mobile + stats.devices.desktop)) * 100}%`, background: '#2e5bff' }} />
                        <div style={{ width: `${(stats.devices.mobile / (stats.devices.mobile + stats.devices.desktop)) * 100}%`, background: '#00dbe9' }} />
                      </div>
                      <div className="flex justify-between text-[10px] text-on-surface-variant/50 mt-1.5">
                        <span>Desktop {stats.devices.desktop.toLocaleString()}</span>
                        <span>Mobile {stats.devices.mobile.toLocaleString()}</span>
                      </div>
                    </div>
                  )}

                  <p className="text-[9.5px] text-on-surface-variant/35 leading-[1.6]">Cookie-free and anonymous — visitors are counted by a daily-rotating hash, never tracked.</p>
                </div>
              )
            )}
          </div>
        </aside>
      </div>

      {/* ─── HISTORY DRAWER ─── */}
      {historyOpen && (
        <div className="fixed inset-0 z-[60] flex justify-end" style={{ background: 'rgba(0,0,0,0.5)' }} onClick={() => setHistoryOpen(false)}>
          <div className="w-[380px] h-full overflow-y-auto p-5" style={{ background: '#1c1b1c', borderLeft: '1px solid rgba(67,70,86,0.4)' }} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4"><h2 className="font-headline text-[18px] font-bold tracking-tight">Version history</h2><button onClick={() => setHistoryOpen(false)} className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-white/5"><span className="material-symbols-outlined text-[18px] text-on-surface-variant">close</span></button></div>
            {versions.length === 0 ? <p className="text-[12px] text-on-surface-variant/50">No saved versions yet. Each edit creates a restore point.</p> : (
              <div className="space-y-2">{versions.map(v => (<div key={v.id} className="rounded-xl p-3 flex items-center justify-between gap-3" style={{ background: '#201f20', border: '1px solid rgba(67,70,86,0.25)' }}><div className="min-w-0 flex-1"><p className="text-[12px] font-medium truncate">{v.message || 'Snapshot'}</p><p className="text-[10px] text-on-surface-variant/40 mt-0.5">{new Date(v.created_at).toLocaleString()} · {v.fileCount} files</p></div><button onClick={() => revertVersion(v.id)} disabled={!!reverting} className="px-3 py-1.5 rounded-lg text-[11px] font-medium text-on-surface-variant hover:text-on-surface disabled:opacity-50 flex-shrink-0" style={{ border: '1px solid rgba(67,70,86,0.4)' }}>{reverting === v.id ? 'Reverting…' : 'Restore'}</button></div>))}</div>
            )}
          </div>
        </div>
      )}

      {/* ─── ADD SECTION MODAL ─── */}
      {addSectionOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-8" style={{ background: 'rgba(0,0,0,0.6)' }} onClick={() => setAddSectionOpen(false)}>
          <div className="w-full max-w-2xl max-h-[80vh] overflow-y-auto rounded-2xl p-6" style={{ background: '#1c1b1c', border: '1px solid rgba(67,70,86,0.4)' }} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4"><h2 className="font-headline text-[18px] font-bold tracking-tight">Add a section</h2><button onClick={() => setAddSectionOpen(false)} className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-white/5"><span className="material-symbols-outlined text-[18px] text-on-surface-variant">close</span></button></div>
            {sectionLibrary.length === 0 ? <p className="text-[12px] text-on-surface-variant/50">Loading library…</p> : (
              <div className="grid grid-cols-2 gap-2.5">{sectionLibrary.map(s => (<button key={s.key} onClick={() => addSection(s.key)} disabled={!!addingSection} className="text-left rounded-xl p-3.5 transition-all hover:bg-white/[0.03] disabled:opacity-50" style={{ background: '#201f20', border: '1px solid rgba(67,70,86,0.25)' }}><div className="flex items-center justify-between mb-1"><span className="text-[13px] font-semibold">{s.name}</span>{addingSection === s.key && <span className="material-symbols-outlined text-[14px] animate-spin text-tertiary">progress_activity</span>}</div><p className="text-[11px] text-on-surface-variant/50 leading-snug">{s.description}</p><span className="text-[9px] uppercase tracking-wider text-on-surface-variant/30 mt-1.5 inline-block">{s.category}</span></button>))}</div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
