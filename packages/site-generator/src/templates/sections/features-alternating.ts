import type { ProjectSpec, StylePreset } from '@zlevel/types'

export function generateFeaturesAlternating(spec: ProjectSpec, preset: StylePreset): string {
  const fs = spec.sections.find(s => s.type === 'features' || s.type === 'features-alternating')
  return `'use client'

import { motion, useScroll, useTransform } from 'framer-motion'
import { useRef } from 'react'
import { content } from '@/config/content'
import { Section } from '@/components/ui/Section'

const features = content.sections.find(s => s.id === 'features')

export function Features() {
  return (
    <Section className="py-32 md:py-44" id="features">
      <div className="max-w-5xl mx-auto px-6">
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
          className="max-w-xl mb-24"
        >
          <p className="text-[11px] uppercase tracking-[0.3em] mb-5" style={{ color: 'rgba(255,255,255,0.4)' }}>Capabilities</p>
          <h2 className="text-gradient mb-6">${fs?.headline || 'Built Different'}</h2>
          <p className="text-[15px] leading-[1.7]" style={{ color: 'rgba(255,255,255,0.5)' }}>${fs?.subtext || 'Every detail engineered.'}</p>
        </motion.div>

        <div className="space-y-24 md:space-y-36">
          {features?.items?.map((feat, i) => (
            <FeatureRow key={feat.title} feat={feat} index={i} reverse={i % 2 === 1} />
          ))}
        </div>
      </div>
    </Section>
  )
}

function FeatureRow({ feat, index, reverse }: { feat: { title: string; description: string }; index: number; reverse: boolean }) {
  const ref = useRef(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] })
  const y = useTransform(scrollYProgress, [0, 1], [40, -40])

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 50 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
      className={'grid grid-cols-1 md:grid-cols-2 gap-12 md:gap-20 items-center ' + (reverse ? 'md:direction-rtl' : '')}
      style={{ direction: 'ltr' }}
    >
      {/* Visual */}
      <motion.div style={{ y }} className={reverse ? 'md:order-2' : ''}>
        <div className="glass rounded-2xl aspect-[4/3] flex items-center justify-center overflow-hidden relative">
          <div className="absolute inset-0" style={{ background: 'radial-gradient(circle at 50% 50%, ${preset.palette.accent}08, transparent 70%)' }} />
          <span className="text-5xl font-bold opacity-[0.06]" style={{ fontFamily: 'var(--font-display)' }}>0{index + 1}</span>
        </div>
      </motion.div>

      {/* Text */}
      <div className={reverse ? 'md:order-1' : ''}>
        <span className="text-[10px] font-mono tracking-wider block mb-4" style={{ color: 'rgba(255,255,255,0.3)' }}>0{index + 1}</span>
        <h3 className="text-2xl md:text-3xl font-semibold mb-4" style={{ fontFamily: 'var(--font-display)' }}>{feat.title}</h3>
        <p className="text-[15px] leading-[1.7]" style={{ color: 'rgba(255,255,255,0.5)' }}>{feat.description}</p>
      </div>
    </motion.div>
  )
}
`
}
