/**
 * Next.js project export (net-new — closes the "real code" gap vs Lovable).
 *
 * Given a finished project (spec + preset + scene config + assets +
 * already-generated scene component files), emit a complete Next.js 14
 * project that the user can `pnpm install && pnpm dev` and have running
 * locally inside a minute.
 *
 * Reuses the React-flavoured section templates in templates/sections/
 * (which had been scaffolded but never wired) so the visual output matches
 * the static HTML version section-for-section.
 *
 * Returns a list of GeneratedFile records (path + content) that the caller
 * writes to disk and zips. Binary assets — the video and the extracted
 * frames — aren't in the returned list; the caller copies them straight
 * from the project's working dir (or Storage) into public/.
 */

import type { ProjectSpec, StylePreset, GeneratedAssets, GeneratedFile } from '@zlevel/types'
import { generateAllSections } from '../templates/sections/index'
import { generatePackageJson } from './configs'
import { generateNextConfig, generateTsConfig, generateTailwindConfig, generatePostcssConfig, generateGitignore } from './configs'
import { generateLayout, generatePage, generateGlobalsCss } from './app'
import { generateNav, generateSectionWrapper, generateContent } from './components'
import { generateSubPageFiles } from './pages'
import { planPages } from '../static/shared'
import { generateReadme } from './readme'

/**
 * What we promise to write to disk. Binary assets (`public/video.mp4`,
 * `public/frames/*`) are NOT in this list — the caller copies them from the
 * working dir / Storage.
 */
export type NextjsExportPlan = {
  files: GeneratedFile[]
  /** Files the caller must copy from the project's working dir to `public/`. */
  copyToPublic: { from: string; to: string }[]
}

export function generateNextjsProject(
  spec: ProjectSpec,
  preset: StylePreset,
  assets: GeneratedAssets,
  sceneFiles: GeneratedFile[],
): NextjsExportPlan {
  const projectName = slugifyProjectName(spec.brandName || 'zlevel-site')
  const frameCount = Math.max(assets.frameCount || assets.frames?.length || 0, 1)

  // Section components and the composed page.tsx come from the existing
  // (previously unused) React template registry.
  const { sectionFiles, pageContent } = generateAllSections(spec, preset, frameCount)

  // Multi-page parity with the published static site: About/Menu/Pricing/
  // Gallery/Contact as real app-router routes.
  const pages = planPages(spec)
  const subPageFiles = generateSubPageFiles(spec, preset, pages, frameCount)

  const files: GeneratedFile[] = [
    // ─── Configs ───
    { path: 'package.json',       content: generatePackageJson(projectName),       type: 'tsx' },
    { path: 'next.config.mjs',    content: generateNextConfig(),                   type: 'ts'  },
    { path: 'tsconfig.json',      content: generateTsConfig(),                     type: 'tsx' },
    { path: 'tailwind.config.ts', content: generateTailwindConfig(preset),         type: 'ts'  },
    { path: 'postcss.config.js',  content: generatePostcssConfig(),                type: 'ts'  },
    { path: '.gitignore',         content: generateGitignore(),                    type: 'ts'  },
    { path: 'README.md',          content: generateReadme(projectName, spec),      type: 'ts'  },

    // ─── App router ───
    { path: 'app/layout.tsx',     content: generateLayout(spec, preset),           type: 'tsx' },
    { path: 'app/page.tsx',       content: pageContent,                            type: 'tsx' },
    { path: 'app/globals.css',    content: generateGlobalsCss(preset),             type: 'css' },

    // ─── Shared components used by the section templates ───
    { path: 'components/Nav.tsx',         content: generateNav(spec, pages),       type: 'tsx' },
    { path: 'components/ui/Section.tsx',  content: generateSectionWrapper(),       type: 'tsx' },

    // ─── Generated section components ───
    ...sectionFiles,

    // ─── Secondary pages (about / menu / pricing / gallery / contact) ───
    ...subPageFiles,

    // ─── Scene engine + overlays (already React/Canvas from scene-builder) ───
    // Paths are used AS-IS: scene-builder emits components/scene/*.tsx AND
    // hooks/useScrollProgress.ts. The old flatten-into-components/scene remap
    // moved the hook where '@/hooks/…' imports couldn't find it, so exported
    // projects never compiled.
    ...sceneFiles,

    // ─── Spec data exposed as `content` for the templates ───
    { path: 'config/content.ts', content: generateContent(spec), type: 'ts' },
  ]

  // Binary assets — copied verbatim from the working dir / Storage. `from`
  // paths are relative to the PROJECT ROOT (video/…, frames/…, site/…) —
  // bare basenames used to be passed here and matched nothing in either
  // scratch or Storage, so exports silently shipped without their binaries.
  const copyToPublic: { from: string; to: string }[] = []
  if (assets.video?.filename) {
    copyToPublic.push({ from: `video/${assets.video.filename.replace(/^.*\//, '')}`, to: 'public/video.mp4' })
  }
  for (const f of assets.frames ?? []) {
    const base = f.filename.replace(/^.*\//, '')
    copyToPublic.push({ from: `frames/${base}`, to: `public/frames/${base}` })
  }
  // Social card + depth maps (WebGL depth-parallax) — best-effort: the
  // driver skips anything missing (older projects predate these).
  copyToPublic.push({ from: 'site/og.jpg', to: 'public/og.jpg' })
  copyToPublic.push({ from: 'site/depth-start.webp', to: 'public/depth-start.webp' })
  copyToPublic.push({ from: 'site/depth-end.webp', to: 'public/depth-end.webp' })

  return { files, copyToPublic }
}

function slugifyProjectName(input: string): string {
  const slug = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  return slug || 'zlevel-site'
}
