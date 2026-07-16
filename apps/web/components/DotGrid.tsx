'use client'

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'

/**
 * Interactive mouse-parallax dotted background.
 *
 * Landing page ('/') only — gated by route so it does NOT render on /login,
 * /signup, or the app pages, which stay clean. Keeps id="dot-grid" so the
 * fixed / full-screen styling in globals.css still applies.
 */
export function DotGrid() {
  const pathname = usePathname()
  const enabled = pathname === '/'
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (!enabled) return
    const c = canvasRef.current
    if (!c) return
    const ctx = c.getContext('2d')
    if (!ctx) return

    let mx = -999
    let my = -999
    const gap = 24
    const radius = 200
    const strength = 18
    let raf = 0

    const onMove = (e: MouseEvent) => { mx = e.clientX; my = e.clientY + window.scrollY }
    window.addEventListener('mousemove', onMove, { passive: true })

    const draw = () => {
      const w = window.innerWidth
      const viewH = window.innerHeight
      const scrollT = window.scrollY
      const dpr = window.devicePixelRatio || 1
      if (c.width !== w * dpr || c.height !== viewH * dpr) {
        c.width = w * dpr; c.height = viewH * dpr
        c.style.width = w + 'px'; c.style.height = viewH + 'px'
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      }
      ctx.clearRect(0, 0, w, viewH)
      const startRow = Math.floor(scrollT / gap)
      const endRow = Math.ceil((scrollT + viewH) / gap)
      const cols = Math.ceil(w / gap)
      for (let r = startRow; r <= endRow; r++) {
        for (let col = 0; col <= cols; col++) {
          const dotX = col * gap
          const dotY = r * gap
          const screenY = dotY - scrollT
          const dx = dotX - mx
          const dy = dotY - my
          const dist = Math.sqrt(dx * dx + dy * dy)
          let offsetX = 0
          let offsetY = 0
          let scale = 1
          if (dist < radius) {
            const force = 1 - dist / radius
            const angle = Math.atan2(dy, dx)
            offsetX = Math.cos(angle) * force * strength
            offsetY = Math.sin(angle) * force * strength
            scale = 1 + force * 1.5
          }
          const alpha = dist < radius ? 0.07 + (1 - dist / radius) * 0.15 : 0.07
          ctx.beginPath()
          ctx.arc(dotX + offsetX, screenY + offsetY, 0.8 * scale, 0, 6.283)
          ctx.fillStyle = 'rgba(255,255,255,' + alpha + ')'
          ctx.fill()
        }
      }
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('mousemove', onMove)
    }
  }, [enabled])

  if (!enabled) return null
  return <canvas id="dot-grid" ref={canvasRef} aria-hidden="true" />
}
