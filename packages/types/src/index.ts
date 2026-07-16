import { z } from 'zod'

// ─── AssetFile ───────────────────────────────────────────
export const AssetFileSchema = z.object({
  filename: z.string(),
  path: z.string(),
  url: z.string(),
  mimeType: z.string(),
  size: z.number(),
})
export type AssetFile = z.infer<typeof AssetFileSchema>

// ─── Typography ──────────────────────────────────────────
export const TypographySpecSchema = z.object({
  displayFont: z.string(),
  bodyFont: z.string(),
  monoFont: z.string(),
  displayWeight: z.number(),
  scale: z.enum(['compact', 'default', 'generous']),
})
export type TypographySpec = z.infer<typeof TypographySpecSchema>

// ─── SectionSpec ─────────────────────────────────────────
export const SectionSpecSchema = z.object({
  id: z.string(),
  type: z.enum([
    'hero', 'hero-split', 'hero-fullbleed',
    'features', 'features-alternating', 'features-numbers',
    'showcase', 'showcase-bento',
    'testimonials', 'testimonials-marquee', 'testimonials-single',
    'stats', 'stats-counter',
    'pricing',
    'logos-marquee',
    'timeline',
    'faq',
    'cta', 'cta-split',
    'contact', 'contact-minimal',
    'footer', 'footer-detailed',
    // Demand-driven types (goal-aware composition): restaurants/local
    // businesses/portfolios get sections that fit THEIR site, not a SaaS page.
    'menu',       // dishes/services with prices — items[{title, description, price}]
    'gallery',    // visual grid rendered from the cinematic frames (no items needed)
    'team',       // people — items[{title: name, description: role}]
    'location',   // address/hours/contact facts — items[{title: label, description: value}]
  ]),
  headline: z.string().default(''),
  subtext: z.string().default(''),
  items: z.array(z.object({
    title: z.string(),
    description: z.string(),
    icon: z.string().optional(),
    // Price string for menu/service items (e.g. "$14", "from $80").
    price: z.string().optional(),
  })).optional(),
  // Structured, brand-specific content for social-proof / commerce sections.
  // Populated by the LLM (or fallback) per section type; renderers use these
  // when present and fall back to neutral defaults only when absent.
  stats: z.array(z.object({
    value: z.string(),              // leading number, e.g. "100", "12", "4.9"
    suffix: z.string().default(''), // e.g. "%", "+", "ml", "/5"
    label: z.string(),
  })).optional(),
  testimonials: z.array(z.object({
    quote: z.string(),
    name: z.string(),
    title: z.string(),
  })).optional(),
  pricing: z.array(z.object({
    name: z.string(),
    price: z.string(),
    period: z.string().default(''),
    features: z.array(z.string()),
    cta: z.string(),
    popular: z.boolean().default(false),
  })).optional(),
  scrollStart: z.number().min(0).max(1),
  scrollEnd: z.number().min(0).max(1),
  frameIndex: z.number(),
})
export type SectionSpec = z.infer<typeof SectionSpecSchema>

// ─── ProjectSpec ─────────────────────────────────────────
export const ProjectSpecSchema = z.object({
  enhancedImagePrompt: z.string(),
  enhancedImagePromptEnd: z.string(),
  enhancedVideoPrompt: z.string(),
  brandName: z.string(),
  tagline: z.string(),
  headline: z.string(),
  subheadline: z.string(),
  sections: z.array(SectionSpecSchema),
  colorPalette: z.array(z.string()),
  typography: TypographySpecSchema,
  websiteGoal: z.string(),
  ctaText: z.string(),
  ctaSubtext: z.string(),
  // Set when an inspiration screenshot was analyzed: the preset whose layout/
  // motion DNA best matches it. Beats the homepage's default-selected style
  // chip (attaching a screenshot is the stronger signal).
  suggestedPresetId: z.string().optional(),
})
export type ProjectSpec = z.infer<typeof ProjectSpecSchema>

// ─── Model Options ───────────────────────────────────────
// Server-internal model identifiers chosen by the model router
// (packages/pipeline/src/model-router.ts) per plan tier — NOT user-selectable.
// Only the Google models we can actually call today are listed. Site-authoring
// uses the generated template system rather than selecting a chat model.
export const SiteAIModelSchema = z.enum([
  'gemini-flash', 'gemini-pro',
])
export type SiteAIModel = z.infer<typeof SiteAIModelSchema>

export const ImageModelSchema = z.enum([
  'imagen-4',      // Vertex Imagen 4 — the validated default
  'nano-banana',   // Gemini 2.5 Flash Image — cheaper tier
])
export type ImageModel = z.infer<typeof ImageModelSchema>

export const VideoModelSchema = z.enum([
  'veo-3.0-fast',  // legacy validated path (start-frame only, 720p default)
  'veo-3.1-fast',  // current default — validated 2026-07: 1080p + lastFrame interpolation
  'veo-3.1',
])
export type VideoModel = z.infer<typeof VideoModelSchema>

// ─── ProjectInput ────────────────────────────────────────
export const ProjectInputSchema = z.object({
  prompt: z.string().min(1),
  brandName: z.string().optional(),
  industry: z.string().optional(),
  websiteGoal: z.enum(['launch', 'portfolio', 'ecommerce', 'saas', 'agency', 'product-reveal', 'restaurant', 'local-business']).optional(),
  stylePresetId: z.string().optional(),
  tone: z.enum(['minimal', 'bold', 'luxury', 'technical', 'editorial']).optional(),
  siteModel: SiteAIModelSchema.optional(),
  imageModel: ImageModelSchema.optional(),
  videoModel: VideoModelSchema.optional(),
  // Router-chosen quality knobs, persisted with the models so regenerate paths
  // reproduce the same output quality. imageSize: Imagen sampleImageSize;
  // videoResolution: Veo output resolution (3.1 models only — 3.0 ignores it).
  imageSize: z.enum(['1K', '2K']).optional(),
  videoResolution: z.enum(['720p', '1080p']).optional(),
  productImageBase64: z.string().optional(),
  productImageMimeType: z.string().optional(),
  inspirationImageBase64: z.string().optional(),
  inspirationImageMimeType: z.string().optional(),
})
export type ProjectInput = z.infer<typeof ProjectInputSchema>

// ─── StylePreset ─────────────────────────────────────────
export const StylePresetSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  palette: z.object({
    background: z.string(),
    surface: z.string(),
    primary: z.string(),
    secondary: z.string(),
    accent: z.string(),
    text: z.string(),
    muted: z.string(),
  }),
  typography: z.object({
    displayFont: z.string(),
    bodyFont: z.string(),
    monoFont: z.string(),
    displayWeight: z.number(),
    scale: z.enum(['compact', 'default', 'generous']),
  }),
  motion: z.object({
    intensity: z.enum(['subtle', 'moderate', 'cinematic']),
    scrollSpeed: z.number(),
    parallaxDepth: z.number().min(0).max(1),
    transitionDuration: z.number(),
  }),
  scene: z.object({
    frameBlendMode: z.enum(['normal', 'multiply', 'screen', 'overlay']),
    overlayColor: z.string(),
    overlayOpacity: z.number(),
    depthLayers: z.number(),
    vignetteStrength: z.number(),
    noiseGrain: z.boolean(),
    scanlines: z.boolean(),
  }),
  layout: z.object({
    heroVariant: z.enum(['centered', 'split-left', 'split-right', 'fullbleed', 'minimal']),
    featureVariant: z.enum(['bento-grid', 'alternating', 'numbered-list', 'icon-grid']),
    sectionSpacing: z.enum(['tight', 'default', 'expansive']),
    contentWidth: z.enum(['narrow', 'default', 'wide', 'full']),
    borderRadius: z.enum(['none', 'subtle', 'rounded', 'pill']),
    glassIntensity: z.enum(['none', 'subtle', 'moderate', 'heavy']),
  }),
  animationProfile: z.enum(['minimal', 'editorial', 'dramatic', 'floaty', 'glitch', 'organic']),
  imagePromptStyle: z.string(),
  videoPromptStyle: z.string(),
})
export type StylePreset = z.infer<typeof StylePresetSchema>

// ─── GeneratedAssets ─────────────────────────────────────
export const KeyframePairSchema = z.object({
  start: AssetFileSchema,
  end:   AssetFileSchema,
})
export type KeyframePair = z.infer<typeof KeyframePairSchema>

export const GeneratedAssetsSchema = z.object({
  keyframeStart: AssetFileSchema,
  keyframeEnd: AssetFileSchema,
  /**
   * Phase 5.1: all candidate (start, end) pairs generated when count > 1, so
   * the user can pick one in the editor without paying for another regenerate.
   * `keyframeStart` / `keyframeEnd` always mirror the currently-selected pair.
   */
  keyframeCandidates: z.array(KeyframePairSchema).optional(),
  selectedCandidateIndex: z.number().int().nonnegative().optional(),
  video: AssetFileSchema,
  frames: z.array(AssetFileSchema),
  frameCount: z.number(),
  fps: z.number(),
  duration: z.number(),
})
export type GeneratedAssets = z.infer<typeof GeneratedAssetsSchema>

// ─── SceneConfig ─────────────────────────────────────────
export const FrameConfigSchema = z.object({
  index: z.number(),
  filename: z.string(),
  scrollProgress: z.number(),
  timestamp: z.number(),
})
export type FrameConfig = z.infer<typeof FrameConfigSchema>

export const DepthLayerSchema = z.object({
  id: z.string(),
  frameIndices: z.array(z.number()),
  zDepth: z.number(),
  parallaxFactor: z.number(),
  opacity: z.number(),
  blendMode: z.string(),
})
export type DepthLayer = z.infer<typeof DepthLayerSchema>

export const AmbientConfigSchema = z.object({
  vignetteStrength: z.number(),
  noiseGrain: z.boolean(),
  scanlines: z.boolean(),
  overlayColor: z.string(),
  overlayOpacity: z.number(),
})
export type AmbientConfig = z.infer<typeof AmbientConfigSchema>

export const SceneConfigSchema = z.object({
  totalFrames: z.number(),
  frameRate: z.number(),
  scrollMultiplier: z.number(),
  frames: z.array(FrameConfigSchema),
  depthLayers: z.array(DepthLayerSchema),
  ambientConfig: AmbientConfigSchema,
})
export type SceneConfig = z.infer<typeof SceneConfigSchema>

// ─── ScrollKeypoint ──────────────────────────────────────
export const ScrollKeypointSchema = z.object({
  frameIndex: z.number(),
  scrollProgress: z.number(),
  timestamp: z.number(),
})
export type ScrollKeypoint = z.infer<typeof ScrollKeypointSchema>

// ─── GeneratedWebsite ────────────────────────────────────
export const GeneratedFileSchema = z.object({
  path: z.string(),
  content: z.string(),
  type: z.enum(['tsx', 'ts', 'css', 'json', 'md', 'config']),
})
export type GeneratedFile = z.infer<typeof GeneratedFileSchema>

export const GeneratedWebsiteSchema = z.object({
  files: z.array(GeneratedFileSchema),
})
export type GeneratedWebsite = z.infer<typeof GeneratedWebsiteSchema>

// ─── Chat ────────────────────────────────────────────────
export const ChatMessageSchema = z.object({
  id: z.string(),
  role: z.enum(['user', 'assistant']),
  content: z.string(),
  timestamp: z.coerce.date(),
  filesChanged: z.array(z.string()).optional(),
})
export type ChatMessage = z.infer<typeof ChatMessageSchema>

// ─── Project ─────────────────────────────────────────────
export const ProjectStatusSchema = z.enum([
  'idle', 'parsing', 'spec-ready', 'generating-images', 'images-ready',
  'generating-video', 'video-ready',
  'extracting-frames', 'building-scene', 'generating-site',
  'exporting', 'complete', 'editing', 'failed',
])
export type ProjectStatus = z.infer<typeof ProjectStatusSchema>

export const ProjectSchema = z.object({
  id: z.string(),
  createdAt: z.coerce.date(),
  status: ProjectStatusSchema,
  progress: z.number().min(0).max(100),
  currentPhase: z.string(),
  input: ProjectInputSchema,
  spec: ProjectSpecSchema.nullable(),
  stylePreset: StylePresetSchema.nullable(),
  assets: GeneratedAssetsSchema.nullable(),
  sceneConfig: SceneConfigSchema.nullable(),
  websiteCode: GeneratedWebsiteSchema.nullable(),
  exportPath: z.string().nullable(),
  error: z.string().nullable(),
  chatHistory: z.array(ChatMessageSchema).default([]),
})
export type Project = z.infer<typeof ProjectSchema>

// ─── ProgressUpdate ──────────────────────────────────────
export const ProgressUpdateSchema = z.object({
  status: ProjectStatusSchema,
  progress: z.number(),
  currentPhase: z.string(),
  detail: z.string(),
})
export type ProgressUpdate = z.infer<typeof ProgressUpdateSchema>
