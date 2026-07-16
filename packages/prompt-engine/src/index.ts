import type { ProjectInput, ProjectSpec, StylePreset } from '@zlevel/types'
import { ProjectSpecSchema } from '@zlevel/types'
import { SPEC_SYSTEM_PROMPT, buildUserPrompt } from './meta-prompt'
import { generateFallbackSpec } from './fallback'
import { analyzeInspiration, type InspirationAnalysis } from './inspiration'

export { generateFallbackSpec, analyzeInspiration }
export type { InspirationAnalysis }

export async function parseUserInput(input: ProjectInput): Promise<ProjectSpec> {
  let inspirationHints = ''
  let analysis: Awaited<ReturnType<typeof analyzeInspiration>> = null
  if (input.inspirationImageBase64 && input.inspirationImageMimeType) {
    console.log('[prompt-engine] Analyzing inspiration image...')
    analysis = await analyzeInspiration(input.inspirationImageBase64, input.inspirationImageMimeType)
    if (analysis) {
      console.log(`[prompt-engine] Inspiration: ${analysis.vibe.description} → preset: ${analysis.suggestedPreset}`)
      inspirationHints = `\nIMPORTANT: Match this design style: ${JSON.stringify(analysis.vibe)}. Colors: ${JSON.stringify(analysis.colors)}. For images: ${analysis.imagePromptHint}`
    }
  }

  const spec = await generateSpec(input, inspirationHints)

  // Inspiration is STRUCTURAL, not just a text hint: the exact colors read
  // off the screenshot replace the LLM's invented palette, and the matched
  // preset id rides on the spec so the pipeline can honor the layout/motion
  // DNA (applySpecBranding + resolveStylePreset downstream).
  if (analysis) {
    const hexOk = (x?: string) => !!x && /^#[0-9a-fA-F]{6}$/.test(x.trim())
    const shot = [analysis.colors.background, analysis.colors.surface, analysis.colors.text, analysis.colors.accent]
      .filter(hexOk).map(c => c!.trim())
    if (shot.length >= 2) spec.colorPalette = shot
    if (['apex', 'forge', 'noir', 'nebula', 'chrome', 'garden'].includes(analysis.suggestedPreset)) {
      spec.suggestedPresetId = analysis.suggestedPreset
    }
  }
  return spec
}

async function generateSpec(input: ProjectInput, inspirationHints: string): Promise<ProjectSpec> {
  const project = process.env.GOOGLE_CLOUD_PROJECT
  const creds = process.env.GOOGLE_APPLICATION_CREDENTIALS

  // Vertex AI first (free credits), then API key fallback. Two attempts:
  // at temperature 0.7 the model occasionally returns a spec that misses the
  // schema (bad section type, malformed JSON) — a retry usually lands, and
  // the premium LLM composition is worth one more round-trip before the
  // deterministic template takes over.
  if (project && creds) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        return await parseWithVertex(input, inspirationHints)
      } catch (err) {
        console.warn(`[prompt-engine] Vertex AI attempt ${attempt}/2 failed:`, (err as Error).message)
      }
    }
  }

  const googleKey = process.env.GOOGLE_API_KEY
  if (googleKey) {
    try {
      return await parseWithGeminiKey(input, googleKey, inspirationHints)
    } catch (err) {
      console.warn('[prompt-engine] Gemini API key failed:', (err as Error).message)
    }
  }

  console.log('[prompt-engine] Using template fallback')
  return generateFallbackSpec(input)
}

async function parseWithVertex(input: ProjectInput, inspirationHints: string): Promise<ProjectSpec> {
  const { getAccessToken, getProjectId, getLocation } = await import('../../pipeline/src/vertex-auth')
  const token = await getAccessToken()
  const proj = getProjectId()
  const loc = getLocation()

  console.log('[prompt-engine] Using Vertex AI gemini-2.5-flash')
  const url = `https://${loc}-aiplatform.googleapis.com/v1/projects/${proj}/locations/${loc}/publishers/google/models/gemini-2.5-flash:generateContent`
  const userMessage = buildUserPrompt(input.prompt, input.brandName, input.industry, input.websiteGoal, input.tone)

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: userMessage }] }],
      systemInstruction: { role: 'user', parts: [{ text: SPEC_SYSTEM_PROMPT + inspirationHints }] },
      generationConfig: { responseMimeType: 'application/json', temperature: 0.7 },
    }),
  })

  const data = await res.json()
  if (data.error) throw new Error(data.error.message)
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text
  if (!text) throw new Error('No text in response')
  return ProjectSpecSchema.parse(extractJSON(text))
}

async function parseWithGeminiKey(input: ProjectInput, apiKey: string, inspirationHints: string): Promise<ProjectSpec> {
  const { GoogleGenerativeAI } = await import('@google/generative-ai')
  const genAI = new GoogleGenerativeAI(apiKey)
  const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash-001' })
  const userMessage = buildUserPrompt(input.prompt, input.brandName, input.industry, input.websiteGoal, input.tone)

  const response = await model.generateContent({
    contents: [{ role: 'user', parts: [{ text: userMessage }] }],
    systemInstruction: { role: 'user', parts: [{ text: SPEC_SYSTEM_PROMPT + inspirationHints }] },
    generationConfig: { responseMimeType: 'application/json', temperature: 0.7 },
  })

  const text = response.response.text()
  if (!text) throw new Error('No text in Gemini response')
  return ProjectSpecSchema.parse(extractJSON(text))
}

function extractJSON(text: string): unknown {
  try { return JSON.parse(text) } catch {
    const m = text.match(/```(?:json)?\s*([\s\S]*?)```/)
    if (m) return JSON.parse(m[1])
    const b = text.match(/\{[\s\S]*\}/)
    if (b) return JSON.parse(b[0])
    throw new Error('Could not extract JSON')
  }
}

export function buildImagePrompt(
  spec: ProjectSpec,
  preset: StylePreset,
  frame: 'start' | 'end',
  hasProductImage?: boolean,
  tweakNote?: string,
): string {
  const base = frame === 'start' ? spec.enhancedImagePrompt : spec.enhancedImagePromptEnd
  // NOTE: no "attached image" language here even when hasProductImage — this
  // prompt also feeds providers that can't attach the photo (Imagen predict),
  // and referring to a nonexistent attachment actively confuses them. The
  // attach-capable paths in image-gen prepend their own instruction.
  void hasProductImage
  const tweak = tweakNote?.trim()
    ? `\n\nUSER ADJUSTMENT: ${tweakNote.trim()}. Apply this change while preserving the rest of the scene.`
    : ''
  return `${base}\n\nStyle: ${preset.imagePromptStyle}\n${tweak}\n\n8K, no text, no UI, no watermarks. Full-screen website background — leave visual breathing room.`
}

export function buildVideoPrompt(
  spec: ProjectSpec,
  preset: StylePreset,
  opts?: { duration?: number; motion?: 'subtle' | 'dynamic' | 'dramatic'; tweakNote?: string },
): string {
  const duration = Math.max(2, Math.min(20, opts?.duration ?? 8))
  const motion = opts?.motion ?? 'dynamic'
  const motionDirective = motion === 'subtle'
    ? 'restrained, slow, contemplative camera and subject motion'
    : motion === 'dramatic'
    ? 'bold sweeping camera moves, strong subject motion, high dynamic energy'
    : 'smooth continuous motion with natural pacing'
  const tweak = opts?.tweakNote?.trim()
    ? `\n\nUSER ADJUSTMENT: ${opts.tweakNote.trim()}. Apply this change while preserving overall scene continuity.`
    : ''
  return `${spec.enhancedVideoPrompt}\n\nStyle: ${preset.videoPromptStyle}${tweak}\n\n${duration} seconds, ${motionDirective}, cinematic grade. Every frame slightly different — no cuts.`
}
