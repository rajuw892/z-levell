import type { GeneratedWebsite, GeneratedAssets } from '@zlevel/types'
import * as fs from 'fs/promises'
import * as path from 'path'
import archiver from 'archiver'
import { createWriteStream } from 'fs'

export async function createExportBundle(
  projectId: string,
  outputDir: string,
  website: GeneratedWebsite,
  assets: GeneratedAssets
): Promise<{ zipPath: string; sizeBytes: number }> {
  const exportDir = path.join(outputDir, 'export')
  await fs.mkdir(exportDir, { recursive: true })

  const timestamp = Date.now()
  const zipName = `zlevel-${projectId}-${timestamp}.zip`
  const zipPath = path.join(exportDir, zipName)

  return new Promise((resolve, reject) => {
    const output = createWriteStream(zipPath)
    const archive = archiver('zip', { zlib: { level: 6 } })

    output.on('close', () => {
      resolve({ zipPath, sizeBytes: archive.pointer() })
    })

    archive.on('error', reject)
    archive.pipe(output)

    // Add all generated website files
    for (const file of website.files) {
      archive.append(file.content, { name: file.path })
    }

    // Add frame assets to frames/ — the generated main.js loads them with a
    // root-relative path (`frames/frame-0001.jpg`, see site-generator
    // generate-js.ts), so they must live at frames/, NOT public/frames/, or the
    // downloaded site's scroll background 404s.
    for (const frame of assets.frames) {
      archive.file(frame.path, { name: `frames/${frame.filename}` })
    }

    // Add keyframes alongside the frames
    if (assets.keyframeStart?.path) {
      archive.file(assets.keyframeStart.path, { name: `frames/${assets.keyframeStart.filename}` })
    }
    if (assets.keyframeEnd?.path) {
      archive.file(assets.keyframeEnd.path, { name: `frames/${assets.keyframeEnd.filename}` })
    }

    archive.finalize()
  })
}
