import type { ProjectSpec, StylePreset, SceneConfig } from '@zlevel/types'
import { brandSlug, buildFavicon, fontStylesheetUrl, frameFile, type PageLink } from './shared'

export function generateIndexHtml(spec: ProjectSpec, preset: StylePreset, config: SceneConfig, pages: PageLink[] = []): string {
  const fontUrl = fontStylesheetUrl(preset)
  const sections = buildSections(spec, preset, config, pages)
  const favicon = buildFavicon(spec, preset)
  // Nav: secondary pages (About/Menu/…) get real links; Contact stays an
  // on-page anchor since the homepage always ends with the contact section.
  const navPages = pages.filter(p => p.file !== 'contact.html').slice(0, 3)
    .map(p => `<a href="${p.file}">${p.label}</a>`).join('\n      ')

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${spec.brandName} — ${spec.tagline}</title>
  <meta name="description" content="${spec.subheadline}">
  <meta property="og:title" content="${spec.brandName} — ${spec.tagline}">
  <meta property="og:description" content="${spec.subheadline}">
  <meta property="og:type" content="website">
  <meta property="og:image" content="og.jpg">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="${favicon}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="${fontUrl}" rel="stylesheet">
  <script src="https://cdn.tailwindcss.com"></script>
  <script>tailwind.config={theme:{extend:{fontFamily:{display:['${preset.typography.displayFont}','serif'],body:['${preset.typography.bodyFont}','sans-serif']}}}}</script>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <canvas id="scroll-canvas"></canvas>
  <div id="scene-overlay">
    <div class="ov-color"></div>
    <div class="ov-vignette"></div>
    <div class="ov-top"></div>
    <div class="ov-bottom"></div>
    <div class="ov-grain"></div>
    <div class="ov-scanlines"></div>
  </div>
  <canvas id="glow-canvas"></canvas>
  ${['nebula', 'forge', 'chrome'].includes(preset.id) ? '<canvas id="particle-canvas"></canvas>' : ''}
  <div id="cursor-glow"></div>
  <div id="loader"><div class="loader-inner">
    <div class="loader-z">Z</div>
    <div class="loader-bar"><div class="loader-fill"></div></div>
  </div></div>

  <!-- Nav -->
  <nav id="nav"><div class="nav-inner">
    <span class="nav-brand">${spec.brandName}</span>
    <div class="nav-links">
      ${navPages || '<a href="#features">Features</a>\n      <a href="#showcase">Showcase</a>'}
      <a href="#contact">Contact</a>
      <a href="#cta" class="nav-cta">${spec.ctaText}</a>
    </div>
  </div></nav>

  <main id="content">
${sections}
  </main>

  <script>window.SCENE_CONFIG={totalFrames:${config.totalFrames},scrollMultiplier:${config.scrollMultiplier},parallaxDepth:${config.depthLayers.length > 1 ? 1 - config.depthLayers[config.depthLayers.length - 1].parallaxFactor : 0},accentColor:'${preset.palette.accent}',presetId:'${preset.id}'};</script>
  <script src="main.js"></script>
</body>
</html>`
}

/** Hero CTA buttons (reused across variants). */
function heroCtas(spec: ProjectSpec, single = false): string {
  const primary = `<a href="#cta" class="btn-primary">${spec.ctaText}<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M5 12h14M12 5l7 7-7 7"/></svg></a>`
  return single ? primary : `${primary}<a href="#features" class="btn-glass">Explore</a>`
}

/**
 * HERO — five distinct compositions selected by preset.layout.heroVariant.
 * This is the strongest "these sites look different" lever, so each preset's
 * hero reads as a different design, not the same centered block recolored.
 */
function buildHero(spec: ProjectSpec, preset: StylePreset): string {
  const brand = spec.brandName
  const year = new Date().getFullYear()
  const v = preset.layout.heroVariant
  const accents = `<div class="hero-accent-1"></div><div class="hero-accent-2"></div><div class="hero-accent-3"></div>`
  const bottom = `
      <div class="hero-bottom"><div class="hero-bottom-inner">
        <span class="hero-bottom-label">Scroll to explore</span>
        <div class="scroll-indicator"><div class="scroll-mouse"><div class="scroll-dot"></div></div></div>
        <span class="hero-bottom-label hide-mobile">${brand} &copy; ${year}</span>
      </div></div>`

  if (v === 'split-left' || v === 'split-right') {
    return `
    <!-- ═══ HERO (split) ═══ -->
    <section id="hero" class="relative min-h-[130vh] overflow-hidden hero-${v}">
      <div class="hero-overlay"></div>${accents}
      <div class="hero-split">
        <div class="hero-split-inner" style="perspective:1200px">
          <div class="hero-badge reveal-3d" data-delay="0"><span class="hero-badge-dot"></span><span>${spec.tagline}</span></div>
          <h1 class="hero-headline hero-headline-split reveal-3d" data-delay="0.15"><span class="hero-headline-text">${spec.headline}</span></h1>
          <div class="hero-line hero-line-start reveal" data-delay="0.35"></div>
          <p class="hero-sub hero-sub-start reveal" data-delay="0.4">${spec.subheadline}</p>
          <div class="hero-cta hero-cta-start reveal" data-delay="0.55">${heroCtas(spec)}</div>
        </div>
      </div>${bottom}
    </section>`
  }

  if (v === 'fullbleed') {
    return `
    <!-- ═══ HERO (fullbleed) ═══ -->
    <section id="hero" class="relative min-h-[130vh] overflow-hidden">
      <div class="hero-overlay"></div>
      <div class="hero-bg-text hero-bg-text-full">${brand.toUpperCase()}</div>
      <div class="hero-fullbleed">
        <div class="hero-badge reveal" data-delay="0"><span class="hero-badge-dot"></span><span>${spec.tagline}</span></div>
        <h1 class="hero-headline hero-headline-full reveal-3d" data-delay="0.1"><span class="hero-headline-text">${spec.headline}</span></h1>
        <div class="hero-fullbleed-row reveal" data-delay="0.4">
          <p class="hero-sub hero-sub-full">${spec.subheadline}</p>
          <div class="hero-cta">${heroCtas(spec)}</div>
        </div>
      </div>${bottom}
    </section>`
  }

  if (v === 'minimal') {
    return `
    <!-- ═══ HERO (minimal) ═══ -->
    <section id="hero" class="relative min-h-[130vh] overflow-hidden">
      <div class="hero-overlay"></div>
      <div class="hero-center">
        <div class="hero-content hero-minimal" style="perspective:1200px">
          <div class="hero-badge reveal" data-delay="0"><span class="hero-badge-dot"></span><span>${spec.tagline}</span></div>
          <h1 class="hero-headline hero-headline-min reveal" data-delay="0.15"><span class="hero-headline-text">${spec.headline}</span></h1>
          <p class="hero-sub reveal" data-delay="0.3">${spec.subheadline}</p>
          <div class="hero-cta reveal" data-delay="0.45" style="justify-content:center">${heroCtas(spec, true)}</div>
        </div>
      </div>${bottom}
    </section>`
  }

  // centered (default)
  return `
    <!-- ═══ HERO (centered) ═══ -->
    <section id="hero" class="relative min-h-[130vh] overflow-hidden">
      <div class="hero-overlay"></div>${accents}
      <div class="bg-text hero-bg-text" style="top:8vh; left:50%; transform:translateX(-50%)">${brand.toUpperCase()}</div>
      <div class="hero-center">
        <div class="hero-content" style="perspective:1200px">
          <div class="hero-badge reveal-3d" data-delay="0"><span class="hero-badge-dot"></span><span>${spec.tagline}</span></div>
          <h1 class="hero-headline reveal-3d" data-delay="0.15"><span class="hero-headline-text">${spec.headline}</span></h1>
          <div class="hero-line reveal" data-delay="0.35"></div>
          <p class="hero-sub reveal" data-delay="0.4">${spec.subheadline}</p>
          <div class="hero-cta reveal" data-delay="0.55">${heroCtas(spec)}</div>
        </div>
      </div>${bottom}
    </section>`
}

/**
 * FEATURES — four layouts selected by preset.layout.featureVariant
 * (icon-grid · bento-grid · alternating · numbered-list).
 */
function buildFeatures(section: ProjectSpec['sections'][number], preset: StylePreset): string {
  const items: any[] = (section as any).items || []
  const v = preset.layout.featureVariant
  const label = section.type === 'features' ? 'Capabilities' : 'What we do'
  const header = `
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-12 mb-20 md:mb-32">
          <div>
            <p class="text-label mb-5 reveal">${label}</p>
            <h2 class="text-large text-gradient reveal" data-delay="0.1">${section.headline}</h2>
          </div>
          <div class="lg:flex lg:items-end"><p class="text-body max-w-md reveal" data-delay="0.2">${section.subtext}</p></div>
        </div>`
  const n = (i: number) => String(i + 1).padStart(2, '0')

  if (v === 'numbered-list') {
    return `
    <!-- ═══ FEATURES (numbered) ═══ -->
    <section id="features" class="section-gap-lg px-6 md:px-12 lg:px-20 relative">
      <div class="max-w-5xl mx-auto">${header}
        <div class="feat-list">
          ${items.map((item, i) => `
          <div class="feat-row reveal" data-delay="${i * 0.06}">
            <span class="feat-num">${n(i)}</span>
            <div class="feat-row-body"><h3 class="feat-row-title">${item.title}</h3><p class="feat-row-desc">${item.description}</p></div>
          </div>`).join('')}
        </div>
      </div>
    </section>`
  }

  if (v === 'alternating') {
    return `
    <!-- ═══ FEATURES (alternating) ═══ -->
    <section id="features" class="section-gap-lg px-6 md:px-12 lg:px-20 relative">
      <div class="max-w-7xl mx-auto">${header}
        <div class="feat-alt">
          ${items.map((item, i) => `
          <div class="feat-alt-row ${i % 2 ? 'feat-alt-rev' : ''} reveal" data-delay="0.1">
            <div class="feat-alt-visual glass"><span class="feat-alt-num">${n(i)}</span><div class="feat-alt-glow"></div></div>
            <div class="feat-alt-text"><h3 class="font-display text-2xl md:text-3xl font-semibold mb-4 leading-snug">${item.title}</h3><p class="text-body">${item.description}</p></div>
          </div>`).join('')}
        </div>
      </div>
    </section>`
  }

  if (v === 'bento-grid') {
    return `
    <!-- ═══ FEATURES (bento) ═══ -->
    <section id="features" class="section-gap-lg px-6 md:px-12 lg:px-20 relative">
      <div class="max-w-7xl mx-auto">${header}
        <div class="grid grid-cols-1 md:grid-cols-3 gap-4 feat-bento">
          ${items.map((item, i) => `
          <div class="glass rounded-2xl p-8 md:p-10 card-hover reveal-3d group ${i === 0 ? 'md:col-span-2 md:row-span-2' : ''}" data-delay="${i * 0.08}">
            <div class="flex items-center justify-between mb-8"><span class="text-[11px] font-mono tracking-wider" style="color:rgba(255,255,255,0.25)">${n(i)}</span><div class="card-accent"></div></div>
            <h3 class="font-display ${i === 0 ? 'text-2xl md:text-3xl' : 'text-xl'} font-semibold mb-4 leading-snug">${item.title}</h3>
            <p class="text-[14px] leading-[1.7]" style="color:rgba(255,255,255,0.45)">${item.description}</p>
          </div>`).join('')}
        </div>
      </div>
    </section>`
  }

  // icon-grid (default) — three-column card grid
  return `
    <!-- ═══ FEATURES (grid) ═══ -->
    <section id="features" class="section-gap-lg px-6 md:px-12 lg:px-20 relative">
      <div class="max-w-7xl mx-auto">${header}
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          ${items.map((item, i) => `
          <div class="glass rounded-2xl p-8 md:p-10 card-hover reveal-3d group" data-delay="${i * 0.1}" style="transition-delay:${i * 100}ms">
            <div class="flex items-center justify-between mb-8"><span class="text-[11px] font-mono tracking-wider" style="color:rgba(255,255,255,0.25)">${n(i)}</span><div class="card-accent"></div></div>
            <h3 class="font-display text-xl font-semibold mb-4 leading-snug">${item.title}</h3>
            <p class="text-[14px] leading-[1.7]" style="color:rgba(255,255,255,0.45)">${item.description}</p>
          </div>`).join('')}
        </div>
      </div>
    </section>`
}

function buildSections(spec: ProjectSpec, preset: StylePreset, config: SceneConfig, pages: PageLink[] = []): string {
  const parts: string[] = []
  const brand = spec.brandName
  const pageFor = (file: string) => pages.find(p => p.file === file)

  // ═══ HERO — composition chosen by preset.layout.heroVariant
  parts.push(buildHero(spec, preset))

  // ═══ REMAINING SECTIONS
  for (const section of spec.sections) {
    if (section.type.startsWith('hero')) continue

    if (section.type === 'logos-marquee') {
      // Only render real partner/client names from the spec — never ship the
      // "Acme Corp / Cyberdyne" placeholder brands a new site can't claim.
      const logos = (section.items ?? []).map(i => i.title).filter(Boolean)
      if (logos.length) {
        const track = [...logos, ...logos] // duplicate for a seamless marquee loop
        parts.push(`
    <!-- ═══ LOGOS ═══ -->
    <section class="py-16 overflow-hidden">
      <p class="text-center text-label mb-8">${section.headline || 'Trusted by'}</p>
      <div class="marquee"><div class="marquee-track">
        ${track.map(n => `<span class="font-display text-xl font-semibold tracking-wide" style="color:rgba(255,255,255,0.1)">${n}</span>`).join('')}
      </div></div>
    </section>`)
      }
    }

    if (section.type === 'features' || section.type.startsWith('features')) {
      parts.push(buildFeatures(section, preset))
    }

    if (section.type === 'showcase' || section.type.startsWith('showcase')) {
      // Side tiles come from the spec's items (real feature/pillar names); with
      // no items the media tile spans full width — no "Design System" filler.
      const tiles = (section.items ?? []).slice(0, 2)
      const sideTiles = tiles.length ? `
          <div class="md:col-span-4 grid gap-4">
            ${tiles.map((t, i) => `<div class="glass rounded-2xl p-6 flex flex-col justify-end min-h-[140px]">
              <p class="text-[11px] tracking-wider mb-2" style="color:var(--accent)">0${i + 1}</p>
              <p class="text-sm font-medium">${t.title}</p>
            </div>`).join('')}
          </div>` : ''
      const mainSpan = tiles.length ? 'md:col-span-8' : 'md:col-span-12'
      parts.push(`
    <!-- ═══ SHOWCASE ═══ -->
    <section id="showcase" class="section-gap-lg px-6 md:px-12 lg:px-20 overflow-hidden relative">
      <div class="max-w-7xl mx-auto">
        <div class="text-center mb-16 md:mb-24">
          <p class="text-label mb-5 reveal">Showcase</p>
          <h2 class="text-large text-gradient reveal" data-delay="0.1">${section.headline}</h2>
          <p class="text-body max-w-lg mx-auto mt-5 reveal" data-delay="0.2">${section.subtext}</p>
        </div>

        <!-- Bento showcase grid -->
        <div class="grid grid-cols-1 md:grid-cols-12 gap-4 reveal-scale" data-delay="0.3">
          <div class="${mainSpan} glass rounded-2xl aspect-[16/9] relative overflow-hidden group">
            <div class="absolute inset-0" style="background:radial-gradient(ellipse at 30% 50%, rgba(var(--accent-rgb),0.08), transparent 70%)"></div>
            <div class="absolute inset-0 flex items-center justify-center">
              <div class="w-20 h-20 rounded-full flex items-center justify-center glass group-hover:scale-110 transition-transform duration-500"><svg width="28" height="28" viewBox="0 0 24 24" fill="rgba(255,255,255,0.8)"><path d="M8 5v14l11-7z"/></svg></div>
            </div>
          </div>${sideTiles}
        </div>
      </div>
    </section>`)
    }

    if ((section.type === 'stats' || section.type === 'stats-counter') && section.stats?.length) {
      parts.push(`
    <!-- ═══ STATS ═══ -->
    <section id="stats" class="section-gap px-6 md:px-12 lg:px-20">
      <div class="max-w-7xl mx-auto">
        <div class="divider mb-16"></div>
        <div class="grid grid-cols-2 md:grid-cols-4 gap-10 md:gap-16">
          ${section.stats.map((s, i) => `
          <div class="reveal" data-delay="${i * 0.08}">
            <div class="font-display text-5xl md:text-6xl lg:text-7xl font-bold mb-3 counter-value" data-target="${s.value}" data-suffix="${s.suffix}">
              <span class="text-gradient">${s.value}${s.suffix}</span>
            </div>
            <p class="text-[13px]" style="color:rgba(255,255,255,0.35)">${s.label}</p>
          </div>`).join('')}
        </div>
        <div class="divider mt-16"></div>
      </div>
    </section>`)
    }

    if ((section.type === 'testimonials' || section.type === 'testimonials-single') && section.testimonials?.length) {
      const t = section.testimonials[0]
      parts.push(`
    <!-- ═══ TESTIMONIAL ═══ -->
    <section id="testimonials" class="section-gap-lg px-6 md:px-12 lg:px-20">
      <div class="max-w-4xl mx-auto reveal-3d">
        <div class="text-center">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="rgba(255,255,255,0.06)" class="mx-auto mb-12"><path d="M14.017 21v-7.391c0-5.704 3.731-9.57 8.983-10.609l.995 2.151c-2.432.917-3.995 3.638-3.995 5.849h4v10h-9.983zm-14.017 0v-7.391c0-5.704 3.748-9.57 9-10.609l.996 2.151c-2.433.917-3.996 3.638-3.996 5.849h3.983v10h-9.983z"/></svg>
          <blockquote class="font-display text-2xl md:text-4xl lg:text-5xl leading-[1.15] mb-12" style="color:rgba(255,255,255,0.85);letter-spacing:-0.02em">
            &ldquo;${t.quote}&rdquo;
          </blockquote>
          <div class="flex items-center justify-center gap-4">
            <div class="w-12 h-12 rounded-full" style="background:linear-gradient(135deg, rgba(var(--accent-rgb),0.4), rgba(255,255,255,0.1))"></div>
            <div class="text-left">
              <p class="text-sm font-semibold">${t.name}</p>
              <p class="text-xs" style="color:rgba(255,255,255,0.35)">${t.title}</p>
            </div>
          </div>
        </div>
      </div>
    </section>`)
    }

    if (section.type === 'pricing' && section.pricing?.length) {
      parts.push(`
    <!-- ═══ PRICING ═══ -->
    <section id="pricing" class="section-gap-lg px-6 md:px-12 lg:px-20">
      <div class="max-w-5xl mx-auto">
        <div class="text-center mb-16 md:mb-24">
          <p class="text-label mb-5 reveal">Pricing</p>
          <h2 class="text-large text-gradient reveal" data-delay="0.1">${section.headline || 'Simple, transparent pricing'}</h2>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
          ${section.pricing.map((p, i) => `
          <div class="glass rounded-2xl p-8 card-hover reveal-3d ${p.popular ? 'ring-1 ring-white/15' : ''}" data-delay="${i * 0.1}" ${p.popular ? 'style="background:rgba(255,255,255,0.05)"' : ''}>
            ${p.popular ? `<span class="inline-block text-[9px] uppercase tracking-[0.15em] font-semibold px-3 py-1 rounded-full mb-6" style="background:var(--accent);color:#000">Popular</span>` : ''}
            <h3 class="font-display text-lg font-semibold">${p.name}</h3>
            <div class="flex items-baseline gap-1 my-6"><span class="font-display text-4xl font-bold">${p.price}</span>${p.period ? `<span class="text-sm" style="color:rgba(255,255,255,0.35)">${p.period}</span>` : ''}</div>
            <ul class="space-y-3 mb-8">${p.features.map(f => `<li class="flex items-center gap-2.5 text-[13px]" style="color:rgba(255,255,255,0.6)"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M20 6L9 17l-5-5"/></svg>${f}</li>`).join('')}</ul>
            <button class="${p.popular ? 'btn-primary' : 'btn-glass'} w-full text-center">${p.cta}</button>
          </div>`).join('')}
        </div>
      </div>
    </section>`)
    }

    if (section.type === 'timeline' && section.items?.length) {
      // Milestones come from the spec's items (title + detail) — no fabricated
      // "2024 Founded / Pushing boundaries" years for a company that just started.
      parts.push(`
    <!-- ═══ TIMELINE ═══ -->
    <section id="timeline" class="section-gap px-6 md:px-12 lg:px-20">
      <div class="max-w-3xl mx-auto">
        <p class="text-label mb-5 reveal">Journey</p>
        <h2 class="text-large text-gradient mb-16 reveal" data-delay="0.1">${section.headline || 'Our Story'}</h2>
        <div class="relative">
          <div class="absolute left-5 top-0 bottom-0 w-px" style="background:rgba(255,255,255,0.07)"></div>
          ${section.items.map((m, i) => `
          <div class="flex gap-7 items-start mb-12 reveal" data-delay="${i * 0.1}">
            <div class="flex-shrink-0 w-10 h-10 rounded-full glass flex items-center justify-center"><div class="w-2 h-2 rounded-full" style="background:var(--accent)"></div></div>
            <div class="pt-1.5">
              <h3 class="font-display text-lg font-semibold mb-2">${m.title}</h3>
              <p class="text-[14px] leading-[1.7]" style="color:rgba(255,255,255,0.45)">${m.description}</p>
            </div>
          </div>`).join('')}
        </div>
      </div>
    </section>`)
    }

    if (section.type === 'menu' && section.items?.length) {
      const menuPage = pageFor('menu.html')
      const label = (spec.websiteGoal || '').toLowerCase() === 'restaurant' ? 'Menu' : 'Services'
      parts.push(`
    <!-- ═══ MENU ═══ -->
    <section id="menu" class="section-gap-lg px-6 md:px-12 lg:px-20">
      <div class="max-w-3xl mx-auto">
        <div class="text-center mb-16 md:mb-20">
          <p class="text-label mb-5 reveal">${label}</p>
          <h2 class="text-large text-gradient reveal" data-delay="0.1">${section.headline}</h2>
          ${section.subtext ? `<p class="text-body max-w-md mx-auto mt-5 reveal" data-delay="0.2">${section.subtext}</p>` : ''}
        </div>
        <div class="menu-list">
          ${section.items.map((m, i) => `
          <div class="menu-row reveal" data-delay="${i * 0.07}">
            <div class="menu-row-head">
              <h3 class="menu-title">${m.title}</h3>
              <span class="menu-dots"></span>
              ${m.price ? `<span class="menu-price">${m.price}</span>` : ''}
            </div>
            <p class="menu-desc">${m.description}</p>
          </div>`).join('')}
        </div>
        ${menuPage ? `<div class="text-center mt-14 reveal"><a href="${menuPage.file}" class="btn-glass">Full ${menuPage.label.toLowerCase()}</a></div>` : ''}
      </div>
    </section>`)
    }

    if (section.type === 'gallery') {
      // Tiles come straight from the cinematic footage — six stills spread
      // across the shot so the grid reads as intentional photography.
      const total = Math.max(config.totalFrames, 1)
      const picks = [0.12, 0.3, 0.45, 0.6, 0.75, 0.92].map(p => Math.min(total - 1, Math.round(p * (total - 1))))
      const galleryPage = pageFor('gallery.html')
      parts.push(`
    <!-- ═══ GALLERY ═══ -->
    <section id="gallery" class="section-gap-lg px-6 md:px-12 lg:px-20">
      <div class="max-w-7xl mx-auto">
        <div class="text-center mb-16 md:mb-20">
          <p class="text-label mb-5 reveal">Gallery</p>
          <h2 class="text-large text-gradient reveal" data-delay="0.1">${section.headline || 'A closer look'}</h2>
          ${section.subtext ? `<p class="text-body max-w-md mx-auto mt-5 reveal" data-delay="0.2">${section.subtext}</p>` : ''}
        </div>
        <div class="gallery-grid">
          ${picks.map((f, i) => `
          <div class="gallery-tile reveal-scale" data-delay="${i * 0.06}"><img loading="lazy" src="${frameFile(f)}" alt="${brand} — scene ${i + 1}"></div>`).join('')}
        </div>
        ${galleryPage ? `<div class="text-center mt-14 reveal"><a href="${galleryPage.file}" class="btn-glass">View all</a></div>` : ''}
      </div>
    </section>`)
    }

    if (section.type === 'team' && section.items?.length) {
      parts.push(`
    <!-- ═══ TEAM ═══ -->
    <section id="team" class="section-gap-lg px-6 md:px-12 lg:px-20">
      <div class="max-w-5xl mx-auto">
        <div class="text-center mb-16 md:mb-20">
          <p class="text-label mb-5 reveal">People</p>
          <h2 class="text-large text-gradient reveal" data-delay="0.1">${section.headline || 'The team'}</h2>
          ${section.subtext ? `<p class="text-body max-w-md mx-auto mt-5 reveal" data-delay="0.2">${section.subtext}</p>` : ''}
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 ${section.items.length >= 3 ? 'lg:grid-cols-3' : ''} gap-5 justify-center">
          ${section.items.map((m, i) => `
          <div class="glass rounded-2xl p-8 text-center card-hover reveal-3d" data-delay="${i * 0.08}">
            <div class="team-avatar mx-auto mb-6">${m.title.split(/\s+/).map(w => w.charAt(0)).slice(0, 2).join('').toUpperCase()}</div>
            <h3 class="font-display text-lg font-semibold mb-1.5">${m.title}</h3>
            <p class="text-[13px]" style="color:rgba(255,255,255,0.4)">${m.description}</p>
          </div>`).join('')}
        </div>
      </div>
    </section>`)
    }

    if (section.type === 'location' && section.items?.length) {
      parts.push(`
    <!-- ═══ LOCATION ═══ -->
    <section id="location" class="section-gap px-6 md:px-12 lg:px-20">
      <div class="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-[1fr_1.2fr] gap-12 lg:gap-20 items-center">
        <div class="reveal-left">
          <p class="text-label mb-5">Location</p>
          <h2 class="text-large text-gradient">${section.headline || 'Find us'}</h2>
          ${section.subtext ? `<p class="text-body mt-5">${section.subtext}</p>` : ''}
        </div>
        <div class="glass rounded-2xl p-8 md:p-10 reveal-right" data-delay="0.1">
          ${section.items.map(f => `
          <div class="loc-row">
            <span class="loc-label">${f.title}</span>
            <span class="loc-value">${f.description}</span>
          </div>`).join('')}
        </div>
      </div>
    </section>`)
    }

    if (section.type === 'cta' || section.type === 'cta-split') {
      parts.push(`
    <!-- ═══ CTA ═══ -->
    <section id="cta" class="section-gap-lg px-6 relative overflow-hidden">
      <div class="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[400px] rounded-full blur-[180px]" style="background:rgba(var(--accent-rgb),0.06)"></div>
      <!-- decorative accent -->
      <div class="max-w-3xl mx-auto text-center relative z-10 reveal-3d">
        <p class="text-label mb-6">${section.headline === 'Ready?' ? 'Next step' : 'Get started'}</p>
        <h2 class="text-huge text-gradient mb-8">${section.headline}</h2>
        <p class="text-body max-w-lg mx-auto mb-14">${section.subtext}</p>
        <div class="flex flex-col sm:flex-row items-center justify-center gap-4">
          <a href="#contact" class="btn-primary">${spec.ctaText}<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M5 12h14M12 5l7 7-7 7"/></svg></a>
          <a href="#features" class="btn-glass">Learn more</a>
        </div>
      </div>
    </section>`)
    }

    if (section.type === 'contact' || section.type === 'contact-minimal') {
      parts.push(`
    <!-- ═══ CONTACT ═══ -->
    <section id="contact" class="section-gap px-6 md:px-12 lg:px-20">
      <div class="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-[5fr_7fr] gap-16 lg:gap-24">
        <div class="reveal-left">
          <p class="text-label mb-5">Contact</p>
          <h2 class="text-large text-gradient mb-6">${section.headline}</h2>
          <p class="text-body max-w-sm mb-10">${section.subtext}</p>
          <div class="space-y-4">
            <div class="flex items-center gap-3">
              <div class="w-9 h-9 rounded-lg glass flex items-center justify-center"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.5)" stroke-width="1.5"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><path d="M22 6l-10 7L2 6"/></svg></div>
              <span class="text-sm" style="color:rgba(255,255,255,0.5)">hello@${brandSlug(brand)}.com</span>
            </div>
          </div>
        </div>
        <div class="reveal-right" data-delay="0.15">
          <form class="space-y-5" data-zl-lead data-zl-fallback="hello@${brandSlug(brand)}.com">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div><label class="text-[11px] tracking-wider block mb-2" style="color:rgba(255,255,255,0.35)">Name</label><input type="text" name="name" placeholder="John Doe" class="glass w-full px-4 py-4 rounded-xl text-sm bg-transparent outline-none transition-all focus:border-white/20"></div>
              <div><label class="text-[11px] tracking-wider block mb-2" style="color:rgba(255,255,255,0.35)">Email</label><input type="email" name="email" required placeholder="john@example.com" class="glass w-full px-4 py-4 rounded-xl text-sm bg-transparent outline-none transition-all focus:border-white/20"></div>
            </div>
            <div><label class="text-[11px] tracking-wider block mb-2" style="color:rgba(255,255,255,0.35)">Message</label><textarea rows="5" name="message" placeholder="Tell us what you're looking for…" class="glass w-full px-4 py-4 rounded-xl text-sm bg-transparent outline-none transition-all focus:border-white/20 resize-none"></textarea></div>
            <input type="text" name="company" class="lead-hp" tabindex="-1" autocomplete="off" aria-hidden="true">
            <p class="lead-status" role="alert" style="display:none"></p>
            <button type="submit" class="btn-primary w-full justify-center">Send Message</button>
          </form>
        </div>
      </div>
    </section>

    <!-- ═══ FOOTER ═══ -->
    <footer class="px-6 md:px-12 lg:px-20 py-10 mt-20" style="border-top:1px solid rgba(255,255,255,0.06)">
      <div class="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
        <span class="font-display text-sm font-semibold">${brand}</span>
        <div class="flex items-center gap-6">
          ${pages.length
            ? pages.map(p => `<a href="${p.file}" class="text-xs" style="color:rgba(255,255,255,0.3)">${p.label}</a>`).join('\n          ')
            : `<a href="#features" class="text-xs" style="color:rgba(255,255,255,0.3)">Features</a>
          <a href="#contact" class="text-xs" style="color:rgba(255,255,255,0.3)">Contact</a>`}
        </div>
        <span class="text-xs" style="color:rgba(255,255,255,0.2)">&copy; ${new Date().getFullYear()} ${brand}</span>
      </div>
    </footer>`)
    }
  }

  return parts.join('\n')
}
