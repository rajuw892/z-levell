import type { ProjectSpec, StylePreset } from '@zlevel/types'

/**
 * Demand-driven section components for the Next.js export (parity with the
 * static renderer): menu / gallery / team / location. Data is baked at
 * generation time like every other section template; the user edits copy in
 * the component or regenerates.
 */

const esc = (s: string) => (s ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, ' ')

export function generateMenu(spec: ProjectSpec, preset: StylePreset): string {
  const section = spec.sections.find(s => s.type === 'menu')
  const items = (section?.items ?? []).map(i => ({
    title: esc(i.title), description: esc(i.description), price: esc(i.price ?? ''),
  }))
  const label = (spec.websiteGoal || '').toLowerCase() === 'restaurant' ? 'Menu' : 'Services'
  return `'use client'

import { motion } from 'framer-motion'
import { Section } from '@/components/ui/Section'

const ITEMS = ${JSON.stringify(items, null, 2)}

export function Menu() {
  return (
    <Section className="py-32 md:py-44" id="menu">
      <div className="max-w-3xl mx-auto px-6">
        <div className="text-center mb-16">
          <p className="text-[11px] uppercase tracking-[0.25em] mb-5" style={{ color: '${preset.palette.accent}' }}>${label}</p>
          <h2 className="text-4xl md:text-5xl font-semibold" style={{ fontFamily: 'var(--font-display)' }}>${esc(section?.headline ?? 'The menu')}</h2>
          ${section?.subtext ? `<p className="mt-5 text-[15px]" style={{ color: 'rgba(255,255,255,0.45)' }}>${esc(section.subtext)}</p>` : ''}
        </div>
        <div className="space-y-10">
          {ITEMS.map((item, i) => (
            <motion.div
              key={item.title}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.7, delay: i * 0.07, ease: [0.16, 1, 0.3, 1] }}
            >
              <div className="flex items-baseline gap-3">
                <h3 className="text-lg md:text-xl font-semibold whitespace-nowrap" style={{ fontFamily: 'var(--font-display)' }}>{item.title}</h3>
                <span className="flex-1 border-b border-dotted -translate-y-1" style={{ borderColor: 'rgba(255,255,255,0.18)' }} />
                {item.price && <span className="font-semibold whitespace-nowrap" style={{ fontFamily: 'var(--font-display)', color: '${preset.palette.accent}' }}>{item.price}</span>}
              </div>
              <p className="mt-2 text-sm leading-relaxed max-w-[46ch]" style={{ color: 'rgba(255,255,255,0.45)' }}>{item.description}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </Section>
  )
}
`
}

export function generateGallery(spec: ProjectSpec, preset: StylePreset, frameCount = 192): string {
  const section = spec.sections.find(s => s.type === 'gallery')
  const total = Math.max(frameCount, 1)
  const picks = [0.12, 0.3, 0.45, 0.6, 0.75, 0.92]
    .map(p => Math.min(total - 1, Math.round(p * (total - 1))))
    .map(i => `/frames/frame-${String(i + 1).padStart(4, '0')}.webp`)
  return `'use client'

import { motion } from 'framer-motion'
import { Section } from '@/components/ui/Section'

const FRAMES = ${JSON.stringify(picks, null, 2)}

export function Gallery() {
  return (
    <Section className="py-32 md:py-44" id="gallery">
      <div className="max-w-7xl mx-auto px-6">
        <div className="text-center mb-16">
          <p className="text-[11px] uppercase tracking-[0.25em] mb-5" style={{ color: '${preset.palette.accent}' }}>Gallery</p>
          <h2 className="text-4xl md:text-5xl font-semibold" style={{ fontFamily: 'var(--font-display)' }}>${esc(section?.headline ?? 'A closer look')}</h2>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3.5">
          {FRAMES.map((src, i) => (
            <motion.div
              key={src}
              className={'overflow-hidden rounded-2xl ' + (i === 0 ? 'row-span-2' : i === 3 ? 'col-span-2' : '')}
              initial={{ opacity: 0, scale: 0.96 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.7, delay: i * 0.06, ease: [0.16, 1, 0.3, 1] }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={'${esc(spec.brandName)} — scene ' + (i + 1)} loading="lazy" className="w-full h-full object-cover hover:scale-105 transition-transform duration-700" />
            </motion.div>
          ))}
        </div>
      </div>
    </Section>
  )
}
`
}

export function generateTeam(spec: ProjectSpec, preset: StylePreset): string {
  const section = spec.sections.find(s => s.type === 'team')
  const members = (section?.items ?? []).map(i => ({
    name: esc(i.title), role: esc(i.description),
    initials: i.title.split(/\s+/).map(w => w.charAt(0)).slice(0, 2).join('').toUpperCase(),
  }))
  return `'use client'

import { motion } from 'framer-motion'
import { Section } from '@/components/ui/Section'

const MEMBERS = ${JSON.stringify(members, null, 2)}

export function Team() {
  return (
    <Section className="py-32 md:py-44" id="team">
      <div className="max-w-5xl mx-auto px-6">
        <div className="text-center mb-16">
          <p className="text-[11px] uppercase tracking-[0.25em] mb-5" style={{ color: '${preset.palette.accent}' }}>People</p>
          <h2 className="text-4xl md:text-5xl font-semibold" style={{ fontFamily: 'var(--font-display)' }}>${esc(section?.headline ?? 'The team')}</h2>
        </div>
        <div className={'grid grid-cols-1 sm:grid-cols-2 gap-5 ' + (MEMBERS.length >= 3 ? 'lg:grid-cols-3' : 'max-w-2xl mx-auto')}>
          {MEMBERS.map((m, i) => (
            <motion.div
              key={m.name}
              className="rounded-2xl p-8 text-center"
              style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.7, delay: i * 0.08, ease: [0.16, 1, 0.3, 1] }}
            >
              <div className="w-16 h-16 rounded-full mx-auto mb-6 flex items-center justify-center text-lg font-semibold" style={{ fontFamily: 'var(--font-display)', background: 'linear-gradient(135deg, ${preset.palette.accent}73, rgba(255,255,255,0.08))' }}>{m.initials}</div>
              <h3 className="text-lg font-semibold mb-1.5" style={{ fontFamily: 'var(--font-display)' }}>{m.name}</h3>
              <p className="text-[13px]" style={{ color: 'rgba(255,255,255,0.4)' }}>{m.role}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </Section>
  )
}
`
}

export function generateLocation(spec: ProjectSpec, preset: StylePreset): string {
  const section = spec.sections.find(s => s.type === 'location')
  const rows = (section?.items ?? []).map(i => ({ label: esc(i.title), value: esc(i.description) }))
  return `'use client'

import { motion } from 'framer-motion'
import { Section } from '@/components/ui/Section'

const ROWS = ${JSON.stringify(rows, null, 2)}

export function Location() {
  return (
    <Section className="py-24 md:py-32" id="location">
      <div className="max-w-5xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-[1fr_1.2fr] gap-12 lg:gap-20 items-center">
        <motion.div
          initial={{ opacity: 0, x: -24 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, margin: '-60px' }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
        >
          <p className="text-[11px] uppercase tracking-[0.25em] mb-5" style={{ color: '${preset.palette.accent}' }}>Location</p>
          <h2 className="text-4xl md:text-5xl font-semibold" style={{ fontFamily: 'var(--font-display)' }}>${esc(section?.headline ?? 'Find us')}</h2>
          ${section?.subtext ? `<p className="mt-5 text-[15px]" style={{ color: 'rgba(255,255,255,0.45)' }}>${esc(section.subtext)}</p>` : ''}
        </motion.div>
        <motion.div
          className="rounded-2xl p-8 md:p-10"
          style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}
          initial={{ opacity: 0, x: 24 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, margin: '-60px' }}
          transition={{ duration: 0.7, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
        >
          {ROWS.map((r, i) => (
            <div key={r.label} className="flex justify-between gap-6 py-3.5" style={{ borderBottom: i < ROWS.length - 1 ? '1px solid rgba(255,255,255,0.06)' : 'none' }}>
              <span className="text-[11px] uppercase tracking-[0.12em] pt-0.5 whitespace-nowrap" style={{ color: 'rgba(255,255,255,0.35)' }}>{r.label}</span>
              <span className="text-sm text-right" style={{ color: 'rgba(255,255,255,0.75)' }}>{r.value}</span>
            </div>
          ))}
        </motion.div>
      </div>
    </Section>
  )
}
`
}
