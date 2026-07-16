'use client'

import { useState, useRef, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { track } from '@/lib/posthog'

/* Reuse the exact style → preset contract from the current landing. */
const STYLES = ['Studio', 'Fashion', 'Launch', 'Noir', 'Chrome', 'Nebula', 'Editorial'] as const
const PRESET_MAP: Record<string, string> = {
  Studio: 'apex', Fashion: 'noir', Launch: 'forge', Noir: 'noir',
  Chrome: 'chrome', Nebula: 'nebula', Editorial: 'noir',
}

/* Draftly-style starter prompts, in Z-Level's cinematic voice. */
const SAMPLE_PROMPTS = [
  'Luxury perfume brand, dark cinematic atmosphere',
  'AI startup with cosmic gradients and glass UI',
  'Architecture studio portfolio, brutalist concrete',
  'EV launch with industrial lighting and motion',
]

export default function V2Landing() {
  const router = useRouter()
  const [prompt, setPrompt] = useState('')
  const [style, setStyle] = useState<string>('Studio')
  const [loading, setLoading] = useState(false)
  const [productImg, setProductImg] = useState<{ b: string; m: string; name: string } | null>(null)
  const taRef = useRef<HTMLTextAreaElement>(null)

  const upload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; if (!f) return
    const r = new FileReader()
    r.onload = () => {
      const d = r.result as string; const [h, b] = d.split(',')
      setProductImg({ b, m: h.match(/:(.*?);/)?.[1] || 'image/jpeg', name: f.name })
    }
    r.readAsDataURL(f)
  }

  const go = useCallback(async () => {
    if (!prompt.trim() || loading) return
    setLoading(true)
    track('v2.build_clicked', { style, hasProduct: !!productImg })
    try {
      const r = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt.trim(),
          stylePresetId: PRESET_MAP[style] || 'apex',
          productImageBase64: productImg?.b,
          productImageMimeType: productImg?.m,
        }),
      })
      const d = await r.json()
      if (d.projectId) { router.push(`/studio?p=${d.projectId}`); return }
      if (d.code === 'INSUFFICIENT_CREDITS') { router.push('/billing'); return }
      if (r.status === 401) { router.push(`/login?redirect=/v2`); return }
    } catch (e) { console.error(e) }
    setLoading(false)
  }, [prompt, style, productImg, loading, router])

  const useSample = (s: string) => {
    setPrompt(s)
    taRef.current?.focus()
  }

  return (
    <main className="relative min-h-screen overflow-hidden" style={{ background: '#08080a' }}>
      {/* ═══ IMMERSIVE ANIMATED BACKGROUND ═══ */}
      <CinematicBackground />

      {/* ═══ NAV ═══ */}
      <header className="relative z-20 flex items-center justify-between px-6 md:px-10 py-5">
        <div className="flex items-center gap-2.5">
          <span className="text-[19px] font-black tracking-tighter" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>Z-LEVEL</span>
          <span className="hidden sm:inline text-[9px] font-mono uppercase tracking-[0.25em] px-2 py-0.5 rounded" style={{ background: 'rgba(0,219,233,0.12)', color: '#00DBE9' }}>3D engine</span>
        </div>
        <nav className="hidden md:flex items-center gap-7 text-[13px]" style={{ color: 'rgba(255,255,255,0.55)' }}>
          <a href="#how" className="hover:text-white transition-colors">How it works</a>
          <a href="#showcase" className="hover:text-white transition-colors">Showcase</a>
          <a href="/billing" className="hover:text-white transition-colors">Pricing</a>
          <a href="/dashboard" className="hover:text-white transition-colors">Dashboard</a>
        </nav>
        <a href="/dashboard" className="px-4 py-2 rounded-full text-[12px] font-semibold transition-transform hover:-translate-y-0.5" style={{ background: '#fff', color: '#000' }}>
          Get started
        </a>
      </header>

      {/* ═══ HERO ═══ */}
      <section className="relative z-10 flex flex-col items-center px-5 pt-[8vh] md:pt-[11vh] pb-24 text-center">
        {/* Eyebrow */}
        <p className="text-[11px] font-mono uppercase tracking-[0.35em] mb-7" style={{ color: 'rgba(255,255,255,0.45)' }}>
          The cinematic website engine
        </p>

        {/* Wordmark / headline */}
        <h1 className="font-black leading-[0.9] tracking-tighter mb-6" style={{ fontFamily: 'Space Grotesk, sans-serif', fontSize: 'clamp(2.6rem, 7vw, 6rem)' }}>
          <span className="block" style={{ color: 'rgba(255,255,255,0.96)' }}>Describe it.</span>
          <span className="block liquid-text">Direct the dimension.</span>
        </h1>
        <p className="max-w-xl text-[15px] md:text-[16px] leading-relaxed mb-10" style={{ color: 'rgba(255,255,255,0.55)' }}>
          One prompt becomes cinematic keyframes, a generated video, and a scroll-driven 3D website — with real, exportable code.
        </p>

        {/* ═══ PROMPT CARD ═══ */}
        <div className="w-full max-w-2xl rounded-2xl overflow-hidden" style={{
          background: 'rgba(18,18,21,0.72)',
          backdropFilter: 'blur(24px)',
          WebkitBackdropFilter: 'blur(24px)',
          border: '1px solid rgba(255,255,255,0.08)',
          boxShadow: '0 32px 80px rgba(0,0,0,0.6), 0 0 60px rgba(46,91,255,0.08)',
        }}>
          {/* Card header */}
          <div className="flex items-center justify-between px-5 py-3" style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
            <span className="text-[9px] font-mono uppercase tracking-[0.25em]" style={{ color: 'rgba(255,255,255,0.4)' }}>3D website builder</span>
            <StyleSelector value={style} onChange={setStyle} />
          </div>

          {/* Textarea */}
          <div className="px-5 pt-4">
            <textarea
              ref={taRef}
              value={prompt}
              onChange={e => setPrompt(e.target.value)}
              onKeyDown={e => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') go() }}
              rows={3}
              placeholder="Describe the website you want to build…"
              className="w-full bg-transparent resize-none text-[15px] leading-relaxed placeholder:text-white/30"
              style={{ color: 'rgba(255,255,255,0.92)' }}
            />
          </div>

          {/* Card footer */}
          <div className="flex items-center justify-between gap-3 px-5 pb-4 pt-2">
            <div className="flex items-center gap-2">
              {/* Product image upload */}
              <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] cursor-pointer transition-colors hover:bg-white/[0.04]" style={{ border: '1px solid rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.55)' }}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21"/></svg>
                {productImg ? <span className="max-w-[120px] truncate" style={{ color: '#00DBE9' }}>{productImg.name}</span> : 'Product image'}
                <input type="file" accept="image/*" className="hidden" onChange={upload} />
              </label>
              {productImg && (
                <button onClick={() => setProductImg(null)} className="text-[11px] px-1.5" style={{ color: 'rgba(255,255,255,0.3)' }}>✕</button>
              )}
            </div>
            <button
              onClick={go}
              disabled={!prompt.trim() || loading}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-[13px] font-semibold transition-all hover:-translate-y-0.5 disabled:opacity-40 disabled:translate-y-0"
              style={{ background: 'linear-gradient(135deg, #B8C3FF, #2E5BFF)', color: '#fff' }}
            >
              {loading ? (
                <><span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" /> Building…</>
              ) : (
                <>Build <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M5 12h14M12 5l7 7-7 7"/></svg></>
              )}
            </button>
          </div>
        </div>

        {/* Sample prompt chips */}
        <div className="flex flex-wrap items-center justify-center gap-2 mt-5 max-w-2xl">
          {SAMPLE_PROMPTS.map(s => (
            <button
              key={s}
              onClick={() => useSample(s)}
              className="px-3 py-1.5 rounded-full text-[11px] transition-colors hover:bg-white/[0.06]"
              style={{ border: '1px solid rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.5)' }}
            >
              {s}
            </button>
          ))}
        </div>

        <p className="mt-7 text-[11px] font-mono uppercase tracking-[0.2em]" style={{ color: 'rgba(255,255,255,0.3)' }}>
          ⌘ + Enter to build · pay per site · no subscription
        </p>
      </section>

      {/* ═══ MANIFESTO (corner) ═══ */}
      <div className="hidden lg:block absolute bottom-8 left-8 z-10">
        <p className="font-black leading-[0.95] tracking-tighter" style={{ fontFamily: 'Space Grotesk, sans-serif', fontSize: '15px', color: 'rgba(255,255,255,0.35)' }}>
          STOP DESIGNING.<br />START DIRECTING.
        </p>
      </div>

      {/* ═══ HOW IT WORKS ═══ */}
      <section id="how" className="relative z-10 px-6 md:px-10 py-24 max-w-6xl mx-auto">
        <p className="text-[11px] font-mono uppercase tracking-[0.3em] mb-3 text-center" style={{ color: 'rgba(255,255,255,0.4)' }}>How it works</p>
        <h2 className="text-center font-black tracking-tight mb-16" style={{ fontFamily: 'Space Grotesk, sans-serif', fontSize: 'clamp(1.8rem, 4vw, 3rem)' }}>
          From sentence to scroll-driven site
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            { n: '01', t: 'Keyframes', d: 'Imagen renders four cinematic start/end pairs. You pick the one that matches your vision.' },
            { n: '02', t: 'Motion', d: 'Veo animates between them into a continuous cinematic video — 4, 8, or 12 seconds, your call.' },
            { n: '03', t: 'Site', d: 'Frames drive a scroll-based 3D scene. Edit copy inline, publish to a subdomain, or push to GitHub.' },
          ].map(s => (
            <div key={s.n} className="rounded-2xl p-7" style={{ background: 'rgba(255,255,255,0.025)', border: '1px solid rgba(255,255,255,0.06)' }}>
              <span className="text-[11px] font-mono" style={{ color: '#00DBE9' }}>{s.n}</span>
              <h3 className="font-bold text-[18px] mt-3 mb-2" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>{s.t}</h3>
              <p className="text-[13px] leading-relaxed" style={{ color: 'rgba(255,255,255,0.5)' }}>{s.d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ═══ DIFFERENTIATORS ═══ */}
      <section id="showcase" className="relative z-10 px-6 md:px-10 pb-28 max-w-6xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            ['Real video, not CSS tricks', 'Backgrounds are generated cinematic video, frame-extracted into a buttery scroll scene.'],
            ['Your product, in the scene', 'Upload a product photo and it becomes the hero of every keyframe.'],
            ['Own the code', 'Download a full Next.js project or one-click push to a fresh GitHub repo.'],
            ['Ship to your domain', 'Publish to {name}.zlevel.app in a click, or connect a custom domain with DNS verification.'],
          ].map(([t, d]) => (
            <div key={t} className="rounded-2xl p-7" style={{ background: 'rgba(255,255,255,0.025)', border: '1px solid rgba(255,255,255,0.06)' }}>
              <h3 className="font-bold text-[16px] mb-2" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>{t}</h3>
              <p className="text-[13px] leading-relaxed" style={{ color: 'rgba(255,255,255,0.5)' }}>{d}</p>
            </div>
          ))}
        </div>
        <div className="text-center mt-14">
          <a href="/dashboard" className="inline-flex items-center gap-2 px-7 py-3 rounded-full text-[14px] font-semibold transition-transform hover:-translate-y-0.5" style={{ background: '#fff', color: '#000' }}>
            Start building <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
          </a>
        </div>
      </section>
    </main>
  )
}

/* ─── Compact style dropdown for the card header ─── */
function StyleSelector({ value, onChange }: { value: string; onChange: (s: string) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative">
      <button
        onClick={() => setOpen(o => !o)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] transition-colors hover:bg-white/[0.05]"
        style={{ border: '1px solid rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.7)' }}
      >
        <span className="w-1.5 h-1.5 rounded-full" style={{ background: '#00DBE9' }} />
        {value}
        <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M6 9l6 6 6-6"/></svg>
      </button>
      {open && (
        <div className="absolute right-0 mt-1.5 w-40 rounded-lg z-30 overflow-hidden py-1" style={{ background: '#0c0c0f', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 16px 40px rgba(0,0,0,0.5)' }}>
          {STYLES.map(s => (
            <button
              key={s}
              onMouseDown={() => { onChange(s); setOpen(false) }}
              className="flex items-center justify-between w-full px-3 py-1.5 text-[11px] text-left transition-colors hover:bg-white/[0.05]"
              style={{ color: value === s ? '#00DBE9' : 'rgba(255,255,255,0.7)' }}
            >
              {s}
              {value === s && <span>✓</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/* ─── Cinematic animated background — layered aurora + drifting orbs + grain ─── */
function CinematicBackground() {
  return (
    <>
      <div className="absolute inset-0 z-0" style={{ background: 'radial-gradient(ellipse 80% 60% at 50% 0%, rgba(46,91,255,0.18), transparent 60%), radial-gradient(ellipse 60% 50% at 80% 30%, rgba(114,0,244,0.14), transparent 55%), radial-gradient(ellipse 70% 60% at 15% 70%, rgba(0,219,233,0.10), transparent 55%)' }} />
      {/* Drifting orbs */}
      <div className="absolute z-0 rounded-full" style={{ top: '-10%', left: '10%', width: '40vw', height: '40vw', background: 'radial-gradient(circle, rgba(46,91,255,0.22), transparent 70%)', filter: 'blur(60px)', animation: 'v2drift1 24s ease-in-out infinite' }} />
      <div className="absolute z-0 rounded-full" style={{ top: '20%', right: '-5%', width: '34vw', height: '34vw', background: 'radial-gradient(circle, rgba(114,0,244,0.20), transparent 70%)', filter: 'blur(70px)', animation: 'v2drift2 30s ease-in-out infinite' }} />
      <div className="absolute z-0 rounded-full" style={{ bottom: '-15%', left: '30%', width: '38vw', height: '38vw', background: 'radial-gradient(circle, rgba(0,219,233,0.14), transparent 70%)', filter: 'blur(80px)', animation: 'v2drift3 36s ease-in-out infinite' }} />
      {/* Vignette + grain */}
      <div className="absolute inset-0 z-0 pointer-events-none" style={{ background: 'radial-gradient(ellipse at center, transparent 40%, rgba(8,8,10,0.7) 100%)' }} />
      <div className="absolute inset-0 z-0 pointer-events-none opacity-[0.035]" style={{ backgroundImage: 'url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'120\' height=\'120\'%3E%3Cfilter id=\'n\'%3E%3CfeTurbulence type=\'fractalNoise\' baseFrequency=\'0.9\' numOctaves=\'3\'/%3E%3C/filter%3E%3Crect width=\'100%25\' height=\'100%25\' filter=\'url(%23n)\'/%3E%3C/svg%3E")' }} />
      <style>{`
        @keyframes v2drift1 { 0%,100% { transform: translate(0,0) scale(1) } 50% { transform: translate(8vw,6vh) scale(1.12) } }
        @keyframes v2drift2 { 0%,100% { transform: translate(0,0) scale(1) } 50% { transform: translate(-6vw,8vh) scale(1.08) } }
        @keyframes v2drift3 { 0%,100% { transform: translate(0,0) scale(1) } 50% { transform: translate(5vw,-7vh) scale(1.15) } }
      `}</style>
    </>
  )
}
