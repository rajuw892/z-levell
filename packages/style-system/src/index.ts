import type { StylePreset, ProjectSpec } from '@zlevel/types'
import { ALL_PRESETS, apex, noir, nebula, forge, chrome, garden } from './presets'

export { apex, forge, noir, nebula, chrome, garden, ALL_PRESETS }

export function getPreset(id: string): StylePreset {
  const preset = ALL_PRESETS.find(p => p.id === id)
  if (!preset) throw new Error(`Unknown style preset: ${id}`)
  return preset
}

export function getAllPresets(): StylePreset[] {
  return ALL_PRESETS
}

const KEYWORD_MAP: Record<string, string> = {
  // Apex — clean, minimal, Apple-like
  apple: 'apex', minimal: 'apex', clean: 'apex', studio: 'apex', product: 'apex', simple: 'apex',
  // Forge — industrial, power, automotive
  tesla: 'forge', industrial: 'forge', automotive: 'forge', car: 'forge', vehicle: 'forge',
  power: 'forge', factory: 'forge', metal: 'forge', steel: 'forge', electric: 'forge',
  // Noir — luxury, fashion, editorial
  luxury: 'noir', fashion: 'noir', editorial: 'noir', jewelry: 'noir', watch: 'noir',
  gold: 'noir', premium: 'noir', haute: 'noir', couture: 'noir', elegant: 'noir',
  // Nebula — AI, tech, cosmic, startup
  ai: 'nebula', space: 'nebula', cosmic: 'nebula', startup: 'nebula', saas: 'nebula',
  machine: 'nebula', neural: 'nebula', quantum: 'nebula', data: 'nebula',
  // Chrome — futuristic, gaming, hardware
  futuristic: 'chrome', gaming: 'chrome', hardware: 'chrome', neon: 'chrome', cyber: 'chrome',
  robot: 'chrome', holographic: 'chrome', sci: 'chrome',
  // Garden — organic, nature, wellness
  nature: 'garden', organic: 'garden', wellness: 'garden', eco: 'garden', green: 'garden',
  botanical: 'garden', sustainable: 'garden', health: 'garden', natural: 'garden',
}

export function inferPreset(spec: ProjectSpec): StylePreset {
  const text = `${spec.brandName} ${spec.tagline} ${spec.headline} ${spec.websiteGoal}`.toLowerCase()
  const scores: Record<string, number> = {}

  for (const [keyword, presetId] of Object.entries(KEYWORD_MAP)) {
    if (text.includes(keyword)) {
      scores[presetId] = (scores[presetId] || 0) + 1
    }
  }

  const topId = Object.entries(scores).sort((a, b) => b[1] - a[1])[0]?.[0]
  if (topId) return getPreset(topId)

  return apex
}

/**
 * Overlay the spec's brand identity (colors + fonts from the LLM spec or an
 * inspiration-screenshot analysis) onto a base preset, so the generated SITE
 * actually looks like what was asked for — not just the keyframes.
 *
 * Safety gates keep the cinematic dark-theme design intact: the accent only
 * changes to a clearly saturated, readable color; the background only changes
 * to something as dark as the presets assume (text/surface/muted stay preset-
 * derived for contrast). Invalid or absent values fall through silently.
 * The preset id is preserved — the WebGL grade table and overlay selection
 * key off it.
 */
export function applySpecBranding(preset: StylePreset, spec: ProjectSpec): StylePreset {
  const hexes = (spec.colorPalette ?? [])
    .map(c => (typeof c === 'string' ? c.trim() : ''))
    .filter(c => /^#[0-9a-fA-F]{6}$/.test(c))

  const palette = { ...preset.palette }
  if (hexes.length >= 2) {
    const parsed = hexes.map(h => ({ h, ...hexToHsl(h) }))
    const accent = parsed
      .filter(c => c.s > 0.35 && c.l > 0.25 && c.l < 0.85)
      .sort((a, b) => b.s - a.s)[0]
    if (accent) palette.accent = accent.h
    const darkest = parsed.slice().sort((a, b) => a.l - b.l)[0]
    if (darkest && darkest.l < 0.16) palette.background = darkest.h
  }

  const typography = { ...preset.typography }
  const display = spec.typography?.displayFont?.trim()
  const body = spec.typography?.bodyFont?.trim()
  if (display) typography.displayFont = display
  if (body) typography.bodyFont = body

  return { ...preset, palette, typography }
}

function hexToHsl(hex: string): { s: number; l: number } {
  const r = parseInt(hex.slice(1, 3), 16) / 255
  const g = parseInt(hex.slice(3, 5), 16) / 255
  const b = parseInt(hex.slice(5, 7), 16) / 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
  return { s, l }
}
