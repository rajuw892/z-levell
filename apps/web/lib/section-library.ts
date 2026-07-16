/**
 * Pre-built section catalog ("Add Section" library, Phase 4D).
 *
 * Each entry renders a self-contained <section> block using the existing
 * design tokens (text-large, text-body, text-label, glass, btn-primary,
 * section-gap-lg) so an inserted section blends in with whatever the
 * pipeline originally produced. The visual section editor (Phase 4C) can
 * then edit the headline / sub / label / CTA per the patterns it already
 * recognises.
 *
 * Inserted at the end of <body> right before the existing CTA section
 * (if any) so the closing CTA stays the last thing on the page.
 */

export type SectionTypeKey =
  | 'pricing'
  | 'faq'
  | 'team'
  | 'logos-marquee'
  | 'testimonial'
  | 'cta-alt'
  | 'stats-counter'
  | 'menu'
  | 'location'
  | 'gallery'

export type SectionLibraryEntry = {
  key: SectionTypeKey
  name: string
  category: 'social-proof' | 'conversion' | 'content'
  description: string
}

export const SECTION_LIBRARY: SectionLibraryEntry[] = [
  { key: 'pricing',       name: 'Pricing tiers',     category: 'conversion',   description: 'Three-column price table with feature lists.' },
  { key: 'faq',           name: 'FAQ',               category: 'content',      description: 'Common questions with expandable answers.' },
  { key: 'team',          name: 'Team grid',         category: 'content',      description: 'People with role, photo, and short bio.' },
  { key: 'menu',          name: 'Menu / services',   category: 'content',      description: 'Dishes or services with prices and dotted leaders.' },
  { key: 'location',      name: 'Location & hours',  category: 'content',      description: 'Address, opening hours, phone — for a physical place.' },
  { key: 'gallery',       name: 'Gallery',           category: 'content',      description: 'Editorial grid of stills from your cinematic footage.' },
  { key: 'logos-marquee', name: 'Logo marquee',      category: 'social-proof', description: 'Scrolling row of customer / partner logos.' },
  { key: 'testimonial',   name: 'Testimonial',       category: 'social-proof', description: 'A featured quote with attribution.' },
  { key: 'stats-counter', name: 'Stats counter',     category: 'social-proof', description: 'Four big-number metrics.' },
  { key: 'cta-alt',       name: 'Secondary CTA',     category: 'conversion',   description: 'Standalone "ready to start" call to action.' },
]

/**
 * Render the HTML for a section. We embed reasonable placeholder copy so the
 * user can either keep it or edit via the Phase 4C visual editor. Every
 * section carries a unique id (with a nanoid-style suffix so re-adding the
 * same type doesn't collide) so the visual editor can scope edits to it.
 */
export function renderSectionHtml(key: SectionTypeKey, idSuffix: string): { id: string; html: string } {
  const id = `${key}-${idSuffix}`
  switch (key) {
    case 'pricing': return { id, html: pricing(id) }
    case 'faq': return { id, html: faq(id) }
    case 'team': return { id, html: team(id) }
    case 'menu': return { id, html: menu(id) }
    case 'location': return { id, html: location(id) }
    case 'gallery': return { id, html: gallery(id) }
    case 'logos-marquee': return { id, html: logosMarquee(id) }
    case 'testimonial': return { id, html: testimonial(id) }
    case 'stats-counter': return { id, html: statsCounter(id) }
    case 'cta-alt': return { id, html: ctaAlt(id) }
  }
}

function menu(id: string): string {
  const items = [
    { title: 'Signature dish', desc: 'One appetizing sentence about what makes it special.', price: '$24' },
    { title: 'House favorite', desc: 'A line about the ingredients or the story behind it.', price: '$18' },
    { title: 'Something sweet', desc: 'The one people order twice.', price: '$12' },
  ]
  return `
    <!-- ═══ MENU ═══ -->
    <section id="${id}" class="section-gap-lg px-6 md:px-12 lg:px-20">
      <div class="max-w-3xl mx-auto">
        ${headerBlock('Menu', 'What we serve', 'Edit these items to match your real menu and prices.')}
        <div class="menu-list mt-12">
          ${items.map(m => `
          <div class="menu-row">
            <div class="menu-row-head"><h3 class="menu-title">${m.title}</h3><span class="menu-dots"></span><span class="menu-price">${m.price}</span></div>
            <p class="menu-desc">${m.desc}</p>
          </div>`).join('')}
        </div>
      </div>
    </section>`
}

function location(id: string): string {
  const rows = [
    ['Address', '123 Your Street, Your City'],
    ['Hours', 'Mon–Sat · 9:00–18:00'],
    ['Phone', '(555) 000-0000'],
  ]
  return `
    <!-- ═══ LOCATION ═══ -->
    <section id="${id}" class="section-gap px-6 md:px-12 lg:px-20">
      <div class="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-[1fr_1.2fr] gap-12 lg:gap-20 items-center">
        <div>
          <p class="text-label mb-5">Location</p>
          <h2 class="text-large text-gradient">Find us</h2>
        </div>
        <div class="glass rounded-2xl p-8 md:p-10">
          ${rows.map(([l, v]) => `<div class="loc-row"><span class="loc-label">${l}</span><span class="loc-value">${v}</span></div>`).join('')}
        </div>
      </div>
    </section>`
}

function gallery(id: string): string {
  // Six stills spread across the cinematic footage — same convention as the
  // generator, so inserted galleries work on any built site.
  const frames = [8, 40, 72, 104, 144, 184]
  return `
    <!-- ═══ GALLERY ═══ -->
    <section id="${id}" class="section-gap-lg px-6 md:px-12 lg:px-20">
      <div class="max-w-7xl mx-auto">
        ${headerBlock('Gallery', 'A closer look', '')}
        <div class="gallery-grid mt-12">
          ${frames.map((f, i) => `<div class="gallery-tile"><img loading="lazy" src="frames/frame-${String(f).padStart(4, '0')}.webp" alt="Scene ${i + 1}" onerror="this.parentElement.style.display='none'"></div>`).join('')}
        </div>
      </div>
    </section>`
}

const headerBlock = (label: string, headline: string, sub: string) => `
        <p class="text-label mb-5 reveal">${label}</p>
        <h2 class="text-large text-gradient mb-6 reveal" data-delay="0.1">${headline}</h2>
        <p class="text-body max-w-lg reveal" data-delay="0.2">${sub}</p>`

function pricing(id: string): string {
  const tiers = [
    { name: 'Starter',  price: '$29',  blurb: 'Try Z-Level once', feats: ['1 generated site', 'Subdomain hosting', 'Static + Next.js export'] },
    { name: 'Pro',      price: '$99',  blurb: 'For builders',     feats: ['5 generated sites', 'Custom domain', 'GitHub one-click push'], pop: true },
    { name: 'Studio',   price: '$299', blurb: 'For agencies',     feats: ['25 generated sites', 'Priority Veo queue', 'Premium presets'] },
  ]
  return `
    <!-- ═══ PRICING ═══ -->
    <section id="${id}" class="section-gap-lg px-6 md:px-12 lg:px-20">
      <div class="max-w-7xl mx-auto">
        ${headerBlock('Pricing', 'Pick a plan that fits', 'No subscription — pay per site, keep what you build.')}
        <div class="grid grid-cols-1 md:grid-cols-3 gap-5 mt-12">
          ${tiers.map(t => `
          <div class="glass rounded-2xl p-8 ${t.pop ? 'border-2' : ''}" ${t.pop ? 'style="border-color:var(--accent)"' : ''}>
            <p class="text-[12px] uppercase tracking-wider" style="color:rgba(255,255,255,0.5)">${t.name}</p>
            <p class="font-display text-5xl my-4">${t.price}</p>
            <p class="text-[12px] mb-6" style="color:rgba(255,255,255,0.5)">${t.blurb}</p>
            <ul class="space-y-2 text-[12px] mb-8" style="color:rgba(255,255,255,0.7)">
              ${t.feats.map(f => `<li>· ${f}</li>`).join('')}
            </ul>
            <button class="${t.pop ? 'btn-primary' : 'btn-glass'} w-full text-center">Get ${t.name}</button>
          </div>`).join('')}
        </div>
      </div>
    </section>`
}

function faq(id: string): string {
  const items = [
    ['How fast is it?', 'Most sites generate in under 5 minutes — depending on Veo queue depth.'],
    ['Do I own the output?', 'Yes. Download the static zip or full Next.js project. It’s yours forever.'],
    ['Can I use my own domain?', 'Yes, on any paid plan. Connect via DNS in two minutes.'],
    ['Is there a free trial?', 'No — pay per site. Refunds available within 24h if the generation fails.'],
  ]
  return `
    <!-- ═══ FAQ ═══ -->
    <section id="${id}" class="section-gap-lg px-6 md:px-12 lg:px-20">
      <div class="max-w-5xl mx-auto">
        ${headerBlock('FAQ', 'Things people ask', 'If your question isn’t here, write to hello@example.com.')}
        <div class="mt-12 space-y-3">
          ${items.map(([q, a]) => `
          <details class="glass rounded-xl p-6">
            <summary class="cursor-pointer text-[15px] font-medium">${q}</summary>
            <p class="text-body mt-3">${a}</p>
          </details>`).join('')}
        </div>
      </div>
    </section>`
}

function team(id: string): string {
  const people = [
    { name: 'Avery Chen',   role: 'Founder & CEO',    bio: '10y in design systems and 3D web.' },
    { name: 'Mateo Rossi',  role: 'Head of Eng',      bio: 'Ex-Veo, ex-Stable Diffusion.' },
    { name: 'Lin Park',     role: 'Design',           bio: 'Editorial designer, art director.' },
    { name: 'Sam Okafor',   role: 'Growth',           bio: 'Built two SaaS to $10M ARR.' },
  ]
  return `
    <!-- ═══ TEAM ═══ -->
    <section id="${id}" class="section-gap-lg px-6 md:px-12 lg:px-20">
      <div class="max-w-7xl mx-auto">
        ${headerBlock('Team', 'The people behind it', 'Small team. Strong opinions about cinema, type, and motion.')}
        <div class="grid grid-cols-2 md:grid-cols-4 gap-5 mt-12">
          ${people.map(p => `
          <div class="glass rounded-2xl p-6 text-center">
            <div class="w-20 h-20 mx-auto mb-4 rounded-full" style="background:linear-gradient(135deg, rgba(var(--accent-rgb),0.4), rgba(var(--accent-rgb),0.1))"></div>
            <p class="font-medium text-[14px]">${p.name}</p>
            <p class="text-[11px] mt-1" style="color:rgba(var(--accent-rgb),0.8)">${p.role}</p>
            <p class="text-[11px] mt-2" style="color:rgba(255,255,255,0.45)">${p.bio}</p>
          </div>`).join('')}
        </div>
      </div>
    </section>`
}

function logosMarquee(id: string): string {
  const names = ['Acme Corp', 'Globex', 'Initech', 'Umbrella', 'Cyberdyne', 'Stark', 'Wayne', 'Pied Piper']
  const seq = [...names, ...names] // double for seamless scroll
  return `
    <!-- ═══ LOGOS ═══ -->
    <section id="${id}" class="py-16 overflow-hidden">
      <p class="text-center text-label mb-8">Used by teams at</p>
      <div class="marquee"><div class="marquee-track">
        ${seq.map(n => `<span class="font-display text-xl font-semibold tracking-wide" style="color:rgba(255,255,255,0.15)">${n}</span>`).join('')}
      </div></div>
    </section>`
}

function testimonial(id: string): string {
  return `
    <!-- ═══ TESTIMONIAL ═══ -->
    <section id="${id}" class="section-gap-lg px-6 md:px-12 lg:px-20">
      <div class="max-w-4xl mx-auto text-center">
        <p class="text-label mb-8 reveal">What people say</p>
        <blockquote class="font-display text-2xl md:text-4xl leading-tight mb-8 reveal" data-delay="0.1" style="color:rgba(255,255,255,0.9)">
          &ldquo;Cut three weeks of design + dev down to one afternoon. The 3D scene is the kind of thing we used to budget five figures for.&rdquo;
        </blockquote>
        <p class="text-[12px]" style="color:rgba(255,255,255,0.5)">— Jordan Liu · Creative Director, Lumen Studio</p>
      </div>
    </section>`
}

function statsCounter(id: string): string {
  const stats = [
    ['98%',   'Lighthouse perf'],
    ['<5m',   'Time to ship'],
    ['12+',   'Style presets'],
    ['64',    'Scroll frames'],
  ]
  return `
    <!-- ═══ STATS ═══ -->
    <section id="${id}" class="section-gap px-6 md:px-12 lg:px-20">
      <div class="max-w-7xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-5">
        ${stats.map(([n, l]) => `
        <div class="glass rounded-2xl p-8 text-center">
          <p class="font-display text-5xl text-gradient">${n}</p>
          <p class="text-[11px] mt-2 uppercase tracking-wider" style="color:rgba(255,255,255,0.4)">${l}</p>
        </div>`).join('')}
      </div>
    </section>`
}

function ctaAlt(id: string): string {
  return `
    <!-- ═══ CTA ALT ═══ -->
    <section id="${id}" class="section-gap-lg px-6 md:px-12 lg:px-20">
      <div class="max-w-4xl mx-auto glass rounded-3xl p-12 md:p-16 text-center">
        <p class="text-label mb-5 reveal">Get started</p>
        <h2 class="text-large text-gradient mb-6 reveal" data-delay="0.1">Ready to ship a real site?</h2>
        <p class="text-body max-w-md mx-auto mb-8 reveal" data-delay="0.2">Tell us what you’re building. One run, one site, no signup wall.</p>
        <a href="#contact" class="btn-primary inline-flex">Start now<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M5 12h14M12 5l7 7-7 7"/></svg></a>
      </div>
    </section>`
}
