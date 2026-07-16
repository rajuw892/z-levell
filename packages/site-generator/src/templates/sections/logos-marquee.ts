import type { ProjectSpec, StylePreset } from '@zlevel/types'

export function generateLogosMarquee(spec: ProjectSpec, preset: StylePreset): string {
  return `'use client'

import { motion } from 'framer-motion'
import { Section } from '@/components/ui/Section'

const LOGOS = ['Acme Corp', 'Globex', 'Initech', 'Umbrella', 'Cyberdyne', 'Oscorp', 'Wonka', 'Stark']

export function LogosMarquee() {
  return (
    <Section className="py-16 md:py-24 overflow-hidden" id="logos">
      <div className="max-w-6xl mx-auto px-6 mb-8">
        <p className="text-center text-[11px] uppercase tracking-[0.3em]" style={{ color: 'rgba(255,255,255,0.3)' }}>
          Trusted by industry leaders
        </p>
      </div>

      <div className="relative">
        {/* Fade edges */}
        <div className="absolute left-0 top-0 bottom-0 w-32 z-10" style={{ background: 'linear-gradient(to right, #000, transparent)' }} />
        <div className="absolute right-0 top-0 bottom-0 w-32 z-10" style={{ background: 'linear-gradient(to left, #000, transparent)' }} />

        <motion.div
          animate={{ x: [0, -1200] }}
          transition={{ duration: 30, repeat: Infinity, ease: 'linear' }}
          className="flex items-center gap-16 whitespace-nowrap"
        >
          {[...LOGOS, ...LOGOS, ...LOGOS].map((name, i) => (
            <span
              key={i}
              className="text-lg md:text-xl font-semibold tracking-wide flex-shrink-0"
              style={{ color: 'rgba(255,255,255,0.15)', fontFamily: 'var(--font-display)' }}
            >
              {name}
            </span>
          ))}
        </motion.div>
      </div>
    </Section>
  )
}
`
}
