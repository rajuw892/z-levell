import type { ProjectSpec, StylePreset } from '@zlevel/types'

export function generateHeroSplit(spec: ProjectSpec, preset: StylePreset): string {
  const side = preset.layout.heroVariant === 'split-right' ? 'flex-row-reverse' : 'flex-row'
  return `'use client'

import { motion, useScroll, useTransform } from 'framer-motion'
import { useRef } from 'react'
import { content } from '@/config/content'
import { Section } from '@/components/ui/Section'

const reveal = {
  hidden: { opacity: 0, transform: 'translate3d(0, 50px, -80px) rotateX(15deg)' },
  visible: (i: number) => ({
    opacity: 1,
    transform: 'translate3d(0, 0, 0) rotateX(0deg)',
    transition: { duration: 0.9, delay: 0.3 + i * 0.12, ease: [0.16, 1, 0.3, 1] },
  }),
}

export function Hero() {
  const ref = useRef(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] })
  const y = useTransform(scrollYProgress, [0, 1], [0, 150])
  const opacity = useTransform(scrollYProgress, [0, 0.5], [1, 0])

  return (
    <Section className="relative" id="hero">
      <div ref={ref} className="min-h-screen flex items-center relative" style={{ perspective: '1200px' }}>
        <motion.div style={{ y, opacity }} className="w-full max-w-6xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-2 gap-16 lg:gap-24 items-center ${side}">
          {/* Text side */}
          <div>
            <motion.div custom={0} variants={reveal} initial="hidden" animate="visible" className="inline-flex items-center gap-2.5 glass px-4 py-2 rounded-full mb-8">
              <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
              <span className="text-[11px] font-medium" style={{ color: 'rgba(255,255,255,0.6)' }}>{content.tagline}</span>
            </motion.div>

            <motion.h1
              custom={1} variants={reveal} initial="hidden" animate="visible"
              className="text-gradient mb-6"
              style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(2.5rem, 5vw, 4.5rem)', lineHeight: 0.95 }}
            >
              {content.headline}
            </motion.h1>

            <motion.p custom={2} variants={reveal} initial="hidden" animate="visible"
              className="text-[clamp(0.95rem,1.5vw,1.1rem)] mb-10 leading-[1.7] max-w-md"
              style={{ color: 'rgba(255,255,255,0.6)' }}
            >
              {content.subheadline}
            </motion.p>

            <motion.div custom={3} variants={reveal} initial="hidden" animate="visible" className="flex flex-wrap gap-3">
              <a href="#cta" className="px-7 py-3.5 rounded-xl text-[13px] font-semibold transition-all duration-300 hover:-translate-y-0.5"
                style={{ backgroundColor: '#fff', color: '#000', boxShadow: '0 4px 20px rgba(255,255,255,0.1)' }}>
                {content.ctaText}
              </a>
              <a href="#features" className="glass px-7 py-3.5 rounded-xl text-[13px] font-medium transition-all duration-300 hover:-translate-y-0.5">
                Learn More
              </a>
            </motion.div>
          </div>

          {/* Visual side */}
          <motion.div custom={2} variants={reveal} initial="hidden" animate="visible" className="relative">
            <div className="glass rounded-3xl aspect-square flex items-center justify-center overflow-hidden">
              <div className="absolute inset-0" style={{ background: 'radial-gradient(circle at 50% 50%, ${preset.palette.accent}12, transparent 70%)' }} />
              <span className="text-8xl opacity-10">{content.brandName.charAt(0)}</span>
            </div>
            <div className="absolute -bottom-8 -right-8 w-32 h-32 rounded-full blur-[60px] opacity-20" style={{ backgroundColor: '${preset.palette.accent}' }} />
          </motion.div>
        </motion.div>
      </div>
    </Section>
  )
}
`
}
