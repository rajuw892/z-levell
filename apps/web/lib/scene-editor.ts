import type { SceneConfig } from '@zlevel/types'

export const SCENE_BLEND_MODES = ['normal', 'multiply', 'screen', 'overlay'] as const
export type SceneBlendMode = (typeof SCENE_BLEND_MODES)[number]

export type SceneEditorValues = {
  scrollMultiplier: number
  parallaxDepth: number
  overlayColor: string
  overlayOpacity: number
  vignetteStrength: number
  blendMode: SceneBlendMode
  noiseGrain: boolean
  scanlines: boolean
}

/**
 * Director-grade starting points for the artist-facing scene controls. These
 * are deliberately just values, not a second persistence model: a creator can
 * start with a recognizable look, then keep art-directing every control.
 */
export const SCENE_LOOKS = [
  {
    id: 'natural',
    name: 'Natural',
    description: 'Clean depth with a barely-there grade',
    swatch: 'linear-gradient(135deg, #335c81, #9ec5d9)',
    values: { scrollMultiplier: 1, parallaxDepth: 0.45, overlayColor: '#0c1824', overlayOpacity: 0.12, vignetteStrength: 0.3, blendMode: 'normal', noiseGrain: false, scanlines: false },
  },
  {
    id: 'nocturne',
    name: 'Nocturne',
    description: 'Slow, rich, and cinematic',
    swatch: 'linear-gradient(135deg, #070a18, #40305e)',
    values: { scrollMultiplier: 0.78, parallaxDepth: 0.72, overlayColor: '#111027', overlayOpacity: 0.34, vignetteStrength: 0.65, blendMode: 'multiply', noiseGrain: true, scanlines: false },
  },
  {
    id: 'chrome',
    name: 'Chrome',
    description: 'Cool highlights and precise motion',
    swatch: 'linear-gradient(135deg, #69b6ff, #e7f5ff)',
    values: { scrollMultiplier: 1.18, parallaxDepth: 0.6, overlayColor: '#3a8dff', overlayOpacity: 0.18, vignetteStrength: 0.24, blendMode: 'screen', noiseGrain: false, scanlines: false },
  },
  {
    id: 'analog',
    name: 'Analog',
    description: 'Textured and art-film warm',
    swatch: 'linear-gradient(135deg, #53271e, #d49a58)',
    values: { scrollMultiplier: 0.88, parallaxDepth: 0.55, overlayColor: '#7a351e', overlayOpacity: 0.26, vignetteStrength: 0.58, blendMode: 'overlay', noiseGrain: true, scanlines: true },
  },
] as const satisfies ReadonlyArray<{
  id: string
  name: string
  description: string
  swatch: string
  values: SceneEditorValues
}>

export function applySceneLook(values: SceneEditorValues, lookId: string): SceneEditorValues {
  const look = SCENE_LOOKS.find(candidate => candidate.id === lookId)
  return look ? { ...values, ...look.values } : values
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

function inferredParallaxDepth(config: SceneConfig): number {
  if (config.depthLayers.length < 2) return 0
  const furthestLayer = config.depthLayers[config.depthLayers.length - 1]
  return clamp(1 - furthestLayer.parallaxFactor, 0, 1)
}

export function sceneEditorValues(config: SceneConfig): SceneEditorValues {
  return {
    scrollMultiplier: clamp(config.scrollMultiplier, 0.35, 2.5),
    parallaxDepth: inferredParallaxDepth(config),
    overlayColor: config.ambientConfig.overlayColor,
    overlayOpacity: clamp(config.ambientConfig.overlayOpacity, 0, 1),
    vignetteStrength: clamp(config.ambientConfig.vignetteStrength, 0, 1),
    blendMode: SCENE_BLEND_MODES.includes(config.depthLayers[0]?.blendMode as SceneBlendMode)
      ? config.depthLayers[0].blendMode as SceneBlendMode
      : 'normal',
    noiseGrain: config.ambientConfig.noiseGrain,
    scanlines: config.ambientConfig.scanlines,
  }
}

export function validateSceneEditorValues(value: unknown): SceneEditorValues | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const raw = value as Record<string, unknown>
  const numeric = (key: string, min: number, max: number) => {
    const candidate = raw[key]
    return typeof candidate === 'number' && Number.isFinite(candidate) && candidate >= min && candidate <= max
      ? candidate
      : null
  }

  const scrollMultiplier = numeric('scrollMultiplier', 0.35, 2.5)
  const parallaxDepth = numeric('parallaxDepth', 0, 1)
  const overlayOpacity = numeric('overlayOpacity', 0, 1)
  const vignetteStrength = numeric('vignetteStrength', 0, 1)
  const overlayColor = raw.overlayColor
  const blendMode = raw.blendMode

  if (
    scrollMultiplier === null || parallaxDepth === null || overlayOpacity === null || vignetteStrength === null ||
    typeof overlayColor !== 'string' || !/^#[0-9a-f]{6}$/i.test(overlayColor) ||
    typeof blendMode !== 'string' || !SCENE_BLEND_MODES.includes(blendMode as SceneBlendMode) ||
    typeof raw.noiseGrain !== 'boolean' || typeof raw.scanlines !== 'boolean'
  ) return null

  return {
    scrollMultiplier,
    parallaxDepth,
    overlayColor,
    overlayOpacity,
    vignetteStrength,
    blendMode: blendMode as SceneBlendMode,
    noiseGrain: raw.noiseGrain,
    scanlines: raw.scanlines,
  }
}

/** Apply the artist-facing controls without changing the extracted frame timing. */
export function applySceneEditorValues(config: SceneConfig, values: SceneEditorValues): SceneConfig {
  const lastIndex = Math.max(config.depthLayers.length - 1, 1)
  return {
    ...config,
    scrollMultiplier: values.scrollMultiplier,
    depthLayers: config.depthLayers.map((layer, index) => ({
      ...layer,
      // The near layer stays locked while progressively farther layers move
      // against the camera. This keeps depth editing stable for every preset.
      parallaxFactor: 1 - (index / lastIndex) * values.parallaxDepth,
      blendMode: values.blendMode,
    })),
    ambientConfig: {
      ...config.ambientConfig,
      overlayColor: values.overlayColor,
      overlayOpacity: values.overlayOpacity,
      vignetteStrength: values.vignetteStrength,
      noiseGrain: values.noiseGrain,
      scanlines: values.scanlines,
    },
  }
}
