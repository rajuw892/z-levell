import type { ProjectSpec, StylePreset, GeneratedFile } from '@zlevel/types'
import type { PageLink } from '../static/shared'

/**
 * Secondary pages for the Next.js export (multi-page parity with the
 * published static site). Server components — calm editorial pages that
 * share the exported theme; the cinematic scroll stays on the homepage.
 * Routes drop the static build's `.html`: about.html → /about.
 */

const esc = (s: string) => (s ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, ' ')

export function generateSubPageFiles(
  spec: ProjectSpec,
  preset: StylePreset,
  pages: PageLink[],
  frameCount = 192,
): GeneratedFile[] {
  const files: GeneratedFile[] = []
  for (const page of pages) {
    const route = page.file.replace(/\.html$/, '')
    const body =
      route === 'about' ? aboutJsx(spec) :
      route === 'menu' ? menuJsx(spec, preset) :
      route === 'pricing' ? pricingJsx(spec, preset) :
      route === 'gallery' ? galleryJsx(spec, frameCount) :
      route === 'contact' ? contactJsx(spec) : ''
    if (!body) continue
    files.push({
      path: `app/${route}/page.tsx`,
      content: pageTsx(spec, preset, pages, page, route, body, frameCount),
      type: 'tsx',
    })
  }
  return files
}

function bannerFrame(route: string, frameCount: number): string {
  const at: Record<string, number> = { about: 0.25, menu: 0.5, pricing: 0.7, gallery: 0.6, contact: 0.88 }
  const total = Math.max(frameCount, 1)
  const i = Math.min(total - 1, Math.round((at[route] ?? 0.5) * (total - 1)))
  return `/frames/frame-${String(i + 1).padStart(4, '0')}.webp`
}

function pageTsx(
  spec: ProjectSpec,
  preset: StylePreset,
  pages: PageLink[],
  page: PageLink,
  route: string,
  body: string,
  frameCount: number,
): string {
  const brand = esc(spec.brandName)
  const links = pages.map(p => {
    const href = '/' + p.file.replace(/\.html$/, '')
    return `<Link href="${href}" className="hover:text-white transition-colors"${p.file === page.file ? ' style={{ color: "rgba(255,255,255,0.95)" }}' : ''}>${p.label}</Link>`
  }).join('\n          ')

  return `import Link from 'next/link'

export const metadata = {
  title: '${page.label} — ${brand}',
  description: '${esc(spec.subheadline)}',
}

export default function ${cap(route)}Page() {
  return (
    <main style={{ background: '${preset.palette.background}', minHeight: '100vh' }}>
      <nav className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-8 py-5 backdrop-blur-md" style={{ background: 'rgba(10,10,10,0.6)' }}>
        <Link href="/" className="text-lg font-semibold tracking-tight" style={{ fontFamily: 'var(--font-display)' }}>${brand}</Link>
        <div className="hidden md:flex items-center gap-8 text-sm" style={{ color: 'rgba(255,255,255,0.55)' }}>
          ${links}
        </div>
      </nav>

      <header
        className="flex items-end"
        style={{
          minHeight: 'clamp(280px, 42vh, 460px)',
          padding: '120px 24px 56px',
          backgroundImage: 'linear-gradient(to bottom, rgba(0,0,0,0.55), rgba(0,0,0,0.82)), url(${bannerFrame(route, frameCount)})',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        <div className="max-w-7xl mx-auto w-full">
          <p className="text-[11px] uppercase tracking-[0.25em] mb-4" style={{ color: '${preset.palette.accent}' }}>${brand}</p>
          <h1 className="text-5xl md:text-6xl font-semibold" style={{ fontFamily: 'var(--font-display)' }}>${page.label}</h1>
        </div>
      </header>

${body}

      <footer className="px-8 py-10 mt-24" style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4 text-xs" style={{ color: 'rgba(255,255,255,0.3)' }}>
          <Link href="/" className="text-sm font-semibold" style={{ fontFamily: 'var(--font-display)', color: 'rgba(255,255,255,0.9)' }}>${brand}</Link>
          <span>&copy; ${new Date().getFullYear()} ${brand}</span>
        </div>
      </footer>
    </main>
  )
}
`
}

/* ═══ Page bodies (server-rendered JSX strings) ═══ */

const wrap = (inner: string, wide = false) => `      <section className="px-6 md:px-12 py-14 md:py-20">
        <div className="${wide ? 'max-w-7xl' : 'max-w-3xl'} mx-auto">
${inner}
        </div>
      </section>`

function aboutJsx(spec: ProjectSpec): string {
  const features = spec.sections.find(s => s.type.startsWith('features'))
  const parts: string[] = []
  parts.push(wrap(`          <p className="text-3xl md:text-4xl leading-snug" style={{ fontFamily: 'var(--font-display)', color: 'rgba(255,255,255,0.9)' }}>${esc(spec.tagline)}</p>
          <p className="mt-8 max-w-xl text-[15px] leading-relaxed" style={{ color: 'rgba(255,255,255,0.45)' }}>${esc(spec.subheadline)}</p>`))
  if (features?.items?.length) {
    parts.push(wrap(`          <h2 className="text-[11px] uppercase tracking-[0.25em] mb-10" style={{ color: 'rgba(255,255,255,0.35)' }}>${esc(features.headline || 'What we stand for')}</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
${features.items.map(f => `            <div className="rounded-2xl p-8" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
              <h3 className="text-lg font-semibold mb-3" style={{ fontFamily: 'var(--font-display)' }}>${esc(f.title)}</h3>
              <p className="text-sm leading-relaxed" style={{ color: 'rgba(255,255,255,0.45)' }}>${esc(f.description)}</p>
            </div>`).join('\n')}
          </div>`, true))
  }
  return parts.join('\n')
}

function menuJsx(spec: ProjectSpec, preset: StylePreset): string {
  const menu = spec.sections.find(s => s.type === 'menu')
  if (!menu?.items?.length) return ''
  return wrap(`${menu.subtext ? `          <p className="mb-14 max-w-md text-[15px]" style={{ color: 'rgba(255,255,255,0.45)' }}>${esc(menu.subtext)}</p>\n` : ''}          <div className="space-y-10">
${menu.items.map(m => `            <div>
              <div className="flex items-baseline gap-3">
                <h3 className="text-lg md:text-xl font-semibold whitespace-nowrap" style={{ fontFamily: 'var(--font-display)' }}>${esc(m.title)}</h3>
                <span className="flex-1 border-b border-dotted -translate-y-1" style={{ borderColor: 'rgba(255,255,255,0.18)' }} />
                ${m.price ? `<span className="font-semibold whitespace-nowrap" style={{ fontFamily: 'var(--font-display)', color: '${preset.palette.accent}' }}>${esc(m.price)}</span>` : ''}
              </div>
              <p className="mt-2 text-sm leading-relaxed max-w-[46ch]" style={{ color: 'rgba(255,255,255,0.45)' }}>${esc(m.description)}</p>
            </div>`).join('\n')}
          </div>`)
}

function pricingJsx(spec: ProjectSpec, preset: StylePreset): string {
  const pricing = spec.sections.find(s => s.type === 'pricing')
  if (!pricing?.pricing?.length) return ''
  return wrap(`          <div className="grid grid-cols-1 md:grid-cols-${Math.min(pricing.pricing.length, 3)} gap-4">
${pricing.pricing.map(p => `            <div className="rounded-2xl p-8" style={{ background: 'rgba(255,255,255,${p.popular ? '0.06' : '0.04'})', border: '1px solid rgba(255,255,255,${p.popular ? '0.16' : '0.08'})' }}>
              <h3 className="text-lg font-semibold" style={{ fontFamily: 'var(--font-display)' }}>${esc(p.name)}</h3>
              <div className="flex items-baseline gap-1 my-6"><span className="text-4xl font-bold" style={{ fontFamily: 'var(--font-display)' }}>${esc(p.price)}</span>${p.period ? `<span className="text-sm" style={{ color: 'rgba(255,255,255,0.35)' }}>${esc(p.period)}</span>` : ''}</div>
              <ul className="space-y-3 mb-4 text-[13px]" style={{ color: 'rgba(255,255,255,0.6)' }}>
${p.features.map(f => `                <li>${esc(f)}</li>`).join('\n')}
              </ul>
            </div>`).join('\n')}
          </div>`, true)
}

function galleryJsx(spec: ProjectSpec, frameCount: number): string {
  const total = Math.max(frameCount, 1)
  const count = Math.min(12, total)
  const picks = Array.from({ length: count }, (_, i) =>
    Math.min(total - 1, Math.round((0.06 + (i / Math.max(count - 1, 1)) * 0.88) * (total - 1))))
  return wrap(`          <div className="grid grid-cols-2 md:grid-cols-3 gap-3.5">
${picks.map((f, i) => `            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/frames/frame-${String(f + 1).padStart(4, '0')}.webp" alt="${esc(spec.brandName)} — scene ${i + 1}" loading="lazy" className="w-full rounded-2xl object-cover${i % 5 === 0 ? ' col-span-2' : ''}" />`).join('\n')}
          </div>`, true)
}

function contactJsx(spec: ProjectSpec): string {
  const contact = spec.sections.find(s => s.type.startsWith('contact'))
  const location = spec.sections.find(s => s.type === 'location')
  const email = `hello@${(spec.brandName || 'studio').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '')}.com`
  return wrap(`          <p className="text-2xl md:text-3xl leading-snug mb-6" style={{ fontFamily: 'var(--font-display)', color: 'rgba(255,255,255,0.9)' }}>${esc(contact?.headline || 'Get in touch')}</p>
          <p className="mb-8 max-w-sm text-[15px]" style={{ color: 'rgba(255,255,255,0.45)' }}>${esc(contact?.subtext || 'We reply to every message.')}</p>
          <a href="mailto:${email}" className="text-sm underline" style={{ color: 'rgba(255,255,255,0.7)' }}>${email}</a>
${location?.items?.length ? `          <div className="rounded-2xl p-7 mt-10 max-w-md" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
${location.items.map((f, i) => `            <div className="flex justify-between gap-6 py-3" style={{ borderBottom: ${i < (location.items!.length - 1)} ? '1px solid rgba(255,255,255,0.06)' : 'none' }}>
              <span className="text-[11px] uppercase tracking-[0.12em] pt-0.5" style={{ color: 'rgba(255,255,255,0.35)' }}>${esc(f.title)}</span>
              <span className="text-sm text-right" style={{ color: 'rgba(255,255,255,0.75)' }}>${esc(f.description)}</span>
            </div>`).join('\n')}
          </div>` : ''}`)
}

function cap(s: string): string { return s.charAt(0).toUpperCase() + s.slice(1) }
