import * as path from 'path'

/**
 * Depth-map generation for the WebGL depth-parallax renderer (Phase C).
 *
 * Primary path: Depth Anything V2 (small, quantized ONNX) via transformers.js —
 * real monocular depth, runs on CPU in a few seconds per image. The model
 * (~50MB) is downloaded from the HF hub on first use and cached; subsequent
 * builds are offline-safe.
 *
 * Fallback path: a radial "subject-centered" gradient with a vertical bias
 * (bottom of frame reads nearer). Crude, but the renderer only uses depth for
 * a few pixels of pointer parallax, and it means depth NEVER blocks a build —
 * the same graceful-degradation contract as every other generator here.
 *
 * Output: a small grayscale WebP (near = white, far = black), sized for
 * texture upload, written next to the site's frames.
 */

let _pipeline: unknown | null = null
let _pipelineFailed = false

async function getDepthPipeline() {
  if (_pipelineFailed) return null
  if (_pipeline) return _pipeline
  try {
    const { pipeline } = await import('@huggingface/transformers')
    _pipeline = await pipeline('depth-estimation', 'onnx-community/depth-anything-v2-small', {
      // Quantized weights: ~4x smaller download, indistinguishable output at
      // the resolution we ship (the parallax displacement is sub-pixel scale).
      dtype: 'q8',
    })
    return _pipeline
  } catch (err) {
    _pipelineFailed = true
    console.warn('[depth-gen] depth model unavailable, using radial fallback:', (err as Error).message)
    return null
  }
}

export interface DepthResult {
  path: string
  /** 'model' = Depth Anything V2; 'radial' = heuristic fallback. */
  source: 'model' | 'radial'
}

/**
 * Estimate a depth map for `imagePath` and write it to `outPath` as a
 * grayscale WebP of `width` px (aspect preserved). Never throws.
 */
export async function generateDepthMap(
  imagePath: string,
  outPath: string,
  width = 640,
): Promise<DepthResult | null> {
  try {
    const sharp = (await import('sharp')).default
    const depth = await getDepthPipeline() as
      | ((img: string) => Promise<{ depth: { width: number; height: number; data: Uint8Array | Uint8ClampedArray } }>)
      | null

    if (depth) {
      const out = await depth(imagePath)
      const d = out.depth
      await sharp(Buffer.from(d.data), { raw: { width: d.width, height: d.height, channels: 1 } })
        .resize(width, undefined, { fit: 'inside' })
        // Light blur removes inference speckle so the parallax doesn't shimmer
        // along depth edges.
        .blur(1.2)
        .webp({ quality: 80 })
        .toFile(outPath)
      return { path: outPath, source: 'model' }
    }

    // Radial fallback: centered subject prior, bottom-of-frame biased nearer.
    const h = Math.round(width * 9 / 16)
    const svg = `<svg width="${width}" height="${h}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="g" cx="50%" cy="55%" r="75%">
          <stop offset="0%" stop-color="#e8e8e8"/>
          <stop offset="60%" stop-color="#7a7a7a"/>
          <stop offset="100%" stop-color="#1a1a1a"/>
        </radialGradient>
        <linearGradient id="v" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#000000" stop-opacity="0.35"/>
          <stop offset="70%" stop-color="#000000" stop-opacity="0"/>
          <stop offset="100%" stop-color="#ffffff" stop-opacity="0.25"/>
        </linearGradient>
      </defs>
      <rect width="100%" height="100%" fill="url(#g)"/>
      <rect width="100%" height="100%" fill="url(#v)"/>
    </svg>`
    await sharp(Buffer.from(svg)).greyscale().blur(4).webp({ quality: 80 }).toFile(outPath)
    return { path: outPath, source: 'radial' }
  } catch (err) {
    console.warn(`[depth-gen] failed for ${path.basename(imagePath)} (non-fatal):`, (err as Error).message)
    return null
  }
}
