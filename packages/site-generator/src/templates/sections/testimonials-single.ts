import type { ProjectSpec, StylePreset } from '@zlevel/types'

export function generateTestimonialsSingle(spec: ProjectSpec, preset: StylePreset): string {
  const t = spec.sections.find(s => s.type.startsWith('testimonials'))?.testimonials?.[0] ?? {
    quote: 'It lingers long after the room has emptied — exactly what I want from a scent.',
    name: 'A. Laurent', title: 'Fragrance Editor',
  }
  return `'use client'

import { motion } from 'framer-motion'
import { Section } from '@/components/ui/Section'

export function Testimonials() {
  return (
    <Section className="py-32 md:py-44" id="testimonials">
      <div className="max-w-4xl mx-auto px-6 text-center">
        <motion.div
          initial={{ opacity: 0, transform: 'translate3d(0, 40px, -60px) rotateX(10deg)' }}
          whileInView={{ opacity: 1, transform: 'translate3d(0, 0, 0) rotateX(0deg)' }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
          style={{ perspective: '1200px' }}
        >
          <div className="mb-10">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="rgba(255,255,255,0.08)" className="mx-auto">
              <path d="M14.017 21v-7.391c0-5.704 3.731-9.57 8.983-10.609l.995 2.151c-2.432.917-3.995 3.638-3.995 5.849h4v10h-9.983zm-14.017 0v-7.391c0-5.704 3.748-9.57 9-10.609l.996 2.151c-2.433.917-3.996 3.638-3.996 5.849h3.983v10h-9.983z"/>
            </svg>
          </div>

          <blockquote
            className="text-2xl md:text-3xl lg:text-4xl leading-[1.3] mb-10"
            style={{ fontFamily: 'var(--font-display)', color: 'rgba(255,255,255,0.85)' }}
          >
            &ldquo;${t.quote}&rdquo;
          </blockquote>

          <div>
            <div className="w-12 h-12 rounded-full mx-auto mb-3" style={{ background: 'linear-gradient(135deg, ${preset.palette.accent}40, ${preset.palette.secondary}40)' }} />
            <p className="text-sm font-medium">${t.name}</p>
            <p className="text-xs mt-1" style={{ color: 'rgba(255,255,255,0.4)' }}>${t.title}</p>
          </div>
        </motion.div>
      </div>
    </Section>
  )
}
`
}
