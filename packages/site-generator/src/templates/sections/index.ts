import type { ProjectSpec, StylePreset, GeneratedFile } from '@zlevel/types'
import { generateHero, generateFeatures, generateShowcase, generateCTA, generateContact } from '../sections'
import { generateHeroSplit } from './hero-split'
import { generateHeroFullbleed } from './hero-fullbleed'
import { generateFeaturesAlternating } from './features-alternating'
import { generateStatsCounter } from './stats-counter'
import { generateLogosMarquee } from './logos-marquee'
import { generateTestimonialsSingle } from './testimonials-single'
import { generatePricing } from './pricing'
import { generateTimeline } from './timeline'
import { generateMenu, generateGallery, generateTeam, generateLocation } from './local'

// Maps section type → { generator function, component name, file path }
const SECTION_GENERATORS: Record<string, {
  generate: (spec: ProjectSpec, preset: StylePreset) => string
  componentName: string
  fileName: string
}> = {
  // Heroes
  'hero': { generate: generateHero, componentName: 'Hero', fileName: 'Hero' },
  'hero-split': { generate: generateHeroSplit, componentName: 'Hero', fileName: 'Hero' },
  'hero-fullbleed': { generate: generateHeroFullbleed, componentName: 'Hero', fileName: 'Hero' },

  // Features
  'features': { generate: generateFeatures, componentName: 'Features', fileName: 'Features' },
  'features-alternating': { generate: generateFeaturesAlternating, componentName: 'Features', fileName: 'Features' },
  'features-numbers': { generate: generateFeatures, componentName: 'Features', fileName: 'Features' }, // reuse bento for now

  // Showcase
  'showcase': { generate: generateShowcase, componentName: 'Showcase', fileName: 'Showcase' },
  'showcase-bento': { generate: generateShowcase, componentName: 'Showcase', fileName: 'Showcase' },

  // Social proof
  'stats': { generate: generateStatsCounter, componentName: 'Stats', fileName: 'Stats' },
  'stats-counter': { generate: generateStatsCounter, componentName: 'Stats', fileName: 'Stats' },
  'logos-marquee': { generate: generateLogosMarquee, componentName: 'LogosMarquee', fileName: 'LogosMarquee' },
  'testimonials': { generate: generateTestimonialsSingle, componentName: 'Testimonials', fileName: 'Testimonials' },
  'testimonials-single': { generate: generateTestimonialsSingle, componentName: 'Testimonials', fileName: 'Testimonials' },
  'testimonials-marquee': { generate: generateTestimonialsSingle, componentName: 'Testimonials', fileName: 'Testimonials' },

  // Pricing
  'pricing': { generate: generatePricing, componentName: 'Pricing', fileName: 'Pricing' },

  // Timeline
  'timeline': { generate: generateTimeline, componentName: 'Timeline', fileName: 'Timeline' },

  // CTA
  'cta': { generate: generateCTA, componentName: 'CTA', fileName: 'CTA' },
  'cta-split': { generate: generateCTA, componentName: 'CTA', fileName: 'CTA' },

  // Contact
  'contact': { generate: generateContact, componentName: 'Contact', fileName: 'Contact' },
  'contact-minimal': { generate: generateContact, componentName: 'Contact', fileName: 'Contact' },

  // Footer (handled by Contact's built-in footer for now)
  'footer': { generate: generateContact, componentName: 'Contact', fileName: 'Contact' },
  'footer-detailed': { generate: generateContact, componentName: 'Contact', fileName: 'Contact' },

  // FAQ — reuse CTA for now
  'faq': { generate: generateCTA, componentName: 'CTA', fileName: 'CTA' },

  // Demand-driven types (goal-aware composition — restaurants, local
  // businesses, portfolios). Gallery is special-cased in generateAllSections
  // because its generator also needs the frame count.
  'menu': { generate: generateMenu, componentName: 'Menu', fileName: 'Menu' },
  'team': { generate: generateTeam, componentName: 'Team', fileName: 'Team' },
  'location': { generate: generateLocation, componentName: 'Location', fileName: 'Location' },
}

/**
 * Given a spec with sections, resolve which hero variant to use based on the preset layout.
 * Then generate all section files + the dynamic page.tsx.
 */
export function generateAllSections(
  spec: ProjectSpec,
  preset: StylePreset,
  frameCount = 192,
): { sectionFiles: GeneratedFile[]; pageContent: string } {
  // Resolve hero type from preset layout
  const heroType = resolveHeroType(spec, preset)
  const sections = spec.sections.map(s => {
    if (s.type === 'hero' || s.type === 'hero-split' || s.type === 'hero-fullbleed') {
      return { ...s, type: heroType as typeof s.type }
    }
    // Resolve feature type from preset layout
    if (s.type === 'features' || s.type === 'features-alternating' || s.type === 'features-numbers') {
      return { ...s, type: resolveFeatureType(preset) as typeof s.type }
    }
    return s
  })

  // Deduplicate — only generate one file per component name
  const generated = new Map<string, GeneratedFile>()
  const imports: string[] = []
  const components: string[] = []

  for (const section of sections) {
    const gen = section.type === 'gallery'
      ? { generate: () => generateGallery(spec, preset, frameCount), componentName: 'Gallery', fileName: 'Gallery' }
      : SECTION_GENERATORS[section.type]
    if (!gen) continue

    // Generate the file if not already
    if (!generated.has(gen.fileName)) {
      generated.set(gen.fileName, {
        path: `components/sections/${gen.fileName}.tsx`,
        content: gen.generate(spec, preset),
        type: 'tsx',
      })
    }

    // Add import + component usage if not already added
    const importLine = `import { ${gen.componentName} } from '@/components/sections/${gen.fileName}'`
    if (!imports.includes(importLine)) {
      imports.push(importLine)
      components.push(`      <${gen.componentName} />`)
    }
  }

  // Build page.tsx
  const pageContent = `import { SceneEngine } from '@/components/scene/SceneEngine'
import { Nav } from '@/components/Nav'
${imports.join('\n')}

export default function Home() {
  return (
    <SceneEngine>
      <Nav />
${components.join('\n')}
    </SceneEngine>
  )
}
`

  return {
    sectionFiles: Array.from(generated.values()),
    pageContent,
  }
}

function resolveHeroType(spec: ProjectSpec, preset: StylePreset): string {
  const heroVariant = preset.layout.heroVariant
  switch (heroVariant) {
    case 'split-left':
    case 'split-right':
      return 'hero-split'
    case 'fullbleed':
      return 'hero-fullbleed'
    default:
      return 'hero' // centered or minimal
  }
}

function resolveFeatureType(preset: StylePreset): string {
  const featureVariant = preset.layout.featureVariant
  switch (featureVariant) {
    case 'alternating':
      return 'features-alternating'
    case 'numbered-list':
      return 'features-numbers'
    default:
      return 'features' // bento-grid or icon-grid
  }
}
