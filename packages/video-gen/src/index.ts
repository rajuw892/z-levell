import type { AssetFile } from '@zlevel/types'
import * as fs from 'fs/promises'
import * as path from 'path'
import { execFile } from 'child_process'
import { promisify } from 'util'

const execFileAsync = promisify(execFile)

/**
 * Map the router's VideoModel enum → the Vertex/Gemini publisher model id.
 * Defaults to veo-3.0-fast (validated working) for unknown/legacy values, so
 * old persisted projects and the cheap tier keep generating.
 */
function resolveVeoModelId(modelId?: string): string {
  switch (modelId) {
    case 'veo-3.1-fast': return 'veo-3.1-fast-generate-001'
    case 'veo-3.1':      return 'veo-3.1-generate-001'
    case 'veo-3.0-fast':
    default:             return 'veo-3.0-fast-generate-001'
  }
}

export async function generateVideo(
  prompt: string,
  startFramePath: string,
  endFramePath: string,
  outputDir: string,
  durationSeconds: number = 8,
  modelId?: string,
  resolution: '720p' | '1080p' = '1080p'
): Promise<AssetFile> {
  const videoDir = path.join(outputDir, 'video')
  await fs.mkdir(videoDir, { recursive: true })
  const outputPath = path.join(videoDir, 'cinematic.mp4')

  const project = process.env.GOOGLE_CLOUD_PROJECT
  const creds = process.env.GOOGLE_APPLICATION_CREDENTIALS

  const veoModel = resolveVeoModelId(modelId)

  if (project && creds) {
    try {
      return await generateWithVertex(prompt, startFramePath, endFramePath, outputPath, durationSeconds, veoModel, resolution)
    } catch (err) {
      console.warn('[video-gen] Vertex Veo failed, using ffmpeg fallback:', (err as Error).message)
    }
  }

  const apiKey = process.env.GOOGLE_API_KEY
  if (apiKey) {
    try {
      return await generateWithGeminiKey(prompt, startFramePath, outputPath, apiKey, durationSeconds, veoModel)
    } catch (err) {
      console.warn('[video-gen] Gemini Veo failed, using ffmpeg fallback:', (err as Error).message)
    }
  }

  console.log('[video-gen] Using ffmpeg fallback')
  return generateFfmpegFallback(startFramePath, endFramePath, outputPath, durationSeconds)
}

async function generateWithVertex(
  prompt: string, startFramePath: string, endFramePath: string, outputPath: string,
  durationSeconds: number, model: string, resolution: '720p' | '1080p'
): Promise<AssetFile> {
  console.log(`[video-gen] Using Vertex AI Veo (${model}, ${resolution}) via Python bridge`)

  // Resolve script path relative to the package root (not __dirname which is in .next build)
  const scriptPath = path.resolve(process.cwd(), '../../packages/video-gen/veo-generate.py')

  return new Promise((resolve, reject) => {
    // The bridge gates resolution + lastFrame on veo-3.1 models itself, so
    // passing them for the 3.0 path is harmless (ignored there).
    const proc = execFile('python3', [scriptPath, prompt, startFramePath, outputPath, String(durationSeconds), model, resolution, endFramePath], {
      // Must exceed veo-generate.py's own poll budget (78 polls × 10s ≈ 13 min),
      // otherwise Node SIGKILLs a Veo job that is still generating and we fall
      // back to ffmpeg even when Veo would have succeeded. 14 min > 13 min.
      timeout: 14 * 60 * 1000,
      env: { ...process.env },
    }, async (error) => {
      if (error && !require('fs').existsSync(outputPath)) {
        reject(new Error(`Veo Python script failed: ${error.message}`))
      }
    })

    let done = false
    proc.stdout?.on('data', async (data: string) => {
      const lines = data.toString().trim().split('\n')
      for (const line of lines) {
        if (line.startsWith('OPERATION:')) {
          console.log(`[video-gen] Operation: ${line.split(':').slice(1).join(':').substring(0, 60)}...`)
        } else if (line.startsWith('DONE:')) {
          done = true
          const size = parseInt(line.split(':')[1])
          console.log(`[video-gen] Vertex Veo video: ${(size / 1024 / 1024).toFixed(1)}MB`)
          resolve({
            filename: 'cinematic.mp4',
            path: outputPath,
            url: `file://${outputPath}`,
            mimeType: 'video/mp4',
            size,
          })
        } else if (line.startsWith('ERROR:')) {
          if (!done) reject(new Error(`Veo: ${line.substring(6)}`))
        } else if (line.startsWith('POLL:')) {
          // Just progress logging
        }
      }
    })

    proc.stderr?.on('data', (data: string) => {
      const msg = data.toString().trim()
      if (msg && !msg.includes('UserWarning')) console.warn('[video-gen] Python:', msg)
    })
  })
}

async function generateWithGeminiKey(
  prompt: string, startFramePath: string, outputPath: string, apiKey: string, durationSeconds: number, model: string
): Promise<AssetFile> {
  console.log(`[video-gen] Using Gemini API ${model}`)

  const startImageData = await fs.readFile(startFramePath)

  const startRes = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:predictLongRunning?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        instances: [{ prompt, image: { bytesBase64Encoded: startImageData.toString('base64'), mimeType: 'image/png' } }],
        parameters: { aspectRatio: '16:9', sampleCount: 1, durationSeconds },
      }),
    }
  )

  const startData = await startRes.json() as any
  if (startData.error) throw new Error(`Veo: ${startData.error.message}`)
  if (!startData.name) throw new Error('No operation name')

  const timeout = Date.now() + 5 * 60 * 1000
  while (Date.now() < timeout) {
    await new Promise(r => setTimeout(r, 5000))
    const pollRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/${startData.name}?key=${apiKey}`)
    const pollData = await pollRes.json() as any
    if (pollData.error) throw new Error(`Veo poll: ${pollData.error.message}`)
    if (pollData.done) {
      const videoUri = pollData.response?.generateVideoResponse?.generatedSamples?.[0]?.video?.uri
      if (!videoUri) throw new Error('No video URI')
      const vidRes = await fetch(videoUri + (videoUri.includes('?') ? '&' : '?') + `key=${apiKey}`)
      if (!vidRes.ok) throw new Error(`Download failed: ${vidRes.status}`)
      const vidBuffer = Buffer.from(await vidRes.arrayBuffer())
      await fs.writeFile(outputPath, vidBuffer)
      console.log(`[video-gen] Gemini video: ${(vidBuffer.length / 1024 / 1024).toFixed(1)}MB`)
      return { filename: 'cinematic.mp4', path: outputPath, url: `file://${outputPath}`, mimeType: 'video/mp4', size: vidBuffer.length }
    }
  }
  throw new Error('Veo timed out')
}

async function generateFfmpegFallback(
  startFramePath: string, endFramePath: string, outputPath: string, durationSeconds: number
): Promise<AssetFile> {
  let ffmpegPath = 'ffmpeg'
  try { await execFileAsync('which', ['ffmpeg']) } catch {
    try { const s = await import('ffmpeg-static'); ffmpegPath = (s.default || s) as string } catch { ffmpegPath = 'ffmpeg' }
  }
  const half = durationSeconds / 2
  const fc = [
    `[0:v]loop=loop=${half * 30}:size=1:start=0,setpts=N/30/TB,scale=1920:1080,zoompan=z='min(zoom+0.001,1.2)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${half * 30}:s=1920x1080:fps=30[v0];`,
    `[1:v]loop=loop=${half * 30}:size=1:start=0,setpts=N/30/TB,scale=1920:1080,zoompan=z='min(zoom+0.0015,1.3)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${half * 30}:s=1920x1080:fps=30[v1];`,
    `[v0][v1]xfade=transition=fade:duration=2:offset=${half - 1}[out]`,
  ].join('')
  await execFileAsync(ffmpegPath, ['-y', '-i', startFramePath, '-i', endFramePath, '-filter_complex', fc, '-map', '[out]', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-t', String(durationSeconds), outputPath])
  const stat = await fs.stat(outputPath)
  return { filename: 'cinematic.mp4', path: outputPath, url: `file://${outputPath}`, mimeType: 'video/mp4', size: stat.size }
}
