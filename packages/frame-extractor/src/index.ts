import type { AssetFile, ScrollKeypoint } from '@zlevel/types'
import * as fs from 'fs/promises'
import * as path from 'path'
import { execFile } from 'child_process'
import { promisify } from 'util'

const execFileAsync = promisify(execFile)

interface ExtractConfig {
  fps?: number
  quality?: number
  width?: number
  height?: number
}

interface ExtractionResult {
  frames: AssetFile[]
  frameCount: number
  duration: number
  scrollMap: ScrollKeypoint[]
}

export async function getVideoMetadata(videoPath: string): Promise<{
  duration: number
  width: number
  height: number
  fps: number
}> {
  const ffprobePath = await findBinary('ffprobe')

  const { stdout } = await execFileAsync(ffprobePath, [
    '-v', 'quiet',
    '-print_format', 'json',
    '-show_format',
    '-show_streams',
    videoPath,
  ])

  const info = JSON.parse(stdout)
  const videoStream = info.streams?.find((s: { codec_type: string }) => s.codec_type === 'video')

  const duration = parseFloat(info.format?.duration || videoStream?.duration || '8')
  const width = parseInt(videoStream?.width || '1920')
  const height = parseInt(videoStream?.height || '1080')
  const fpsStr: string = videoStream?.r_frame_rate || '30/1'
  const [num, den] = fpsStr.split('/')
  const fps = den ? parseInt(num) / parseInt(den) : parseInt(num)

  return { duration, width, height, fps }
}

export async function extractFrames(
  videoPath: string,
  outputDir: string,
  config: ExtractConfig = {}
): Promise<ExtractionResult> {
  const {
    fps = 8,
    quality = 1,
    width = 1920,
    height = 1080,
  } = config

  const framesDir = path.join(outputDir, 'frames')
  await fs.mkdir(framesDir, { recursive: true })

  const ffmpegPath = await findBinary('ffmpeg')
  const metadata = await getVideoMetadata(videoPath)

  // Use lanczos scaling for sharpest upscale, unsharp mask to counteract upscale softness
  const scaleFilter = `fps=${fps},scale=${width}:${height}:flags=lanczos:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,unsharp=3:3:0.5:3:3:0.0`

  await execFileAsync(ffmpegPath, [
    '-y',
    '-i', videoPath,
    '-vf', scaleFilter,
    // WebP @ q90 — visually identical to the prior JPEG (q:v 2) but ~30% smaller,
    // cutting per-visitor egress on published sites. (quality arg retained for
    // callers but WebP uses its own 0-100 scale, fixed high here.)
    '-c:v', 'libwebp', '-quality', '90',
    path.join(framesDir, 'frame-%04d.webp'),
  ])

  // Read extracted frames
  const files = await fs.readdir(framesDir)
  const frameFiles = files
    .filter(f => f.startsWith('frame-') && f.endsWith('.webp'))
    .sort()

  const frames: AssetFile[] = []
  for (const filename of frameFiles) {
    const filePath = path.join(framesDir, filename)
    const stat = await fs.stat(filePath)
    frames.push({
      filename,
      path: filePath,
      url: `file://${filePath}`,
      mimeType: 'image/webp',
      size: stat.size,
    })
  }

  const frameCount = frames.length
  const scrollMap: ScrollKeypoint[] = frames.map((_, i) => ({
    frameIndex: i,
    scrollProgress: frameCount > 1 ? i / (frameCount - 1) : 0,
    timestamp: i / fps,
  }))

  return {
    frames,
    frameCount,
    duration: metadata.duration,
    scrollMap,
  }
}

async function findBinary(name: string): Promise<string> {
  try {
    await execFileAsync('which', [name])
    return name
  } catch {
    if (name === 'ffmpeg') {
      try {
        const ffmpegStatic = await import('ffmpeg-static')
        return (ffmpegStatic.default || ffmpegStatic) as string
      } catch {
        // fall through
      }
    }
    return name
  }
}
