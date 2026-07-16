import type { StylePreset, SceneConfig, ProjectSpec } from '@zlevel/types'

export function generateTsconfig(): string {
  return JSON.stringify({
    compilerOptions: {
      target: 'ES2017',
      lib: ['dom', 'dom.iterable', 'esnext'],
      allowJs: true,
      skipLibCheck: true,
      strict: true,
      noEmit: true,
      esModuleInterop: true,
      module: 'esnext',
      moduleResolution: 'bundler',
      resolveJsonModule: true,
      isolatedModules: true,
      jsx: 'preserve',
      incremental: true,
      plugins: [{ name: 'next' }],
      paths: { '@/*': ['./*'] },
    },
    include: ['next-env.d.ts', '**/*.ts', '**/*.tsx', '.next/types/**/*.ts'],
    exclude: ['node_modules'],
  }, null, 2)
}

export function generateNextConfig(): string {
  return `/** @type {import('next').NextConfig} */
const nextConfig = {}
module.exports = nextConfig
`
}

export function generateTailwindConfig(preset: StylePreset): string {
  return `/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        background: '${preset.palette.background}',
        surface: '${preset.palette.surface}',
        primary: '${preset.palette.primary}',
        secondary: '${preset.palette.secondary}',
        accent: '${preset.palette.accent}',
        foreground: '${preset.palette.text}',
        muted: '${preset.palette.muted}',
      },
      fontFamily: {
        display: ['var(--font-display)', 'serif'],
        body: ['var(--font-body)', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
`
}

export function generatePostcssConfig(): string {
  return `module.exports = {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},
  },
}
`
}

export function generateSceneConfigFile(config: SceneConfig): string {
  return `export const sceneConfig = ${JSON.stringify(config, null, 2)} as const
`
}

export function generateContentConfig(spec: ProjectSpec): string {
  return `export const content = {
  brandName: ${JSON.stringify(spec.brandName)},
  tagline: ${JSON.stringify(spec.tagline)},
  headline: ${JSON.stringify(spec.headline)},
  subheadline: ${JSON.stringify(spec.subheadline)},
  ctaText: ${JSON.stringify(spec.ctaText)},
  ctaSubtext: ${JSON.stringify(spec.ctaSubtext)},
  sections: ${JSON.stringify(spec.sections, null, 2)},
} as const
`
}

export function generateThemeConfig(preset: StylePreset): string {
  return `export const theme = ${JSON.stringify({
    palette: preset.palette,
    typography: preset.typography,
    motion: preset.motion,
  }, null, 2)} as const
`
}
