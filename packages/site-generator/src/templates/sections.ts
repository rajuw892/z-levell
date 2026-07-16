import type { ProjectSpec, StylePreset } from '@zlevel/types'

export function generateHero(spec: ProjectSpec, preset: StylePreset): string {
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
  const y = useTransform(scrollYProgress, [0, 1], [0, 200])
  const opacity = useTransform(scrollYProgress, [0, 0.5], [1, 0])
  const scale = useTransform(scrollYProgress, [0, 0.5], [1, 0.9])

  return (
    <Section className="relative" id="hero">
      <div ref={ref} className="min-h-[130vh] flex items-center justify-center relative" style={{ perspective: '1200px' }}>
        <motion.div
          style={{ y, opacity, scale }}
          className="text-center max-w-5xl mx-auto px-6 relative z-10"
        >
          {/* Badge */}
          <motion.div custom={0} variants={reveal} initial="hidden" animate="visible" className="flex justify-center mb-8">
            <div className="glass inline-flex items-center gap-2.5 px-4 py-2 rounded-full">
              <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
              <span className="text-[11px] font-medium" style={{ color: 'rgba(255,255,255,0.6)' }}>{content.tagline}</span>
            </div>
          </motion.div>

          {/* Headline */}
          <motion.h1
            custom={1} variants={reveal} initial="hidden" animate="visible"
            className="text-gradient mb-8"
            style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(3rem, 7vw, 6rem)', lineHeight: 0.95, letterSpacing: '-0.03em' }}
          >
            {content.headline}
          </motion.h1>

          {/* Subheadline */}
          <motion.p
            custom={2} variants={reveal} initial="hidden" animate="visible"
            className="text-[clamp(0.95rem,1.8vw,1.15rem)] max-w-xl mx-auto mb-14 leading-[1.7]"
            style={{ color: 'rgba(255,255,255,0.6)' }}
          >
            {content.subheadline}
          </motion.p>

          {/* Buttons */}
          <motion.div custom={3} variants={reveal} initial="hidden" animate="visible" className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <a
              href="#cta"
              className="px-8 py-3.5 rounded-xl text-[13px] font-semibold transition-all duration-300 hover:-translate-y-0.5"
              style={{ backgroundColor: '#ffffff', color: '#000000', boxShadow: '0 4px 20px rgba(255,255,255,0.1)' }}
            >
              {content.ctaText}
            </a>
            <a
              href="#features"
              className="glass px-8 py-3.5 rounded-xl text-[13px] font-medium transition-all duration-300 hover:-translate-y-0.5"
            >
              Learn More
            </a>
          </motion.div>
        </motion.div>

        {/* Scroll indicator */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 2.5 }}
          className="absolute bottom-10 left-1/2 -translate-x-1/2"
        >
          <motion.div
            animate={{ y: [0, 6, 0] }}
            transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
            className="w-5 h-8 rounded-full flex items-start justify-center pt-1.5"
            style={{ border: '1px solid rgba(255,255,255,0.15)' }}
          >
            <div className="w-1 h-1.5 rounded-full bg-white/40" />
          </motion.div>
        </motion.div>
      </div>
    </Section>
  )
}
`
}

export function generateFeatures(spec: ProjectSpec, preset: StylePreset): string {
  const fs = spec.sections.find(s => s.type === 'features')
  return `'use client'

import { motion } from 'framer-motion'
import { content } from '@/config/content'
import { Section } from '@/components/ui/Section'

const features = content.sections.find(s => s.id === 'features')

const reveal = {
  hidden: { opacity: 0, transform: 'translate3d(0, 40px, -60px) rotateX(10deg)' },
  visible: (i: number) => ({
    opacity: 1,
    transform: 'translate3d(0, 0, 0) rotateX(0deg)',
    transition: { duration: 0.8, delay: i * 0.1, ease: [0.16, 1, 0.3, 1] },
  }),
}

export function Features() {
  return (
    <Section className="py-32 md:py-44" id="features">
      <div className="max-w-6xl mx-auto px-6" style={{ perspective: '1200px' }}>
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
          className="max-w-2xl mb-20 md:mb-28"
        >
          <p className="text-[11px] uppercase tracking-[0.3em] mb-5" style={{ color: 'rgba(255,255,255,0.4)' }}>
            Capabilities
          </p>
          <h2 className="text-gradient mb-6">
            ${fs?.headline || 'Built Different'}
          </h2>
          <p className="text-[clamp(0.95rem,1.5vw,1.1rem)] leading-[1.7]" style={{ color: 'rgba(255,255,255,0.6)' }}>
            ${fs?.subtext || 'Every detail engineered to perfection.'}
          </p>
        </motion.div>

        {/* Bento grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {features?.items?.map((feat, i) => (
            <motion.div
              key={feat.title}
              custom={i}
              variants={reveal}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, margin: '-40px' }}
              className="glass rounded-3xl p-8 md:p-10 transition-all duration-500 hover:bg-white/[0.06] hover:border-white/[0.14] group"
              style={{ transformStyle: 'preserve-3d' }}
            >
              <span className="text-[10px] font-mono tracking-wider block mb-8" style={{ color: 'rgba(255,255,255,0.35)' }}>
                0{i + 1}
              </span>
              <div className="w-8 h-[2px] mb-6 transition-all duration-500 group-hover:w-12" style={{ backgroundColor: '${preset.palette.accent}' }} />
              <h3 className="text-lg md:text-xl font-semibold mb-4 leading-snug" style={{ fontFamily: 'var(--font-display)' }}>
                {feat.title}
              </h3>
              <p className="text-[14px] leading-[1.7]" style={{ color: 'rgba(255,255,255,0.5)' }}>
                {feat.description}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </Section>
  )
}
`
}

export function generateShowcase(spec: ProjectSpec, preset: StylePreset): string {
  const ss = spec.sections.find(s => s.type === 'showcase')
  return `'use client'

import { motion, useScroll, useTransform } from 'framer-motion'
import { useRef } from 'react'
import { Section } from '@/components/ui/Section'

export function Showcase() {
  const ref = useRef(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] })
  const y = useTransform(scrollYProgress, [0, 1], [80, -80])
  const opacity = useTransform(scrollYProgress, [0, 0.2, 0.8, 1], [0, 1, 1, 0])
  const scale = useTransform(scrollYProgress, [0, 0.3, 0.7, 1], [0.92, 1, 1, 0.92])

  return (
    <Section className="py-32 md:py-44 overflow-hidden" id="showcase">
      <div ref={ref} className="max-w-6xl mx-auto px-6">
        <motion.div style={{ y, opacity }} className="text-center mb-16 md:mb-24">
          <p className="text-[11px] uppercase tracking-[0.3em] mb-5" style={{ color: 'rgba(255,255,255,0.4)' }}>
            Showcase
          </p>
          <h2 className="text-gradient mb-6">
            ${ss?.headline || 'See It In Action'}
          </h2>
          <p className="text-[clamp(0.95rem,1.5vw,1.1rem)] max-w-lg mx-auto leading-[1.7]" style={{ color: 'rgba(255,255,255,0.6)' }}>
            ${ss?.subtext || 'Where vision meets reality.'}
          </p>
        </motion.div>

        <motion.div style={{ scale }} className="relative">
          <div className="glass rounded-3xl overflow-hidden aspect-[16/9] relative">
            <div
              className="absolute inset-0"
              style={{ background: 'radial-gradient(ellipse at 30% 50%, ${preset.palette.accent}08, transparent 70%)' }}
            />
            <div className="w-full h-full flex items-center justify-center relative z-10">
              <div className="text-center">
                <div
                  className="w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-5"
                  style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}
                >
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="rgba(255,255,255,0.7)"><path d="M8 5v14l11-7z"/></svg>
                </div>
                <p className="text-sm" style={{ color: 'rgba(255,255,255,0.4)' }}>Interactive Preview</p>
              </div>
            </div>
          </div>
          <div className="absolute -bottom-16 left-1/2 -translate-x-1/2 w-2/3 h-32 blur-[80px] opacity-15 rounded-full" style={{ backgroundColor: '${preset.palette.accent}' }} />
        </motion.div>
      </div>
    </Section>
  )
}
`
}

export function generateCTA(spec: ProjectSpec, preset: StylePreset): string {
  const cs = spec.sections.find(s => s.type === 'cta')
  return `'use client'

import { motion } from 'framer-motion'
import { Section } from '@/components/ui/Section'
import { content } from '@/config/content'

export function CTA() {
  return (
    <Section className="py-32 md:py-52" id="cta">
      <div className="max-w-4xl mx-auto px-6 text-center relative">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[300px] rounded-full blur-[140px] opacity-[0.08]" style={{ backgroundColor: '${preset.palette.accent}' }} />

        <motion.div
          initial={{ opacity: 0, transform: 'translate3d(0, 50px, -80px) rotateX(15deg)' }}
          whileInView={{ opacity: 1, transform: 'translate3d(0, 0, 0) rotateX(0deg)' }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
          className="relative z-10"
          style={{ perspective: '1200px' }}
        >
          <p className="text-[11px] uppercase tracking-[0.3em] mb-6" style={{ color: 'rgba(255,255,255,0.4)' }}>
            Get Started
          </p>
          <h2 className="text-gradient mb-8">
            ${cs?.headline || 'Ready?'}
          </h2>
          <p className="text-[clamp(0.95rem,1.5vw,1.1rem)] mb-14 max-w-lg mx-auto leading-[1.7]" style={{ color: 'rgba(255,255,255,0.6)' }}>
            ${cs?.subtext || 'Join the next generation.'}
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <a
              href="#contact"
              className="px-8 py-3.5 rounded-xl text-[13px] font-semibold transition-all duration-300 hover:-translate-y-0.5"
              style={{ backgroundColor: '#ffffff', color: '#000000', boxShadow: '0 4px 20px rgba(255,255,255,0.1)' }}
            >
              {content.ctaText}
            </a>
            <a href="#features" className="glass px-8 py-3.5 rounded-xl text-[13px] font-medium transition-all duration-300 hover:-translate-y-0.5">
              Learn More
            </a>
          </div>
          <p className="mt-8 text-xs" style={{ color: 'rgba(255,255,255,0.35)' }}>{content.ctaSubtext}</p>
        </motion.div>
      </div>
    </Section>
  )
}
`
}

export function generateContact(spec: ProjectSpec, preset: StylePreset): string {
  const cs = spec.sections.find(s => s.type === 'contact')
  return `'use client'

import { motion } from 'framer-motion'
import { Section } from '@/components/ui/Section'

const reveal = {
  hidden: { opacity: 0, transform: 'translate3d(0, 40px, -60px) rotateX(10deg)' },
  visible: (i: number) => ({
    opacity: 1,
    transform: 'translate3d(0, 0, 0) rotateX(0deg)',
    transition: { duration: 0.8, delay: i * 0.1, ease: [0.16, 1, 0.3, 1] },
  }),
}

export function Contact() {
  return (
    <Section className="py-32 md:py-44" id="contact">
      <div className="max-w-5xl mx-auto px-6" style={{ perspective: '1200px' }}>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 lg:gap-24">
          {/* Left */}
          <motion.div custom={0} variants={reveal} initial="hidden" whileInView="visible" viewport={{ once: true, margin: '-80px' }}>
            <p className="text-[11px] uppercase tracking-[0.3em] mb-5" style={{ color: 'rgba(255,255,255,0.4)' }}>Contact</p>
            <h2 className="text-gradient mb-6">${cs?.headline || 'Get In Touch'}</h2>
            <p className="text-[15px] leading-[1.7] mb-8" style={{ color: 'rgba(255,255,255,0.5)' }}>
              ${cs?.subtext || "Have a project in mind? We'd love to hear from you. Send us a message and we'll respond as soon as possible."}
            </p>
          </motion.div>

          {/* Right — form */}
          <motion.div custom={1} variants={reveal} initial="hidden" whileInView="visible" viewport={{ once: true, margin: '-80px' }}>
            <form className="space-y-4" onSubmit={(e) => e.preventDefault()}>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] tracking-wider block mb-2" style={{ color: 'rgba(255,255,255,0.4)' }}>Name</label>
                  <input type="text" placeholder="John Doe" className="w-full glass px-4 py-3.5 rounded-xl text-sm bg-transparent transition-all duration-300 focus:border-white/20" />
                </div>
                <div>
                  <label className="text-[11px] tracking-wider block mb-2" style={{ color: 'rgba(255,255,255,0.4)' }}>Email</label>
                  <input type="email" placeholder="john@example.com" className="w-full glass px-4 py-3.5 rounded-xl text-sm bg-transparent transition-all duration-300 focus:border-white/20" />
                </div>
              </div>
              <div>
                <label className="text-[11px] tracking-wider block mb-2" style={{ color: 'rgba(255,255,255,0.4)' }}>Message</label>
                <textarea placeholder="Tell us what you're looking for…" rows={5} className="w-full glass px-4 py-3.5 rounded-xl text-sm bg-transparent transition-all duration-300 focus:border-white/20 resize-none" />
              </div>
              <button
                type="submit"
                className="w-full py-3.5 rounded-xl text-[13px] font-semibold transition-all duration-300 hover:-translate-y-0.5"
                style={{ backgroundColor: '#ffffff', color: '#000000' }}
              >
                Send Message
              </button>
            </form>
          </motion.div>
        </div>
      </div>

      {/* Footer */}
      <div className="max-w-5xl mx-auto px-6 mt-32 pt-8" style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium" style={{ fontFamily: 'var(--font-display)' }}>${spec.brandName}</span>
          <span className="text-xs" style={{ color: 'rgba(255,255,255,0.35)' }}>\\u00a9 {new Date().getFullYear()}</span>
        </div>
      </div>
    </Section>
  )
}
`
}
