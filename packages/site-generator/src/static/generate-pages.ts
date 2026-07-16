import type { ProjectSpec, StylePreset, SceneConfig, GeneratedFile } from '@zlevel/types'
import { brandSlug, buildFavicon, fontStylesheetUrl, frameFile, LEAD_FORM_JS, type PageLink } from './shared'

/**
 * Secondary pages (multi-page composition).
 *
 * The homepage stays the cinematic scroll showpiece; these are calm,
 * editorial pages that share the same stylesheet, palette, and typography —
 * an About for every site, plus Menu/Services, Pricing, Gallery, and Contact
 * when the spec earns them (see planPages in shared.ts).
 *
 * Design constraints:
 *  - No scroll engine, no main.js — a static banner (a still from the
 *    cinematic footage) + content. Loads instantly, works without JS.
 *  - No .reveal classes: content must be visible with zero scripting.
 *  - Links are plain relative .html files so they behave identically on the
 *    published subdomain, the ZIP export, GitHub Pages, and file://.
 */
export function generateSubPages(
  spec: ProjectSpec,
  preset: StylePreset,
  config: SceneConfig,
  pages: PageLink[],
): GeneratedFile[] {
  const files: GeneratedFile[] = []
  for (const page of pages) {
    const body =
      page.file === 'about.html' ? aboutBody(spec) :
      page.file === 'menu.html' ? menuBody(spec) :
      page.file === 'pricing.html' ? pricingBody(spec) :
      page.file === 'gallery.html' ? galleryBody(spec, config) :
      page.file === 'contact.html' ? contactBody(spec) : ''
    if (!body) continue
    files.push({
      path: page.file,
      content: shell(spec, preset, config, pages, page, body),
      type: 'tsx',
    })
  }
  return files
}

/* ═══ Page shell ═══════════════════════════════════════ */

function shell(
  spec: ProjectSpec,
  preset: StylePreset,
  config: SceneConfig,
  pages: PageLink[],
  page: PageLink,
  body: string,
): string {
  const brand = spec.brandName
  // Each page banners a different still from the shot so the site feels
  // art-directed, not templated.
  const bannerAt: Record<string, number> = {
    'about.html': 0.25, 'menu.html': 0.5, 'pricing.html': 0.7,
    'gallery.html': 0.6, 'contact.html': 0.88,
  }
  const total = Math.max(config.totalFrames, 1)
  const banner = frameFile(Math.min(total - 1, Math.round((bannerAt[page.file] ?? 0.5) * (total - 1))))
  const navLinks = pages
    .map(p => p.file === page.file
      ? `<a href="${p.file}" aria-current="page" style="color:rgba(255,255,255,0.95)">${p.label}</a>`
      : `<a href="${p.file}">${p.label}</a>`)
    .join('\n      ')

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${page.label} — ${brand}</title>
  <meta name="description" content="${spec.subheadline}">
  <meta property="og:title" content="${page.label} — ${brand}">
  <meta property="og:description" content="${spec.subheadline}">
  <meta property="og:type" content="website">
  <meta property="og:image" content="og.jpg">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="${buildFavicon(spec, preset)}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="${fontStylesheetUrl(preset)}" rel="stylesheet">
  <script src="https://cdn.tailwindcss.com"></script>
  <script>tailwind.config={theme:{extend:{fontFamily:{display:['${preset.typography.displayFont}','serif'],body:['${preset.typography.bodyFont}','sans-serif']}}}}</script>
  <link rel="stylesheet" href="style.css">
</head>
<body class="subpage">
  <nav id="nav" class="scrolled"><div class="nav-inner">
    <a href="index.html" class="nav-brand" style="text-decoration:none;color:inherit">${brand}</a>
    <div class="nav-links">
      ${navLinks}
    </div>
  </div></nav>

  <header class="page-hero" style="background-image:linear-gradient(to bottom, rgba(0,0,0,0.55), rgba(0,0,0,0.82)), url('${banner}')">
    <div class="page-hero-inner">
      <p class="text-label mb-4">${brand}</p>
      <h1 class="text-large text-gradient">${page.label}</h1>
    </div>
  </header>

  <main class="page-main">
${body}
  </main>

  <footer class="px-6 md:px-12 lg:px-20 py-10 mt-24" style="border-top:1px solid rgba(255,255,255,0.06)">
    <div class="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
      <a href="index.html" class="font-display text-sm font-semibold" style="text-decoration:none;color:inherit">${brand}</a>
      <div class="flex items-center gap-6">
        ${pages.map(p => `<a href="${p.file}" class="text-xs" style="color:rgba(255,255,255,0.3)">${p.label}</a>`).join('\n        ')}
      </div>
      <span class="text-xs" style="color:rgba(255,255,255,0.2)">&copy; ${new Date().getFullYear()} ${brand}</span>
    </div>
  </footer>
${body.includes('data-zl-lead') ? `  <script>${LEAD_FORM_JS}</script>\n` : ''}</body>
</html>`
}

/* ═══ Page bodies ══════════════════════════════════════ */

const sect = (inner: string, wide = false) => `
    <section class="px-6 md:px-12 lg:px-20 py-14 md:py-20">
      <div class="${wide ? 'max-w-7xl' : 'max-w-3xl'} mx-auto">${inner}</div>
    </section>`

function aboutBody(spec: ProjectSpec): string {
  const timeline = spec.sections.find(s => s.type === 'timeline')
  const features = spec.sections.find(s => s.type.startsWith('features'))
  const team = spec.sections.find(s => s.type === 'team')
  const stats = spec.sections.find(s => s.type.startsWith('stats'))

  const parts: string[] = []
  parts.push(sect(`
        <p class="font-display text-3xl md:text-4xl leading-snug" style="color:rgba(255,255,255,0.9)">${spec.tagline}</p>
        <p class="text-body mt-8 max-w-xl">${spec.subheadline}</p>
        ${spec.ctaSubtext ? `<p class="text-body mt-3 max-w-xl" style="color:rgba(255,255,255,0.35)">${spec.ctaSubtext}</p>` : ''}`))

  if (features?.items?.length) {
    parts.push(sect(`
        <h2 class="text-label mb-10">${features.headline || 'What we stand for'}</h2>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-5">
          ${features.items.map(f => `
          <div class="glass rounded-2xl p-8">
            <h3 class="font-display text-lg font-semibold mb-3">${f.title}</h3>
            <p class="text-[14px] leading-[1.7]" style="color:rgba(255,255,255,0.45)">${f.description}</p>
          </div>`).join('')}
        </div>`, true))
  }

  if (stats?.stats?.length) {
    parts.push(sect(`
        <div class="grid grid-cols-2 md:grid-cols-${Math.min(stats.stats.length, 4)} gap-10">
          ${stats.stats.map(s => `
          <div>
            <div class="font-display text-4xl md:text-5xl font-bold mb-2"><span class="text-gradient">${s.value}${s.suffix}</span></div>
            <p class="text-[13px]" style="color:rgba(255,255,255,0.35)">${s.label}</p>
          </div>`).join('')}
        </div>`, true))
  }

  if (timeline?.items?.length) {
    parts.push(sect(`
        <h2 class="text-label mb-10">${timeline.headline || 'The story'}</h2>
        ${timeline.items.map(m => `
        <div class="mb-10">
          <h3 class="font-display text-lg font-semibold mb-2">${m.title}</h3>
          <p class="text-[14px] leading-[1.7]" style="color:rgba(255,255,255,0.45)">${m.description}</p>
        </div>`).join('')}`))
  }

  if (team?.items?.length) {
    parts.push(sect(`
        <h2 class="text-label mb-10">${team.headline || 'The people'}</h2>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          ${team.items.map(m => `
          <div class="glass rounded-2xl p-8 text-center">
            <div class="team-avatar mx-auto mb-5">${m.title.split(/\s+/).map(w => w.charAt(0)).slice(0, 2).join('').toUpperCase()}</div>
            <h3 class="font-display text-base font-semibold mb-1">${m.title}</h3>
            <p class="text-[13px]" style="color:rgba(255,255,255,0.4)">${m.description}</p>
          </div>`).join('')}
        </div>`, true))
  }

  return parts.join('\n')
}

function menuBody(spec: ProjectSpec): string {
  const menu = spec.sections.find(s => s.type === 'menu')
  const location = spec.sections.find(s => s.type === 'location')
  if (!menu?.items?.length) return ''

  const parts: string[] = []
  parts.push(sect(`
        ${menu.subtext ? `<p class="text-body mb-14 max-w-md">${menu.subtext}</p>` : ''}
        <div class="menu-list">
          ${menu.items.map(m => `
          <div class="menu-row">
            <div class="menu-row-head">
              <h3 class="menu-title">${m.title}</h3>
              <span class="menu-dots"></span>
              ${m.price ? `<span class="menu-price">${m.price}</span>` : ''}
            </div>
            <p class="menu-desc">${m.description}</p>
          </div>`).join('')}
        </div>
        <div class="mt-16"><a href="contact.html" class="btn-primary">${spec.ctaText}</a></div>`))

  if (location?.items?.length) {
    parts.push(sect(`
        <div class="glass rounded-2xl p-8 md:p-10">
          ${location.items.map(f => `
          <div class="loc-row"><span class="loc-label">${f.title}</span><span class="loc-value">${f.description}</span></div>`).join('')}
        </div>`))
  }

  return parts.join('\n')
}

function pricingBody(spec: ProjectSpec): string {
  const pricing = spec.sections.find(s => s.type === 'pricing')
  if (!pricing?.pricing?.length) return ''
  return sect(`
        ${pricing.subtext ? `<p class="text-body mb-14 max-w-md">${pricing.subtext}</p>` : ''}
        <div class="grid grid-cols-1 md:grid-cols-${Math.min(pricing.pricing.length, 3)} gap-4">
          ${pricing.pricing.map(p => `
          <div class="glass rounded-2xl p-8 ${p.popular ? 'ring-1 ring-white/15' : ''}" ${p.popular ? 'style="background:rgba(255,255,255,0.05)"' : ''}>
            ${p.popular ? `<span class="inline-block text-[9px] uppercase tracking-[0.15em] font-semibold px-3 py-1 rounded-full mb-6" style="background:var(--accent);color:#000">Popular</span>` : ''}
            <h3 class="font-display text-lg font-semibold">${p.name}</h3>
            <div class="flex items-baseline gap-1 my-6"><span class="font-display text-4xl font-bold">${p.price}</span>${p.period ? `<span class="text-sm" style="color:rgba(255,255,255,0.35)">${p.period}</span>` : ''}</div>
            <ul class="space-y-3 mb-8">${p.features.map(f => `<li class="flex items-center gap-2.5 text-[13px]" style="color:rgba(255,255,255,0.6)">${f}</li>`).join('')}</ul>
            <a href="contact.html" class="${p.popular ? 'btn-primary' : 'btn-glass'} w-full text-center justify-center">${p.cta}</a>
          </div>`).join('')}
        </div>`, true)
}

function galleryBody(spec: ProjectSpec, config: SceneConfig): string {
  const total = Math.max(config.totalFrames, 1)
  const count = Math.min(12, total)
  const picks = Array.from({ length: count }, (_, i) =>
    Math.min(total - 1, Math.round((0.06 + (i / Math.max(count - 1, 1)) * 0.88) * (total - 1))))
  return sect(`
        <div class="gallery-grid gallery-grid-lg">
          ${picks.map((f, i) => `
          <div class="gallery-tile"><img loading="lazy" src="${frameFile(f)}" alt="${spec.brandName} — scene ${i + 1}"></div>`).join('')}
        </div>`, true)
}

function contactBody(spec: ProjectSpec): string {
  const contact = spec.sections.find(s => s.type.startsWith('contact'))
  const location = spec.sections.find(s => s.type === 'location')
  const email = `hello@${brandSlug(spec.brandName)}.com`

  return sect(`
        <div class="grid grid-cols-1 lg:grid-cols-[5fr_7fr] gap-14 lg:gap-20">
          <div>
            <p class="font-display text-2xl md:text-3xl leading-snug mb-6" style="color:rgba(255,255,255,0.9)">${contact?.headline || 'Get in touch'}</p>
            <p class="text-body mb-10 max-w-sm">${contact?.subtext || 'We reply to every message.'}</p>
            <p class="text-sm mb-8" style="color:rgba(255,255,255,0.5)">${email}</p>
            ${location?.items?.length ? `
            <div class="glass rounded-2xl p-7">
              ${location.items.map(f => `<div class="loc-row"><span class="loc-label">${f.title}</span><span class="loc-value">${f.description}</span></div>`).join('')}
            </div>` : ''}
          </div>
          <form class="space-y-5" data-zl-lead data-zl-fallback="${email}">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div><label class="text-[11px] tracking-wider block mb-2" style="color:rgba(255,255,255,0.35)">Name</label><input type="text" name="name" placeholder="Your name" class="glass w-full px-4 py-4 rounded-xl text-sm bg-transparent outline-none transition-all focus:border-white/20"></div>
              <div><label class="text-[11px] tracking-wider block mb-2" style="color:rgba(255,255,255,0.35)">Email</label><input type="email" name="email" required placeholder="you@example.com" class="glass w-full px-4 py-4 rounded-xl text-sm bg-transparent outline-none transition-all focus:border-white/20"></div>
            </div>
            <div><label class="text-[11px] tracking-wider block mb-2" style="color:rgba(255,255,255,0.35)">Message</label><textarea rows="5" name="message" placeholder="Tell us what you're looking for…" class="glass w-full px-4 py-4 rounded-xl text-sm bg-transparent outline-none transition-all focus:border-white/20 resize-none"></textarea></div>
            <input type="text" name="company" class="lead-hp" tabindex="-1" autocomplete="off" aria-hidden="true">
            <p class="lead-status" role="alert" style="display:none"></p>
            <button type="submit" class="btn-primary w-full justify-center">Send message</button>
          </form>
        </div>`, true)
}
