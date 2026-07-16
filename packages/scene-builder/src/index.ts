import type {
  AssetFile, ScrollKeypoint, StylePreset, ProjectSpec,
  SceneConfig, FrameConfig, DepthLayer, AmbientConfig, GeneratedFile,
} from '@zlevel/types'

export function buildSceneConfig(
  frames: AssetFile[],
  scrollMap: ScrollKeypoint[],
  preset: StylePreset,
  _spec: ProjectSpec
): SceneConfig {
  const totalFrames = frames.length
  const frameRate = 4

  const frameConfigs: FrameConfig[] = frames.map((frame, i) => ({
    index: i,
    filename: frame.filename,
    scrollProgress: scrollMap[i]?.scrollProgress ?? i / Math.max(totalFrames - 1, 1),
    timestamp: scrollMap[i]?.timestamp ?? i / frameRate,
  }))

  const depthLayers: DepthLayer[] = []
  const layerCount = preset.scene.depthLayers
  for (let i = 0; i < layerCount; i++) {
    const ratio = i / Math.max(layerCount - 1, 1)
    depthLayers.push({
      id: `depth-${i}`,
      frameIndices: frameConfigs.map(f => f.index),
      zDepth: -1 + ratio * 2,
      parallaxFactor: 1 - ratio * preset.motion.parallaxDepth,
      opacity: 1 - ratio * 0.3,
      blendMode: preset.scene.frameBlendMode,
    })
  }

  const ambientConfig: AmbientConfig = {
    vignetteStrength: preset.scene.vignetteStrength,
    noiseGrain: preset.scene.noiseGrain,
    scanlines: preset.scene.scanlines,
    overlayColor: preset.scene.overlayColor,
    overlayOpacity: preset.scene.overlayOpacity,
  }

  return {
    totalFrames,
    frameRate,
    scrollMultiplier: preset.motion.scrollSpeed,
    frames: frameConfigs,
    depthLayers,
    ambientConfig,
  }
}

export function buildSceneComponents(config: SceneConfig, preset: StylePreset): GeneratedFile[] {
  const files: GeneratedFile[] = [
    { path: 'components/scene/ScrollVideoBackground.tsx', content: generateScrollVideoBackground(config, preset), type: 'tsx' },
    { path: 'components/scene/DepthLayer.tsx', content: generateDepthLayer(), type: 'tsx' },
    { path: 'components/scene/SceneOverlay.tsx', content: generateSceneOverlay(config, preset), type: 'tsx' },
    { path: 'hooks/useScrollProgress.ts', content: generateUseScrollProgress(), type: 'ts' },
  ]

  // Overlay selection based on preset
  const overlayImports: string[] = []
  const overlayComponents: string[] = []

  // GlowOrbs — every preset
  files.push({ path: 'components/scene/GlowOrbs.tsx', content: generateGlowOrbs(preset), type: 'tsx' })
  overlayImports.push("import { GlowOrbs } from './GlowOrbs'")
  overlayComponents.push('<GlowOrbs />')

  // ParticleField — nebula, forge, chrome (high energy presets)
  if (['nebula', 'forge', 'chrome'].includes(preset.id)) {
    files.push({ path: 'components/scene/ParticleField.tsx', content: generateParticleField(preset), type: 'tsx' })
    overlayImports.push("import { ParticleField } from './ParticleField'")
    overlayComponents.push('<ParticleField />')
  }

  // LightRays — noir, apex (cinematic/editorial presets)
  if (['noir', 'apex'].includes(preset.id)) {
    files.push({ path: 'components/scene/LightRays.tsx', content: generateLightRays(preset), type: 'tsx' })
    overlayImports.push("import { LightRays } from './LightRays'")
    overlayComponents.push('<LightRays />')
  }

  // SceneEngine with dynamic overlays
  files.push({ path: 'components/scene/SceneEngine.tsx', content: generateSceneEngine(overlayImports, overlayComponents), type: 'tsx' })

  return files
}

function generateSceneEngine(overlayImports: string[], overlayComponents: string[]): string {
  return `'use client'

import { ReactNode } from 'react'
import { ScrollVideoBackground } from './ScrollVideoBackground'
import { SceneOverlay } from './SceneOverlay'
${overlayImports.join('\n')}

export function SceneEngine({ children }: { children: ReactNode }) {
  return (
    <div className="relative">
      <ScrollVideoBackground />
      <SceneOverlay />
      {/* 3D Overlays */}
      <div className="fixed inset-0 z-[2] pointer-events-none">
        ${overlayComponents.join('\n        ')}
      </div>
      <div className="relative z-10">{children}</div>
    </div>
  )
}
`
}

function generateScrollVideoBackground(config: SceneConfig, preset: StylePreset): string {
  // Per-preset cinematic grade for the WebGL pass — same table as the static
  // renderer (generate-js.ts); values are baked into the exported component.
  const GRADES: Record<string, { tint: number[]; contrast: number; sat: number; grain: number }> = {
    apex:   { tint: [0.97, 0.995, 1.045], contrast: 1.05, sat: 1.0,  grain: 0.045 },
    forge:  { tint: [1.05, 0.975, 0.94],  contrast: 1.07, sat: 1.05, grain: 0.055 },
    noir:   { tint: [1.045, 0.99, 0.925], contrast: 1.06, sat: 1.02, grain: 0.06 },
    nebula: { tint: [0.965, 0.98, 1.06],  contrast: 1.05, sat: 1.08, grain: 0.045 },
    chrome: { tint: [1.0, 1.005, 1.02],   contrast: 1.04, sat: 0.97, grain: 0.035 },
    garden: { tint: [0.985, 1.03, 0.98],  contrast: 1.04, sat: 1.04, grain: 0.035 },
  }
  const g = GRADES[preset.id] || { tint: [1, 1, 1], contrast: 1.04, sat: 1.0, grain: 0.04 }
  const parallaxDepth = config.depthLayers.length > 1
    ? Math.max(0, Math.min(1, 1 - config.depthLayers[config.depthLayers.length - 1].parallaxFactor))
    : 0

  return `'use client'

import { useEffect, useRef, useState } from 'react'
import { useScrollProgress } from '@/hooks/useScrollProgress'

const TOTAL_FRAMES = ${config.totalFrames}
const SCROLL_MULTIPLIER = ${config.scrollMultiplier}
const PARALLAX_DEPTH = ${parallaxDepth}
const LERP_SPEED = 0.1

// Per-preset cinematic grade (tint / contrast / saturation / film grain).
const GRADE = { tint: [${g.tint.join(', ')}], contrast: ${g.contrast}, sat: ${g.sat}, grain: ${g.grain} }

// Cinematic pacing: smootherstep eases the scroll→frame map so the scrub
// dwells on the establishing shot and settles onto the reveal.
const easeScroll = (p: number) => p * p * p * (p * (p * 6 - 15) + 10)

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

const VSH = [
  'attribute vec2 aPos;',
  'varying vec2 vUv;',
  'uniform vec2 uUvScale;',
  'uniform vec2 uUvOffset;',
  'void main() {',
  '  vec2 base = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);',
  '  vUv = base * uUvScale + uUvOffset;',
  '  gl_Position = vec4(aPos, 0.0, 1.0);',
  '}',
].join('\\n')

const FSH = [
  'precision mediump float;',
  'varying vec2 vUv;',
  'uniform sampler2D uFrameA;',
  'uniform sampler2D uFrameB;',
  'uniform sampler2D uDepthA;',
  'uniform sampler2D uDepthB;',
  'uniform float uBlend;',
  'uniform float uDepthMix;',
  'uniform float uHasDepth;',
  'uniform vec2 uParallax;',
  'uniform float uTime;',
  'uniform float uGrain;',
  'uniform vec3 uTint;',
  'uniform float uContrast;',
  'uniform float uSat;',
  'float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
  'void main() {',
  '  float depth = mix(texture2D(uDepthA, vUv).r, texture2D(uDepthB, vUv).r, uDepthMix);',
  '  vec2 uv = clamp(vUv + uParallax * (depth - 0.5) * uHasDepth, 0.002, 0.998);',
  '  vec3 c = mix(texture2D(uFrameA, uv).rgb, texture2D(uFrameB, uv).rgb, uBlend);',
  '  c = (c - 0.5) * uContrast + 0.5;',
  '  float l = dot(c, vec3(0.299, 0.587, 0.114));',
  '  c = mix(vec3(l), c, uSat);',
  '  c *= uTint;',
  '  float g = (hash(floor(vUv * vec2(1920.0, 1080.0)) + vec2(fract(uTime) * 61.0, fract(uTime * 0.7) * 83.0)) - 0.5) * uGrain * (1.0 - l * 0.65);',
  '  gl_FragColor = vec4(c + g, 1.0);',
  '}',
].join('\\n')

type GLState = {
  gl: WebGLRenderingContext
  U: Record<string, WebGLUniformLocation | null>
  texA: WebGLTexture; texB: WebGLTexture; texDA: WebGLTexture; texDB: WebGLTexture
  texAIdx: number; texBIdx: number; hasDepth: number
  px: number; py: number; tx: number; ty: number
}

export function ScrollVideoBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const imagesRef = useRef<(HTMLImageElement | undefined)[]>(new Array(TOTAL_FRAMES))
  const readyRef = useRef<boolean[]>(new Array(TOTAL_FRAMES).fill(false))
  const [loaded, setLoaded] = useState(false)
  const [loadProgress, setLoadProgress] = useState(0)
  // 'gl' = WebGL depth-parallax renderer; '2d' = canvas fallback (WebGL
  // unavailable or context lost). The canvas is keyed by mode so a fallback
  // remounts a fresh element — a canvas is locked to its first context kind.
  const [mode, setMode] = useState<'gl' | '2d'>('gl')
  const currentFrameRef = useRef(0)
  const targetFrameRef = useRef(0)
  const reducedRef = useRef(false)
  const scrollProgress = useScrollProgress()

  // Progressive + adaptive preload: load a coarse layer first (fast first
  // paint), then stream the rest. Mobile / data-saver loads a sparser set.
  // Reduced motion shows only the establishing frame, so only it is fetched.
  useEffect(() => {
    let cancelled = false
    reducedRef.current = prefersReducedMotion()
    const conn = (navigator as unknown as { connection?: { saveData?: boolean } }).connection
    const lite = window.matchMedia('(max-width: 768px)').matches || !!(conn && conn.saveData)
    const coarseStride = lite ? 6 : 3
    const coarse: number[] = []
    for (let i = 0; i < TOTAL_FRAMES; i += coarseStride) coarse.push(i)
    if (coarse.length && coarse[coarse.length - 1] !== TOTAL_FRAMES - 1) coarse.push(TOTAL_FRAMES - 1)

    const loadFrame = (i: number, cb?: () => void) => {
      // Remount-safe (React StrictMode mounts effects twice in dev): if the
      // image already exists from a previous run, still deliver the callback —
      // otherwise the loader's completion counter never reaches its target.
      const existing = imagesRef.current[i]
      if (existing) {
        if (readyRef.current[i] || existing.complete) { readyRef.current[i] = true; if (cb) cb() }
        else if (cb) {
          existing.addEventListener('load', () => { readyRef.current[i] = true; cb() }, { once: true })
          existing.addEventListener('error', () => cb(), { once: true })
        }
        return
      }
      const img = new Image()
      img.decoding = 'async'
      img.onload = () => { readyRef.current[i] = true; if (cb) cb() }
      img.onerror = () => { if (cb) cb() }
      img.src = '/frames/frame-' + String(i + 1).padStart(4, '0') + '.webp'
      imagesRef.current[i] = img
    }

    const fillDense = () => {
      let n = 0
      const next = () => {
        if (cancelled) return
        while (n < TOTAL_FRAMES && imagesRef.current[n]) n++
        if (n >= TOTAL_FRAMES) return
        loadFrame(n, () => requestAnimationFrame(next))
      }
      next()
    }

    if (reducedRef.current) {
      loadFrame(0, () => { if (!cancelled) { setLoadProgress(1); setLoaded(true) } })
      return () => { cancelled = true }
    }

    let done = 0
    coarse.forEach((i) => loadFrame(i, () => {
      done++
      if (!cancelled) setLoadProgress(done / coarse.length)
      if (done === coarse.length && !cancelled) {
        setLoaded(true)
        if (!lite) fillDense()
      }
    }))
    return () => { cancelled = true }
  }, [])

  // Scroll → eased frame target. Reduced motion pins the establishing frame.
  useEffect(() => {
    if (!loaded || reducedRef.current) return
    const progress = Math.min(1, Math.max(0, scrollProgress * SCROLL_MULTIPLIER))
    targetFrameRef.current = easeScroll(progress) * (TOTAL_FRAMES - 1)
  }, [scrollProgress, loaded])

  // ─── Render engine — one effect per (loaded, mode) ───
  useEffect(() => {
    if (!loaded) return
    const canvas = canvasRef.current
    if (!canvas) return
    let running = true
    let raf = 0
    const images = imagesRef.current
    const ready = readyRef.current

    const nearestReady = (i: number): number => {
      i = Math.max(0, Math.min(TOTAL_FRAMES - 1, i))
      if (ready[i]) return i
      for (let d = 1; d < TOTAL_FRAMES; d++) {
        if (i - d >= 0 && ready[i - d]) return i - d
        if (i + d < TOTAL_FRAMES && ready[i + d]) return i + d
      }
      return -1
    }

    const sizeCanvas = () => {
      const dpr = window.devicePixelRatio || 1
      const w = window.innerWidth, h = window.innerHeight
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr; canvas.height = h * dpr
        canvas.style.width = w + 'px'; canvas.style.height = h + 'px'
        return true
      }
      return false
    }

    /* ── 2D path (fallback + reduced motion) ── */
    const start2d = () => {
      const ctx = canvas.getContext('2d')
      if (!ctx) return () => {}

      const blit = (img: HTMLImageElement | undefined, alpha: number, w: number, h: number) => {
        if (!img || !img.complete || !img.naturalWidth) return
        ctx.globalAlpha = alpha
        const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight)
        ctx.drawImage(img, (w - img.naturalWidth * scale) / 2, (h - img.naturalHeight * scale) / 2, img.naturalWidth * scale, img.naturalHeight * scale)
      }

      const draw2d = (f: number, vel: number) => {
        sizeCanvas()
        const dpr = window.devicePixelRatio || 1
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        const w = window.innerWidth, h = window.innerHeight
        const idx = Math.max(0, Math.min(f, TOTAL_FRAMES - 1))
        const floor = Math.floor(idx)
        const lo = nearestReady(floor)
        if (lo < 0) return
        ctx.clearRect(0, 0, w, h)
        blit(images[lo], 1, w, h)
        const hi = Math.min(floor + 1, TOTAL_FRAMES - 1)
        const bl = idx - floor
        if (bl > 0.01 && ready[hi] && hi !== lo) blit(images[hi], bl, w, h)
        // Velocity motion blur — ghost neighbours on fast scrub.
        if (vel > 0.9) {
          const dir = targetFrameRef.current >= currentFrameRef.current ? 1 : -1
          const a = Math.min(0.35, (vel - 0.9) * 0.25)
          const n1 = nearestReady(floor + dir)
          if (n1 >= 0 && n1 !== lo) blit(images[n1], a, w, h)
        }
        ctx.globalAlpha = 1
      }

      if (reducedRef.current) {
        draw2d(0, 0)
        const onResize = () => draw2d(0, 0)
        window.addEventListener('resize', onResize)
        return () => window.removeEventListener('resize', onResize)
      }

      const tick = () => {
        if (!running) return
        const diff = targetFrameRef.current - currentFrameRef.current
        if (Math.abs(diff) > 0.01) {
          const step = diff * LERP_SPEED
          currentFrameRef.current += step
          draw2d(currentFrameRef.current, Math.abs(step))
        }
        raf = requestAnimationFrame(tick)
      }
      draw2d(currentFrameRef.current, 0)
      raf = requestAnimationFrame(tick)
      const onResize = () => draw2d(currentFrameRef.current, 0)
      window.addEventListener('resize', onResize)
      return () => window.removeEventListener('resize', onResize)
    }

    /* ── WebGL path — depth parallax, grade, animated grain ── */
    const startGl = (): (() => void) | null => {
      const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'high-performance' })
      if (!gl) return null
      const sh = (type: number, src: string) => {
        const s = gl.createShader(type)!
        gl.shaderSource(s, src); gl.compileShader(s)
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader')
        return s
      }
      const prog = gl.createProgram()!
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, VSH))
      gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FSH))
      gl.linkProgram(prog)
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link')
      gl.useProgram(prog)

      const buf = gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, buf)
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
      const loc = gl.getAttribLocation(prog, 'aPos')
      gl.enableVertexAttribArray(loc)
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)

      const U: Record<string, WebGLUniformLocation | null> = {}
      ;['uUvScale', 'uUvOffset', 'uFrameA', 'uFrameB', 'uDepthA', 'uDepthB', 'uBlend', 'uDepthMix',
        'uHasDepth', 'uParallax', 'uTime', 'uGrain', 'uTint', 'uContrast', 'uSat'
      ].forEach(n => { U[n] = gl.getUniformLocation(prog, n) })

      const mkTex = (unit: number) => {
        const t = gl.createTexture()!
        gl.activeTexture(gl.TEXTURE0 + unit)
        gl.bindTexture(gl.TEXTURE_2D, t)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
        return t
      }
      const st: GLState = {
        gl, U, texA: mkTex(0), texB: mkTex(1), texDA: mkTex(2), texDB: mkTex(3),
        texAIdx: -1, texBIdx: -1, hasDepth: 0, px: 0, py: 0, tx: 0, ty: 0,
      }
      gl.uniform1i(U.uFrameA, 0); gl.uniform1i(U.uFrameB, 1)
      gl.uniform1i(U.uDepthA, 2); gl.uniform1i(U.uDepthB, 3)
      gl.uniform3fv(U.uTint, GRADE.tint)
      gl.uniform1f(U.uContrast, GRADE.contrast)
      gl.uniform1f(U.uSat, GRADE.sat)
      gl.uniform1f(U.uGrain, GRADE.grain)
      gl.uniform1f(U.uHasDepth, 0)

      // Optional depth maps — displacement turns on when both land.
      let dLoaded = 0
      const loadDepth = (src: string, unit: number, tex: WebGLTexture) => {
        const im = new Image()
        im.onload = () => {
          if (!running) return
          gl.activeTexture(gl.TEXTURE0 + unit)
          gl.bindTexture(gl.TEXTURE_2D, tex)
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im)
          if (++dLoaded === 2) { st.hasDepth = 1; gl.uniform1f(U.uHasDepth, 1) }
        }
        im.src = src
      }
      loadDepth('/depth-start.webp', 2, st.texDA)
      loadDepth('/depth-end.webp', 3, st.texDB)

      const finePointer = window.matchMedia('(pointer:fine)').matches
      const onMouse = (e: MouseEvent) => {
        st.tx = (e.clientX / window.innerWidth - 0.5) * (0.004 + PARALLAX_DEPTH * 0.036)
        st.ty = (e.clientY / window.innerHeight - 0.5) * (0.003 + PARALLAX_DEPTH * 0.026)
      }
      if (finePointer) window.addEventListener('mousemove', onMouse, { passive: true })

      const onLost = (e: Event) => { e.preventDefault(); setMode('2d') }
      canvas.addEventListener('webglcontextlost', onLost)

      const up = (unit: number, tex: WebGLTexture, img: HTMLImageElement) => {
        gl.activeTexture(gl.TEXTURE0 + unit)
        gl.bindTexture(gl.TEXTURE_2D, tex)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img)
      }

      const glDraw = () => {
        sizeCanvas()
        gl.viewport(0, 0, canvas.width, canvas.height)
        const idx = Math.max(0, Math.min(currentFrameRef.current, TOTAL_FRAMES - 1))
        const floor = Math.floor(idx)
        const lo = nearestReady(floor)
        if (lo < 0) return
        const hi = Math.min(floor + 1, TOTAL_FRAMES - 1)
        const useHi = ready[hi] && hi !== lo
        if (st.texAIdx !== lo) { up(0, st.texA, images[lo]!); st.texAIdx = lo }
        const bIdx = useHi ? hi : lo
        if (st.texBIdx !== bIdx) { up(1, st.texB, images[bIdx]!); st.texBIdx = bIdx }

        const img = images[lo]!
        const ir = img.naturalWidth / img.naturalHeight
        const vr = window.innerWidth / window.innerHeight
        if (ir > vr) { gl.uniform2f(U.uUvScale, vr / ir, 1); gl.uniform2f(U.uUvOffset, (1 - vr / ir) / 2, 0) }
        else { gl.uniform2f(U.uUvScale, 1, ir / vr); gl.uniform2f(U.uUvOffset, 0, (1 - ir / vr) / 2) }

        const t = performance.now() / 1000
        if (!finePointer && st.hasDepth) { st.tx = Math.sin(t * 0.22) * (0.002 + PARALLAX_DEPTH * 0.012); st.ty = Math.cos(t * 0.17) * (0.002 + PARALLAX_DEPTH * 0.009) }
        st.px += (st.tx - st.px) * 0.06
        st.py += (st.ty - st.py) * 0.06

        gl.uniform1f(U.uBlend, useHi ? idx - floor : 0)
        gl.uniform1f(U.uDepthMix, TOTAL_FRAMES > 1 ? idx / (TOTAL_FRAMES - 1) : 0)
        gl.uniform2f(U.uParallax, st.px, st.py)
        gl.uniform1f(U.uTime, t % 3600)
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      }

      const tick = () => {
        if (!running) return
        const diff = targetFrameRef.current - currentFrameRef.current
        if (Math.abs(diff) > 0.01) currentFrameRef.current += diff * LERP_SPEED
        try { glDraw() } catch { setMode('2d'); return }
        raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)

      return () => {
        if (finePointer) window.removeEventListener('mousemove', onMouse)
        canvas.removeEventListener('webglcontextlost', onLost)
      }
    }

    let cleanup: (() => void) | null = null
    if (reducedRef.current || mode === '2d') {
      cleanup = start2d()
    } else {
      try { cleanup = startGl() } catch { cleanup = null }
      if (!cleanup) { setMode('2d'); return }
    }

    return () => { running = false; cancelAnimationFrame(raf); if (cleanup) cleanup() }
  }, [loaded, mode])

  return (
    <>
      <canvas
        key={mode}
        ref={canvasRef}
        className="fixed inset-0 w-full h-full z-0"
        style={{ pointerEvents: 'none' }}
      />
      {/* Loading indicator */}
      {!loaded && (
        <div className="fixed inset-0 z-0 flex items-center justify-center" style={{ backgroundColor: 'var(--color-bg)' }}>
          <div className="text-center">
            <div className="w-24 h-[2px] rounded-full overflow-hidden mb-3" style={{ backgroundColor: 'rgba(255,255,255,0.06)' }}>
              <div className="h-full rounded-full transition-all duration-300" style={{ width: (loadProgress * 100) + '%', backgroundColor: 'var(--color-accent)' }} />
            </div>
            <p className="text-[10px] uppercase tracking-[0.2em]" style={{ color: 'var(--color-muted)' }}>
              Loading experience
            </p>
          </div>
        </div>
      )}
    </>
  )
}
`
}
function generateDepthLayer(): string {
  return `'use client'

import { motion, useTransform, useScroll } from 'framer-motion'
import { useRef, ReactNode } from 'react'

interface DepthLayerProps {
  children: ReactNode
  parallaxFactor?: number
  opacity?: number
  className?: string
}

export function DepthLayer({ children, parallaxFactor = 0.5, opacity = 1, className = '' }: DepthLayerProps) {
  const ref = useRef(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] })
  const y = useTransform(scrollYProgress, [0, 1], [100 * parallaxFactor, -100 * parallaxFactor])

  return (
    <motion.div ref={ref} style={{ y, opacity }} className={className}>
      {children}
    </motion.div>
  )
}
`
}

function generateSceneOverlay(config: SceneConfig, preset: StylePreset): string {
  const scene = config.ambientConfig
  const blendMode = config.depthLayers[0]?.blendMode ?? preset.scene.frameBlendMode
  return `'use client'

export function SceneOverlay() {
  return (
    <div className="fixed inset-0 z-[1] pointer-events-none">
      {/* Color overlay */}
      <div
        className="absolute inset-0"
        style={{
          backgroundColor: '${scene.overlayColor}',
          opacity: ${scene.overlayOpacity},
          mixBlendMode: '${blendMode}',
        }}
      />

      {/* Vignette — strong cinematic edge darkening */}
      <div
        className="absolute inset-0"
        style={{
          background: 'radial-gradient(ellipse at center, transparent 30%, rgba(0,0,0,${scene.vignetteStrength}) 100%)',
        }}
      />

      {/* Top fade for nav readability */}
      <div
        className="absolute top-0 left-0 right-0 h-32"
        style={{ background: 'linear-gradient(to bottom, rgba(0,0,0,0.4), transparent)' }}
      />

      ${scene.noiseGrain ? `{/* Film grain */}
      <div
        className="absolute inset-0 opacity-[0.025]"
        style={{
          backgroundImage: 'url("data:image/svg+xml,%3Csvg viewBox=\\'0 0 256 256\\' xmlns=\\'http://www.w3.org/2000/svg\\'%3E%3Cfilter id=\\'n\\'%3E%3CfeTurbulence baseFrequency=\\'0.85\\' numOctaves=\\'4\\' stitchTiles=\\'stitch\\'/%3E%3C/filter%3E%3Crect width=\\'100%25\\' height=\\'100%25\\' filter=\\'url(%23n)\\'/%3E%3C/svg%3E")',
        }}
      />` : ''}

      ${scene.scanlines ? `{/* Scanlines */}
      <div
        className="absolute inset-0 opacity-[0.03]"
        style={{
          backgroundImage: 'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0,0,0,0.3) 2px, rgba(0,0,0,0.3) 4px)',
        }}
      />` : ''}
    </div>
  )
}
`
}

function generateUseScrollProgress(): string {
  return `'use client'

import { useState, useEffect } from 'react'

export function useScrollProgress(): number {
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    let ticking = false
    const handleScroll = () => {
      if (ticking) return
      ticking = true
      requestAnimationFrame(() => {
        const scrollTop = window.scrollY
        const docHeight = document.documentElement.scrollHeight - window.innerHeight
        setProgress(docHeight > 0 ? Math.min(1, Math.max(0, scrollTop / docHeight)) : 0)
        ticking = false
      })
    }

    window.addEventListener('scroll', handleScroll, { passive: true })
    handleScroll()
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  return progress
}
`
}

/* ═══════════════════════════════════════════════════════
   3D Overlays
   ═══════════════════════════════════════════════════════ */

function generateGlowOrbs(preset: StylePreset): string {
  const accent = preset.palette.accent
  const secondary = preset.palette.secondary
  return `'use client'

import { useEffect, useRef } from 'react'
import { useScrollProgress } from '@/hooks/useScrollProgress'

const ORBS = [
  { x: 20, y: 30, size: 300, color: '${accent}', speed: 0.0003, phase: 0 },
  { x: 75, y: 60, size: 250, color: '${secondary}', speed: 0.0004, phase: 2 },
  { x: 50, y: 80, size: 200, color: '${accent}', speed: 0.00025, phase: 4 },
]

export function GlowOrbs() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const scrollProgress = useScrollProgress()

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let running = true
    let time = 0

    const draw = () => {
      if (!running) return
      time += 16

      canvas.width = window.innerWidth
      canvas.height = window.innerHeight
      ctx.clearRect(0, 0, canvas.width, canvas.height)

      for (const orb of ORBS) {
        const ox = orb.x / 100 * canvas.width + Math.sin(time * orb.speed + orb.phase) * 60
        const oy = orb.y / 100 * canvas.height + Math.cos(time * orb.speed * 0.7 + orb.phase) * 40
        const sz = orb.size * (1 + scrollProgress * 0.3)

        const grad = ctx.createRadialGradient(ox, oy, 0, ox, oy, sz)
        grad.addColorStop(0, orb.color + '12')
        grad.addColorStop(0.5, orb.color + '06')
        grad.addColorStop(1, 'transparent')

        ctx.fillStyle = grad
        ctx.fillRect(ox - sz, oy - sz, sz * 2, sz * 2)
      }

      requestAnimationFrame(draw)
    }

    requestAnimationFrame(draw)
    return () => { running = false }
  }, [scrollProgress])

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 w-full h-full"
      style={{ pointerEvents: 'none', mixBlendMode: 'screen' }}
    />
  )
}
`
}

function generateParticleField(preset: StylePreset): string {
  const count = preset.id === 'nebula' ? 120 : preset.id === 'forge' ? 40 : 60
  const color = preset.palette.accent
  return `'use client'

import { useEffect, useRef } from 'react'
import { useScrollProgress } from '@/hooks/useScrollProgress'

const PARTICLE_COUNT = ${count}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  alpha: number
  life: number
}

export function ParticleField() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const particlesRef = useRef<Particle[]>([])
  const scrollRef = useRef(0)
  const scrollProgress = useScrollProgress()

  useEffect(() => { scrollRef.current = scrollProgress }, [scrollProgress])

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    // Init particles
    const particles: Particle[] = []
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      particles.push({
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight,
        vx: (Math.random() - 0.5) * 0.3,
        vy: -Math.random() * 0.5 - 0.1,
        size: Math.random() * 2 + 0.5,
        alpha: Math.random() * 0.5 + 0.1,
        life: Math.random(),
      })
    }
    particlesRef.current = particles

    let running = true
    const draw = () => {
      if (!running) return

      canvas.width = window.innerWidth
      canvas.height = window.innerHeight
      ctx.clearRect(0, 0, canvas.width, canvas.height)

      const scroll = scrollRef.current

      for (const p of particles) {
        p.x += p.vx + scroll * 0.2
        p.y += p.vy - scroll * 0.5
        p.life += 0.002

        // Wrap around
        if (p.y < -10) { p.y = canvas.height + 10; p.x = Math.random() * canvas.width }
        if (p.x < -10) p.x = canvas.width + 10
        if (p.x > canvas.width + 10) p.x = -10

        const a = p.alpha * (0.5 + Math.sin(p.life * Math.PI * 2) * 0.5)
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2)
        ctx.fillStyle = '${color}' + Math.round(a * 255).toString(16).padStart(2, '0')
        ctx.fill()
      }

      requestAnimationFrame(draw)
    }

    requestAnimationFrame(draw)
    return () => { running = false }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 w-full h-full"
      style={{ pointerEvents: 'none' }}
    />
  )
}
`
}

function generateLightRays(preset: StylePreset): string {
  const color = preset.id === 'noir' ? 'rgba(212,168,83,' : 'rgba(255,255,255,'
  return `'use client'

import { useScrollProgress } from '@/hooks/useScrollProgress'

export function LightRays() {
  const scrollProgress = useScrollProgress()
  const rotation = -15 + scrollProgress * 30
  const opacity = 0.04 + scrollProgress * 0.02

  return (
    <div className="fixed inset-0" style={{ pointerEvents: 'none', overflow: 'hidden' }}>
      {/* Ray 1 — diagonal from top-left */}
      <div
        className="absolute"
        style={{
          top: '-20%',
          left: '10%',
          width: '2px',
          height: '140%',
          background: 'linear-gradient(to bottom, transparent, ${color}' + opacity + '), transparent)',
          transform: 'rotate(' + rotation + 'deg)',
          transformOrigin: 'top center',
          filter: 'blur(30px)',
        }}
      />
      {/* Ray 2 — from top-right, wider */}
      <div
        className="absolute"
        style={{
          top: '-10%',
          right: '20%',
          width: '3px',
          height: '120%',
          background: 'linear-gradient(to bottom, transparent, ${color}' + (opacity * 0.7) + '), transparent)',
          transform: 'rotate(' + (-rotation * 0.6) + 'deg)',
          transformOrigin: 'top center',
          filter: 'blur(40px)',
        }}
      />
      {/* Ray 3 — center, subtle */}
      <div
        className="absolute"
        style={{
          top: '-5%',
          left: '45%',
          width: '1px',
          height: '110%',
          background: 'linear-gradient(to bottom, transparent 20%, ${color}' + (opacity * 0.5) + '), transparent 80%)',
          transform: 'rotate(' + (rotation * 0.3) + 'deg)',
          transformOrigin: 'top center',
          filter: 'blur(25px)',
        }}
      />
    </div>
  )
}
`
}
