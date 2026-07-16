import type {
  ProjectSpec, StylePreset, SceneConfig, GeneratedAssets,
  GeneratedWebsite, GeneratedFile,
} from '@zlevel/types'
import * as fs from 'fs/promises'
import * as path from 'path'

import { generateIndexHtml } from './static/generate-html'
import { generateStyleCss } from './static/generate-css'
import { generateMainJs } from './static/generate-js'
import { generateSubPages } from './static/generate-pages'
import { planPages } from './static/shared'
import { applyQualityGate } from './static/quality-gate'

export { generateNextjsProject, type NextjsExportPlan } from './nextjs/index'
export { generateStyleCss } from './static/generate-css'
export { generateMainJs } from './static/generate-js'
export { planPages, type PageLink } from './static/shared'

export async function generateSite(
  spec: ProjectSpec,
  preset: StylePreset,
  sceneConfig: SceneConfig,
  assets: GeneratedAssets,
  _sceneFiles: GeneratedFile[],
  outputDir: string
): Promise<GeneratedWebsite> {
  // Multi-page composition: the homepage is the cinematic showpiece; About /
  // Menu / Pricing / Gallery / Contact become calm secondary pages when the
  // spec earns them.
  const pages = planPages(spec)

  // Quality gate (6.3): inject reduced-motion + a noscript fallback and report
  // any a11y/SEO warnings before the site ships.
  const { html, css, warnings } = applyQualityGate(
    generateIndexHtml(spec, preset, sceneConfig, pages),
    generateStyleCss(preset, sceneConfig),
    spec,
  )
  if (warnings.length) console.warn(`[quality-gate] ${warnings.join('; ')}`)

  const files: GeneratedFile[] = [
    { path: 'index.html', content: html, type: 'tsx' },
    { path: 'style.css', content: css, type: 'css' },
    { path: 'main.js', content: generateMainJs(), type: 'ts' },
    ...generateSubPages(spec, preset, sceneConfig, pages),
  ]

  // Write files to disk
  const siteDir = path.join(outputDir, 'site')
  for (const file of files) {
    const filePath = path.join(siteDir, file.path)
    await fs.mkdir(path.dirname(filePath), { recursive: true })
    await fs.writeFile(filePath, file.content, 'utf-8')
  }

  // Copy frames to frames/
  const framesDir = path.join(siteDir, 'frames')
  await fs.mkdir(framesDir, { recursive: true })
  for (const frame of assets.frames) {
    const dest = path.join(framesDir, frame.filename)
    try {
      await fs.copyFile(frame.path, dest)
    } catch {
      // Frame might not exist
    }
  }

  return { files }
}
