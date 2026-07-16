import type { StylePreset } from '@zlevel/types'

export function generateButton(preset: StylePreset): string {
  return `'use client'

import { ReactNode } from 'react'
import { motion } from 'framer-motion'
import clsx from 'clsx'

interface ButtonProps {
  children: ReactNode
  size?: 'sm' | 'md' | 'lg'
  variant?: 'primary' | 'secondary' | 'ghost'
  className?: string
  onClick?: () => void
}

export function Button({ children, size = 'md', variant = 'primary', className, onClick }: ButtonProps) {
  return (
    <motion.button
      whileHover={{ scale: 1.03 }}
      whileTap={{ scale: 0.98 }}
      transition={{ duration: 0.2 }}
      onClick={onClick}
      className={clsx(
        'relative inline-flex items-center justify-center font-medium tracking-wide uppercase transition-all duration-300 cursor-pointer',
        {
          'px-5 py-2.5 text-[11px] rounded-lg': size === 'sm',
          'px-8 py-3.5 text-xs rounded-xl': size === 'md',
          'px-12 py-5 text-sm rounded-2xl': size === 'lg',
        },
        className
      )}
      style={
        variant === 'primary'
          ? {
              backgroundColor: '${preset.palette.accent}',
              color: '${preset.palette.background}',
              boxShadow: '0 0 30px ${preset.palette.accent}25',
            }
          : variant === 'secondary'
          ? {
              backgroundColor: 'transparent',
              color: '${preset.palette.text}',
              border: '1px solid rgba(255,255,255,0.12)',
            }
          : {
              backgroundColor: 'transparent',
              color: '${preset.palette.muted}',
            }
      }
    >
      {children}
    </motion.button>
  )
}
`
}

export function generateBadge(preset: StylePreset): string {
  return `'use client'

interface BadgeProps {
  children: React.ReactNode
  variant?: 'default' | 'accent'
}

export function Badge({ children, variant = 'default' }: BadgeProps) {
  return (
    <span
      className="inline-flex items-center px-3 py-1 rounded-full text-[10px] font-medium tracking-wider uppercase"
      style={
        variant === 'accent'
          ? {
              backgroundColor: '${preset.palette.accent}15',
              color: '${preset.palette.accent}',
              border: '1px solid ${preset.palette.accent}25',
            }
          : {
              backgroundColor: 'rgba(255,255,255,0.04)',
              color: '${preset.palette.muted}',
              border: '1px solid rgba(255,255,255,0.06)',
            }
      }
    >
      {children}
    </span>
  )
}
`
}

export function generateSection(): string {
  return `'use client'

import { ReactNode } from 'react'
import clsx from 'clsx'

interface SectionProps {
  children: ReactNode
  className?: string
  id?: string
}

export function Section({ children, className, id }: SectionProps) {
  return (
    <section id={id} className={clsx('relative w-full', className)}>
      {children}
    </section>
  )
}
`
}
