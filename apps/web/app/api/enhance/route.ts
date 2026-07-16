import { NextRequest, NextResponse } from 'next/server'
import { enhancePrompt } from '@zlevel/pipeline'
import { createServerSupabase } from '@/lib/supabase/server'
import { checkRateLimit } from '@/lib/rate-limit'

/**
 * POST /api/enhance { prompt } → { enhanced }
 * Expands a short idea into a vivid cinematic brief. Free (one fast LLM call),
 * auth-gated so it isn't abused. Falls back to the original prompt on any error.
 */
export async function POST(req: NextRequest) {
  try {
    const { prompt } = await req.json()
    if (!prompt || typeof prompt !== 'string') {
      return NextResponse.json({ error: 'Prompt required' }, { status: 400 })
    }
    const supabase = await createServerSupabase()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })

    const rl = await checkRateLimit(user.id, 'enhance')
    if (!rl.ok) return NextResponse.json({ error: rl.reason, code: 'RATE_LIMITED' }, { status: 429, headers: { 'Retry-After': String(rl.retryAfter) } })

    const enhanced = await enhancePrompt(prompt.slice(0, 2000))
    return NextResponse.json({ enhanced })
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 })
  }
}
