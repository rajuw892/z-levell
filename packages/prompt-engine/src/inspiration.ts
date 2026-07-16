import type { ProjectInput } from '@zlevel/types'

const ANALYZE_PROMPT = `You are an expert web designer reverse-engineering a website screenshot.

Analyze this screenshot and extract the design DNA. Return a JSON object with:

{
  "layout": {
    "heroStyle": "centered" | "split-left" | "split-right" | "fullbleed",
    "sectionCount": number,
    "sectionTypes": string[],
    "hasNav": boolean,
    "navStyle": "minimal" | "pill" | "full-width",
    "contentWidth": "narrow" | "default" | "wide"
  },
  "colors": {
    "background": "#hex",
    "text": "#hex",
    "accent": "#hex",
    "surface": "#hex",
    "muted": "rgba string"
  },
  "typography": {
    "headingStyle": "serif" | "sans-serif" | "mono" | "display",
    "bodyStyle": "serif" | "sans-serif",
    "headingSize": "small" | "medium" | "large" | "massive",
    "spacing": "tight" | "default" | "generous"
  },
  "vibe": {
    "mood": "dark" | "light" | "mixed",
    "feel": "minimal" | "bold" | "luxury" | "technical" | "editorial" | "organic",
    "hasGlass": boolean,
    "hasGradients": boolean,
    "hasAnimationHints": boolean,
    "description": "one sentence describing the overall aesthetic"
  },
  "suggestedPreset": "apex" | "forge" | "noir" | "nebula" | "chrome" | "garden",
  "imagePromptHint": "a description of what kind of cinematic background would match this design style"
}

Return ONLY valid JSON. No markdown fences.`

export interface InspirationAnalysis {
  layout: {
    heroStyle: string
    sectionCount: number
    sectionTypes: string[]
    hasNav: boolean
    navStyle: string
    contentWidth: string
  }
  colors: {
    background: string
    text: string
    accent: string
    surface: string
    muted: string
  }
  typography: {
    headingStyle: string
    bodyStyle: string
    headingSize: string
    spacing: string
  }
  vibe: {
    mood: string
    feel: string
    hasGlass: boolean
    hasGradients: boolean
    hasAnimationHints: boolean
    description: string
  }
  suggestedPreset: string
  imagePromptHint: string
}

export async function analyzeInspiration(
  imageBase64: string,
  imageMimeType: string,
): Promise<InspirationAnalysis | null> {
  const hasVertex = process.env.GOOGLE_CLOUD_PROJECT && process.env.GOOGLE_APPLICATION_CREDENTIALS
  const googleKey = process.env.GOOGLE_API_KEY
  const openaiKey = process.env.OPENAI_API_KEY

  // Priority: Vertex AI → Gemini API key → GPT
  if (hasVertex) {
    try {
      return await analyzeWithVertex(imageBase64, imageMimeType)
    } catch (err) {
      console.warn('[inspiration] Vertex analysis failed:', (err as Error).message)
    }
  }

  if (googleKey) {
    try {
      return await analyzeWithGemini(imageBase64, imageMimeType, googleKey)
    } catch (err) {
      console.warn('[inspiration] Gemini analysis failed:', (err as Error).message)
    }
  }

  if (openaiKey) {
    try {
      return await analyzeWithGPT(imageBase64, imageMimeType, openaiKey)
    } catch (err) {
      console.warn('[inspiration] GPT analysis failed:', (err as Error).message)
    }
  }

  console.log('[inspiration] No API key for inspiration analysis — using defaults')
  return null
}

async function analyzeWithVertex(imageBase64: string, imageMimeType: string): Promise<InspirationAnalysis> {
  const { getAccessToken, getProjectId, getLocation } = await import('../../pipeline/src/vertex-auth')
  const token = await getAccessToken()
  const proj = getProjectId()
  const loc = getLocation()

  const url = `https://${loc}-aiplatform.googleapis.com/v1/projects/${proj}/locations/${loc}/publishers/google/models/gemini-2.5-flash:generateContent`
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
    body: JSON.stringify({
      contents: [{
        role: 'user',
        parts: [
          { inlineData: { data: imageBase64, mimeType: imageMimeType } },
          { text: ANALYZE_PROMPT },
        ],
      }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.3 },
    }),
  })

  const data = await res.json()
  if (data.error) throw new Error(data.error.message)
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text
  if (!text) throw new Error('No text')
  return parseAnalysis(text)
}

async function analyzeWithGemini(
  imageBase64: string,
  imageMimeType: string,
  apiKey: string,
): Promise<InspirationAnalysis> {
  const { GoogleGenerativeAI } = await import('@google/generative-ai')
  const genAI = new GoogleGenerativeAI(apiKey)
  const model = genAI.getGenerativeModel({ model: 'gemini-3-flash-preview' })

  const response = await model.generateContent({
    contents: [{
      role: 'user',
      parts: [
        { inlineData: { data: imageBase64, mimeType: imageMimeType } },
        { text: ANALYZE_PROMPT },
      ],
    }],
    generationConfig: {
      responseMimeType: 'application/json',
      temperature: 0.3,
    },
  })

  const text = response.response.text()
  if (!text) throw new Error('No text in Gemini response')
  return parseAnalysis(text)
}

async function analyzeWithGPT(
  imageBase64: string,
  imageMimeType: string,
  apiKey: string,
): Promise<InspirationAnalysis> {
  const { default: OpenAI } = await import('openai')
  const client = new OpenAI({ apiKey })

  const response = await client.chat.completions.create({
    model: 'gpt-4o',
    max_tokens: 2048,
    messages: [{
      role: 'user',
      content: [
        {
          type: 'image_url',
          image_url: { url: `data:${imageMimeType};base64,${imageBase64}` },
        },
        { type: 'text', text: ANALYZE_PROMPT },
      ],
    }],
    response_format: { type: 'json_object' },
  })

  const text = response.choices[0]?.message?.content
  if (!text) throw new Error('No text in response')
  return parseAnalysis(text)
}

function parseAnalysis(text: string): InspirationAnalysis {
  try {
    return JSON.parse(text)
  } catch {
    const match = text.match(/```(?:json)?\s*([\s\S]*?)```/)
    if (match) return JSON.parse(match[1])
    const braceMatch = text.match(/\{[\s\S]*\}/)
    if (braceMatch) return JSON.parse(braceMatch[0])
    throw new Error('Could not parse inspiration analysis')
  }
}
