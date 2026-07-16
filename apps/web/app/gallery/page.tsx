import type { Metadata } from 'next'
import { createAdminSupabase } from '@/lib/supabase/server'
import { RemixButton } from './RemixButton'

export const metadata: Metadata = {
  title: 'Gallery — cinematic 3D sites',
  description: 'Real sites built with Z-Level — cinematic, scroll-driven, and fully exportable. Remix any one to start your own.',
}

// Revalidate every 5 min — the gallery is public + indexable, no per-request auth.
export const revalidate = 300

type GallerySite = { id: string; slug: string | null; published_url: string | null; spec: { brandName?: string; headline?: string; tagline?: string } | null }

async function loadSites(): Promise<GallerySite[]> {
  // Resilient: a missing DB env (e.g. build-time prerender) degrades to empty
  // rather than failing the page/build.
  try {
    const admin = createAdminSupabase()
    const { data } = await admin
      .from('projects')
      .select('id, slug, published_url, spec')
      .eq('is_public', true)
      .order('updated_at', { ascending: false })
      .limit(60)
    return ((data ?? []) as GallerySite[]).filter(s => s.published_url)
  } catch {
    return []
  }
}

export default async function GalleryPage() {
  const sites = await loadSites()

  return (
    <div className="min-h-screen" style={{ background: '#0a0a0c', color: '#fff' }}>
      <header className="border-b border-white/10">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <a href="/" className="text-xl font-black tracking-tighter">Z-Level</a>
          <a href="/studio" className="px-4 py-2 rounded-lg text-[13px] font-semibold" style={{ background: 'linear-gradient(135deg,#2e5bff,#00dbe9)', color: '#001356' }}>Start building</a>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-16">
        <div className="text-center mb-14">
          <h1 className="text-4xl md:text-5xl font-black tracking-tight mb-3">Built with Z-Level</h1>
          <p className="text-zinc-400 max-w-xl mx-auto">Cinematic, scroll-driven 3D sites — generated from a prompt, with real exportable code. Remix any one to make it yours.</p>
        </div>

        {sites.length === 0 ? (
          <div className="text-center py-24">
            <p className="text-zinc-500 mb-6">No published sites yet — be the first.</p>
            <a href="/studio" className="px-5 py-3 rounded-xl text-[13px] font-bold" style={{ background: 'linear-gradient(135deg,#2e5bff,#00dbe9)', color: '#001356' }}>Build yours</a>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {sites.map(s => {
              const brand = s.spec?.brandName || s.spec?.headline || 'Untitled'
              const thumb = `${s.published_url}/frames/frame-0001.jpg`
              return (
                <div key={s.id} className="rounded-2xl overflow-hidden flex flex-col" style={{ background: '#141416', border: '1px solid rgba(255,255,255,0.08)' }}>
                  <a href={s.published_url!} target="_blank" rel="noreferrer" className="block aspect-video relative overflow-hidden group">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={thumb} alt={brand} loading="lazy" className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" style={{ background: '#1c1b1c' }} />
                  </a>
                  <div className="p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-[14px] truncate">{brand}</p>
                      {s.spec?.tagline && <p className="text-[11px] text-zinc-500 truncate">{s.spec.tagline}</p>}
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <a href={s.published_url!} target="_blank" rel="noreferrer" className="text-[12px] text-zinc-400 hover:text-white">View</a>
                      <RemixButton projectId={s.id} />
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </main>
    </div>
  )
}
