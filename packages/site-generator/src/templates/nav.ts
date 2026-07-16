import type { ProjectSpec, StylePreset } from '@zlevel/types'

export function generateNav(spec: ProjectSpec, preset: StylePreset): string {
  return `'use client'

import { motion, useScroll, useMotionValueEvent } from 'framer-motion'
import { useState } from 'react'
import { content } from '@/config/content'

export function Nav() {
  const { scrollY } = useScroll()
  const [scrolled, setScrolled] = useState(false)

  useMotionValueEvent(scrollY, 'change', (v) => setScrolled(v > 60))

  return (
    <div className="fixed top-0 left-0 right-0 z-50 flex justify-center" style={{ padding: scrolled ? '12px 24px' : '20px 24px', transition: 'padding 0.5s var(--ease-out-expo)' }}>
      <motion.nav
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, delay: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="flex items-center justify-between w-full"
        style={{
          maxWidth: '860px',
          padding: '10px 10px 10px 24px',
          borderRadius: '100px',
          background: scrolled ? 'rgba(0, 0, 0, 0.6)' : 'rgba(255, 255, 255, 0.03)',
          backdropFilter: 'blur(24px)',
          WebkitBackdropFilter: 'blur(24px)',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          boxShadow: scrolled ? '0 8px 32px rgba(0, 0, 0, 0.4)' : 'none',
          transition: 'background 0.5s, box-shadow 0.5s',
        }}
      >
        <span className="text-sm font-semibold tracking-tight" style={{ fontFamily: 'var(--font-display)' }}>
          {content.brandName}
        </span>

        <div className="hidden md:flex items-center gap-1">
          {['Features', 'Showcase', 'Contact'].map((item) => (
            <a
              key={item}
              href={'#' + item.toLowerCase()}
              className="px-4 py-2 rounded-full text-[12px] transition-colors duration-300 hover:bg-white/[0.06]"
              style={{ color: 'rgba(255, 255, 255, 0.6)' }}
            >
              {item}
            </a>
          ))}
          <a
            href="#cta"
            className="ml-2 px-5 py-2 rounded-full text-[12px] font-semibold transition-all duration-300"
            style={{
              backgroundColor: '#ffffff',
              color: '#000000',
            }}
          >
            {content.ctaText}
          </a>
        </div>
      </motion.nav>
    </div>
  )
}
`
}
