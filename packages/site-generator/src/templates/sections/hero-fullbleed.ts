import type { ProjectSpec, StylePreset } from '@zlevel/types'

export function generateHeroFullbleed(spec: ProjectSpec, preset: StylePreset): string {
  return `'use client'

import { motion, useScroll, useTransform } from 'framer-motion'
import { useRef } from 'react'
import { content } from '@/config/content'
import { Section } from '@/components/ui/Section'

export function Hero() {
  const ref = useRef(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] })
  const y = useTransform(scrollYProgress, [0, 1], [0, 200])
  const opacity = useTransform(scrollYProgress, [0, 0.4], [1, 0])
  const scale = useTransform(scrollYProgress, [0, 0.5], [1, 0.85])

  return (
    <Section className="relative" id="hero">
      <div ref={ref} className="min-h-[140vh] flex items-center justify-center relative">
        {/* Bottom-aligned text over the full viewport */}
        <motion.div
          style={{ y, opacity, scale }}
          className="absolute bottom-[15vh] left-0 right-0 px-8 md:px-16 z-10"
        >
          <motion.h1
            initial={{ opacity: 0, y: 60 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1.2, delay: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="text-gradient max-w-4xl"
            style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(3.5rem, 9vw, 8rem)', lineHeight: 0.9, letterSpacing: '-0.04em' }}
          >
            {content.headline}
          </motion.h1>

          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.7, ease: [0.16, 1, 0.3, 1] }}
            className="flex items-end justify-between mt-8 gap-8 flex-wrap"
          >
            <p className="text-[clamp(0.9rem,1.3vw,1.05rem)] max-w-sm leading-[1.7]" style={{ color: 'rgba(255,255,255,0.5)' }}>
              {content.subheadline}
            </p>
            <a href="#cta"
              className="px-8 py-3.5 rounded-xl text-[13px] font-semibold transition-all duration-300 hover:-translate-y-0.5 flex-shrink-0"
              style={{ backgroundColor: '#fff', color: '#000' }}>
              {content.ctaText}
            </a>
          </motion.div>
        </motion.div>
      </div>
    </Section>
  )
}
`
}
