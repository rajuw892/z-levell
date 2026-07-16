import type { ProjectSpec, StylePreset } from '@zlevel/types'

export function generateStatsCounter(spec: ProjectSpec, preset: StylePreset): string {
  const specStats = spec.sections.find(s => s.type.startsWith('stats'))?.stats
  const stats = (specStats?.length ? specStats : [
    { value: '99', suffix: '%', label: 'Efficiency' },
    { value: '10', suffix: 'x', label: 'Faster' },
    { value: '500', suffix: '+', label: 'Delivered' },
    { value: '4.9', suffix: '/5', label: 'Rating' },
  ]).map(s => ({ value: parseFloat(s.value) || 0, suffix: s.suffix ?? '', label: s.label, decimals: s.value.includes('.') ? 1 : 0 }))
  return `'use client'

import { motion, useInView, useMotionValue, useTransform, animate } from 'framer-motion'
import { useRef, useEffect, useState } from 'react'
import { Section } from '@/components/ui/Section'

const STATS = ${JSON.stringify(stats)}

function AnimatedNumber({ value, suffix, decimals = 0 }: { value: number; suffix: string; decimals?: number }) {
  const ref = useRef(null)
  const isInView = useInView(ref, { once: true, margin: '-100px' })
  const [display, setDisplay] = useState('0')

  useEffect(() => {
    if (!isInView) return
    const controls = animate(0, value, {
      duration: 2,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => setDisplay(v.toFixed(decimals)),
    })
    return () => controls.stop()
  }, [isInView, value, decimals])

  return (
    <span ref={ref} className="tabular-nums">
      {display}{suffix}
    </span>
  )
}

export function Stats() {
  return (
    <Section className="py-24 md:py-36" id="stats">
      <div className="max-w-5xl mx-auto px-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8 md:gap-12">
          {STATS.map((stat, i) => (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-50px' }}
              transition={{ duration: 0.7, delay: i * 0.1, ease: [0.16, 1, 0.3, 1] }}
              className="text-center"
            >
              <div className="text-4xl md:text-5xl lg:text-6xl font-bold mb-3" style={{ fontFamily: 'var(--font-display)' }}>
                <AnimatedNumber value={stat.value} suffix={stat.suffix} decimals={stat.decimals} />
              </div>
              <p className="text-[13px]" style={{ color: 'rgba(255,255,255,0.4)' }}>{stat.label}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </Section>
  )
}
`
}
