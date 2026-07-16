import type { AssetFile, ImageModel } from '@zlevel/types'
import * as fs from 'fs/promises'
import * as path from 'path'

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

/**
 * Tiny process-wide concurrency gate for Imagen calls.
 *
 * Imagen has a low per-minute quota (online_prediction_requests_per_base_model).
 * The pipeline asks for 4 candidate pairs → 8 start/end frames fired at once,
 * which trips HTTP 429 RESOURCE_EXHAUSTED and used to silently drop those frames
 * to the gradient placeholder (every site ended up with the same image). Capping
 * in-flight requests keeps us under quota; tune with IMAGEN_CONCURRENCY.
 */
const IMAGEN_CONCURRENCY = Math.max(1, Number(process.env.IMAGEN_CONCURRENCY) || 2)
let _imagenActive = 0
const _imagenQueue: Array<() => void> = []
async function withImagenSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (_imagenActive >= IMAGEN_CONCURRENCY) await new Promise<void>(res => _imagenQueue.push(res))
  _imagenActive++
  try {
    return await fn()
  } finally {
    _imagenActive--
    _imagenQueue.shift()?.()
  }
}

interface GenerateOptions {
  productImageBase64?: string
  productImageMimeType?: string
  // Chosen by the model router (server-side). 'imagen-4' → Vertex Imagen 4;
  // 'nano-banana' → Gemini 2.5 Flash Image. Undefined → default order (Imagen
  // first). Each is tried in preference order, then falls back to the other,
  // then to the gradient placeholder — so a missing credential never hard-fails.
  imageModel?: ImageModel
  // Router-chosen keyframe resolution. '2K' → Imagen sampleImageSize 2K
  // (premium tiers); undefined/'1K' keeps Imagen's default. Vertex-only —
  // the Nano Banana fallback has no size parameter.
  imageSize?: '1K' | '2K'
}

export type KeyframePairWithFiles = { start: AssetFile; end: AssetFile }

/**
 * Generate N candidate (start, end) pairs in parallel. Each pair is internally
 * consistent (same prompt → same scene), so Veo's interpolation between any
 * picked pair produces a coherent video. Filenames are suffixed with the pair
 * index so all candidates coexist on disk: keyframe-start-0.jpg / -1 / -2 / -3.
 *
 * count=1 (the default) reproduces the original behaviour exactly — same file
 * names (no suffix) so existing read paths keep working.
 */
export async function generateKeyframePairs(
  prompt: string,
  endPrompt: string,
  outputDir: string,
  count: number = 1,
  options: GenerateOptions = {},
): Promise<KeyframePairWithFiles[]> {
  const n = Math.max(1, Math.min(8, Math.floor(count)))
  const pairs = await Promise.all(
    Array.from({ length: n }, (_, i) =>
      generateKeyframes(prompt, endPrompt, outputDir, options, n === 1 ? undefined : i),
    ),
  )
  return pairs.map(p => ({ start: p.startFrame, end: p.endFrame }))
}

export async function generateKeyframes(
  prompt: string,
  endPrompt: string,
  outputDir: string,
  options: GenerateOptions = {},
  pairIndex?: number,
): Promise<{ startFrame: AssetFile; endFrame: AssetFile }> {
  const framesDir = path.join(outputDir, 'frames')
  await fs.mkdir(framesDir, { recursive: true })

  // Pair-index suffix for N-of-many keyframes (Phase 5.1). undefined = legacy
  // single pair → no suffix → same on-disk names as before.
  const suffix = pairIndex === undefined ? '' : `-${pairIndex}`
  const startName = `keyframe-start${suffix}.jpg`
  const endName   = `keyframe-end${suffix}.jpg`

  const project = process.env.GOOGLE_CLOUD_PROJECT
  const creds = process.env.GOOGLE_APPLICATION_CREDENTIALS
  const apiKey = process.env.GOOGLE_API_KEY

  const tryVertex = (project && creds)
    ? () => generateWithVertex(prompt, endPrompt, framesDir, options, startName, endName)   // Imagen 4
    : null
  const tryGemini = apiKey
    ? () => generateWithGeminiKey(prompt, endPrompt, framesDir, apiKey, options, startName, endName) // Nano Banana
    : null
  const tryVertexProductImage = (project && creds && options.productImageBase64)
    ? () => generateWithVertexGeminiImage(prompt, endPrompt, framesDir, options, startName, endName)
    : null

  // Preference order. A PRODUCT PHOTO overrides the model choice: only the
  // Gemini image models can attach it, and putting the customer's actual
  // product in the scene matters more than Imagen's extra resolution —
  // Imagen's predict API never sees the photo at all.
  const order = tryVertexProductImage
    ? [
        { name: 'Vertex Gemini Image (product attached)', fn: tryVertexProductImage },
        { name: 'Gemini (Nano Banana)', fn: tryGemini },
        { name: 'Vertex Imagen 4', fn: tryVertex },
      ]
    : options.imageModel === 'nano-banana'
    ? [{ name: 'Gemini (Nano Banana)', fn: tryGemini }, { name: 'Vertex Imagen 4', fn: tryVertex }]
    : [{ name: 'Vertex Imagen 4', fn: tryVertex }, { name: 'Gemini (Nano Banana)', fn: tryGemini }]

  for (const provider of order) {
    if (!provider.fn) continue
    try {
      console.log(`[image-gen] Using ${provider.name}`)
      return await provider.fn()
    } catch (err) {
      console.warn(`[image-gen] ${provider.name} failed, trying fallback:`, (err as Error).message)
    }
  }

  console.log('[image-gen] Using gradient fallback')
  return generateGradientFallback(framesDir, startName, endName)
}

async function generateWithVertex(
  prompt: string, endPrompt: string, framesDir: string, options: GenerateOptions,
  startName: string = 'keyframe-start.jpg', endName: string = 'keyframe-end.jpg',
): Promise<{ startFrame: AssetFile; endFrame: AssetFile }> {
  const { getAccessToken, getProjectId, getLocation } = await import('../../pipeline/src/vertex-auth')
  const token = await getAccessToken()
  const project = getProjectId()
  const location = getLocation()
  const model = 'imagen-4.0-generate-001'

  console.log('[image-gen] Using Vertex AI Imagen 4')

  const url = `https://${location}-aiplatform.googleapis.com/v1/projects/${project}/locations/${location}/publishers/google/models/${model}:predict`
  const maxAttempts = Math.max(1, Number(process.env.IMAGEN_MAX_ATTEMPTS) || 5)

  const generateImage = async (imgPrompt: string, filename: string): Promise<AssetFile> => {
    let lastErr: Error | null = null

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      // Only the network call holds a concurrency slot — the backoff sleep
      // below runs outside it, so a throttled frame doesn't block others.
      const { status, data } = await withImagenSlot(async () => {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
          body: JSON.stringify({
            instances: [{ prompt: imgPrompt }],
            parameters: {
              sampleCount: 1, aspectRatio: '16:9', personGeneration: 'dont_allow',
              ...(options.imageSize === '2K' ? { sampleImageSize: '2K' } : {}),
            },
          }),
        })
        return { status: res.status, data: await res.json().catch(() => ({} as any)) }
      })

      // Imagen's per-minute quota recovers within ~a minute, so back off and
      // retry rather than dropping the frame to the gradient placeholder.
      const isQuota = status === 429 || data?.error?.status === 'RESOURCE_EXHAUSTED'
      const isTransient = status >= 500 && status < 600
      if (isQuota || isTransient) {
        lastErr = new Error(`Imagen ${status}: ${data?.error?.message || 'transient error'}`)
        if (attempt < maxAttempts) {
          const waitMs = (isQuota ? 15000 : 2000) * attempt + Math.floor(Math.random() * 1500)
          console.warn(`[image-gen] ${filename}: ${isQuota ? 'quota 429' : `HTTP ${status}`} — retry ${attempt}/${maxAttempts - 1} in ${(waitMs / 1000).toFixed(0)}s`)
          await sleep(waitMs)
          continue
        }
        throw lastErr
      }

      if (data.error) throw new Error(`Imagen: ${data.error.message}`)
      const b64 = data.predictions?.[0]?.bytesBase64Encoded
      if (!b64) throw new Error('No image data in Imagen response')

      const buffer = Buffer.from(b64, 'base64')
      const filePath = path.join(framesDir, filename)
      await fs.writeFile(filePath, buffer)
      console.log(`[image-gen] ${filename}: ${(buffer.length / 1024).toFixed(0)}KB${attempt > 1 ? ` (attempt ${attempt})` : ''}`)

      return { filename, path: filePath, url: `file://${filePath}`, mimeType: 'image/png', size: buffer.length }
    }

    throw lastErr || new Error('Imagen failed after retries')
  }

  const [startFrame, endFrame] = await Promise.all([
    generateImage(prompt, startName),
    generateImage(endPrompt, endName),
  ])

  return { startFrame, endFrame }
}

/**
 * Product-photo path (Vertex): Gemini 2.5 Flash Image with the customer's
 * photo attached, so THE ACTUAL PRODUCT appears in the keyframes. Uses the
 * same Vertex credentials as everything else — no API key required.
 */
async function generateWithVertexGeminiImage(
  prompt: string, endPrompt: string, framesDir: string, options: GenerateOptions,
  startName: string = 'keyframe-start.jpg', endName: string = 'keyframe-end.jpg',
): Promise<{ startFrame: AssetFile; endFrame: AssetFile }> {
  const { getAccessToken, getProjectId, getLocation } = await import('../../pipeline/src/vertex-auth')
  const token = await getAccessToken()
  const project = getProjectId()
  const location = getLocation()
  const url = `https://${location}-aiplatform.googleapis.com/v1/projects/${project}/locations/${location}/publishers/google/models/gemini-2.5-flash-image:generateContent`

  const generateImage = async (imgPrompt: string, filename: string): Promise<AssetFile> => {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({
        contents: [{
          role: 'user',
          parts: [
            { inlineData: { data: options.productImageBase64!, mimeType: options.productImageMimeType || 'image/jpeg' } },
            { text: `The attached image shows the customer's ACTUAL product. Recreate THIS EXACT product — same shape, materials, label, and proportions — as the hero of the following cinematic scene:\n\n${imgPrompt}` },
          ],
        }],
        generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
      }),
    })
    const data = await res.json() as {
      error?: { message?: string }
      candidates?: { content?: { parts?: { inlineData?: { data: string; mimeType?: string } }[] } }[]
    }
    if (data.error) throw new Error(`Gemini Image: ${data.error.message}`)
    const part = data.candidates?.[0]?.content?.parts?.find(p => p.inlineData)
    if (!part?.inlineData) throw new Error('No image in Gemini Image response')
    const buffer = Buffer.from(part.inlineData.data, 'base64')
    const filePath = path.join(framesDir, filename)
    await fs.writeFile(filePath, buffer)
    console.log(`[image-gen] ${filename}: ${(buffer.length / 1024).toFixed(0)}KB (product attached)`)
    return { filename, path: filePath, url: `file://${filePath}`, mimeType: part.inlineData.mimeType || 'image/png', size: buffer.length }
  }

  const [startFrame, endFrame] = await Promise.all([
    generateImage(prompt, startName),
    generateImage(endPrompt, endName),
  ])
  return { startFrame, endFrame }
}

async function generateWithGeminiKey(
  prompt: string, endPrompt: string, framesDir: string, apiKey: string, options: GenerateOptions,
  startName: string = 'keyframe-start.jpg', endName: string = 'keyframe-end.jpg',
): Promise<{ startFrame: AssetFile; endFrame: AssetFile }> {
  const { GoogleGenerativeAI } = await import('@google/generative-ai')
  const genAI = new GoogleGenerativeAI(apiKey)
  const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash-image' })

  const buildParts = (imgPrompt: string) => {
    const parts: Array<{ text: string } | { inlineData: { data: string; mimeType: string } }> = []
    if (options.productImageBase64 && options.productImageMimeType) {
      parts.push({ inlineData: { data: options.productImageBase64, mimeType: options.productImageMimeType } })
      parts.push({ text: `Generate a cinematic photograph featuring the product in the attached image: ${imgPrompt}` })
    } else {
      parts.push({ text: `Generate a cinematic image: ${imgPrompt}` })
    }
    return parts
  }

  const [startResult, endResult] = await Promise.all([
    model.generateContent({ contents: [{ role: 'user', parts: buildParts(prompt) }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'] } as never }),
    model.generateContent({ contents: [{ role: 'user', parts: buildParts(endPrompt) }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'] } as never }),
  ])

  const saveImage = async (result: any, filename: string): Promise<AssetFile> => {
    for (const part of result.response.candidates[0].content.parts) {
      if (part.inlineData) {
        const buffer = Buffer.from(part.inlineData.data, 'base64')
        const filePath = path.join(framesDir, filename)
        await fs.writeFile(filePath, buffer)
        return { filename, path: filePath, url: `file://${filePath}`, mimeType: part.inlineData.mimeType || 'image/jpeg', size: buffer.length }
      }
    }
    throw new Error('No image in response')
  }

  return {
    startFrame: await saveImage(startResult, startName),
    endFrame: await saveImage(endResult, endName),
  }
}

async function generateGradientFallback(
  framesDir: string,
  startName: string = 'keyframe-start.jpg',
  endName: string = 'keyframe-end.jpg',
): Promise<{ startFrame: AssetFile; endFrame: AssetFile }> {
  const sharp = (await import('sharp')).default
  const w = 1920, h = 1080

  const mkSvg = (gradient: string) => `<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg"><defs>${gradient}</defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`

  const startSvg = mkSvg(`<radialGradient id="g" cx="50%" cy="50%" r="80%"><stop offset="0%" style="stop-color:#1a1a2e"/><stop offset="100%" style="stop-color:#050508"/></radialGradient>`)
  const endSvg = mkSvg(`<radialGradient id="g" cx="50%" cy="40%" r="60%"><stop offset="0%" style="stop-color:#2a1a3e"/><stop offset="100%" style="stop-color:#080412"/></radialGradient>`)

  const save = async (svg: string, filename: string): Promise<AssetFile> => {
    const buffer = await sharp(Buffer.from(svg)).jpeg({ quality: 95 }).toBuffer()
    const filePath = path.join(framesDir, filename)
    await fs.writeFile(filePath, buffer)
    return { filename, path: filePath, url: `file://${filePath}`, mimeType: 'image/jpeg', size: buffer.length }
  }

  return {
    startFrame: await save(startSvg, startName),
    endFrame: await save(endSvg, endName),
  }
}
