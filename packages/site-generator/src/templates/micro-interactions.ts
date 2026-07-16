import type { StylePreset } from '@zlevel/types'

export function generateCursorGlow(preset: StylePreset): string {
  return `'use client'

import { useEffect, useRef } from 'react'

export function CursorGlow() {
  const glowRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const glow = glowRef.current
    if (!glow) return

    // Only enable on fine-pointer devices (no touch)
    const mq = window.matchMedia('(pointer: fine)')
    if (!mq.matches) return

    let mx = 0, my = 0, cx = 0, cy = 0
    let running = true

    const onMove = (e: MouseEvent) => { mx = e.clientX; my = e.clientY }
    window.addEventListener('mousemove', onMove, { passive: true })

    const tick = () => {
      if (!running) return
      cx += (mx - cx) * 0.12
      cy += (my - cy) * 0.12
      glow.style.transform = 'translate(' + cx + 'px, ' + cy + 'px) translate(-50%, -50%)'
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)

    return () => { running = false; window.removeEventListener('mousemove', onMove) }
  }, [])

  return (
    <div
      ref={glowRef}
      className="fixed top-0 left-0 pointer-events-none z-[60]"
      style={{
        width: '400px',
        height: '400px',
        borderRadius: '50%',
        background: 'radial-gradient(circle, ${preset.palette.accent}06 0%, transparent 70%)',
        willChange: 'transform',
      }}
    />
  )
}
`
}

export function generateMagneticButton(preset: StylePreset): string {
  return `'use client'

import { useRef, useState, ReactNode } from 'react'
import { motion } from 'framer-motion'

interface MagneticButtonProps {
  children: ReactNode
  className?: string
  style?: React.CSSProperties
  href?: string
  strength?: number
}

export function MagneticButton({ children, className = '', style, href, strength = 0.3 }: MagneticButtonProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ x: 0, y: 0 })

  const handleMouse = (e: React.MouseEvent) => {
    if (!ref.current) return
    // Only on fine-pointer devices
    if (!window.matchMedia('(pointer: fine)').matches) return
    const rect = ref.current.getBoundingClientRect()
    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2
    setPos({
      x: (e.clientX - cx) * strength,
      y: (e.clientY - cy) * strength,
    })
  }

  const reset = () => setPos({ x: 0, y: 0 })

  const Tag = href ? 'a' : 'div'

  return (
    <motion.div
      ref={ref}
      onMouseMove={handleMouse}
      onMouseLeave={reset}
      animate={{ x: pos.x, y: pos.y }}
      transition={{ type: 'spring', stiffness: 350, damping: 15, mass: 0.2 }}
      className="inline-block"
    >
      <Tag href={href || undefined} className={className} style={style}>
        {children}
      </Tag>
    </motion.div>
  )
}
`
}

export function generateSplitText(): string {
  return `'use client'

import { motion } from 'framer-motion'

interface SplitTextProps {
  children: string
  className?: string
  style?: React.CSSProperties
  delay?: number
  as?: 'h1' | 'h2' | 'h3' | 'p' | 'span'
}

export function SplitText({ children, className = '', style, delay = 0, as: Tag = 'span' }: SplitTextProps) {
  const chars = children.split('')

  return (
    <Tag className={className} style={{ ...style, display: 'inline-block' }} aria-label={children}>
      {chars.map((char, i) => (
        <motion.span
          key={i}
          initial={{ opacity: 0, y: 20, rotateX: 40 }}
          whileInView={{ opacity: 1, y: 0, rotateX: 0 }}
          viewport={{ once: true }}
          transition={{
            duration: 0.5,
            delay: delay + i * 0.025,
            ease: [0.16, 1, 0.3, 1],
          }}
          style={{ display: 'inline-block', whiteSpace: char === ' ' ? 'pre' : 'normal' }}
          aria-hidden="true"
        >
          {char}
        </motion.span>
      ))}
    </Tag>
  )
}
`
}
