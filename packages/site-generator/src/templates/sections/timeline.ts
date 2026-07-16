import type { ProjectSpec, StylePreset } from '@zlevel/types'

export function generateTimeline(spec: ProjectSpec, preset: StylePreset): string {
  return `'use client'

import { motion } from 'framer-motion'
import { Section } from '@/components/ui/Section'

const MILESTONES = [
  { year: '2024', title: 'Founded', desc: 'The vision began with a single idea.' },
  { year: '2024', title: 'First Product', desc: 'Launched our flagship offering to early adopters.' },
  { year: '2025', title: 'Scale', desc: 'Expanded to serve thousands of customers worldwide.' },
  { year: '2025', title: 'Today', desc: 'Pushing boundaries of what\\'s possible.' },
]

export function Timeline() {
  return (
    <Section className="py-32 md:py-44" id="timeline">
      <div className="max-w-3xl mx-auto px-6">
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
          className="mb-16"
        >
          <p className="text-[11px] uppercase tracking-[0.3em] mb-5" style={{ color: 'rgba(255,255,255,0.4)' }}>Journey</p>
          <h2 className="text-gradient">Our Story</h2>
        </motion.div>

        <div className="relative">
          {/* Vertical line */}
          <div className="absolute left-[19px] top-0 bottom-0 w-px" style={{ backgroundColor: 'rgba(255,255,255,0.08)' }} />

          <div className="space-y-12">
            {MILESTONES.map((m, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, x: -20 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, margin: '-50px' }}
                transition={{ duration: 0.7, delay: i * 0.1, ease: [0.16, 1, 0.3, 1] }}
                className="flex gap-6 items-start"
              >
                <div className="relative flex-shrink-0">
                  <div className="w-10 h-10 rounded-full flex items-center justify-center glass">
                    <div className="w-2 h-2 rounded-full" style={{ backgroundColor: '${preset.palette.accent}' }} />
                  </div>
                </div>
                <div className="pt-1.5">
                  <span className="text-[10px] font-mono tracking-wider block mb-1" style={{ color: 'rgba(255,255,255,0.35)' }}>{m.year}</span>
                  <h3 className="text-lg font-semibold mb-2" style={{ fontFamily: 'var(--font-display)' }}>{m.title}</h3>
                  <p className="text-[14px] leading-[1.7]" style={{ color: 'rgba(255,255,255,0.5)' }}>{m.desc}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </Section>
  )
}
`
}
