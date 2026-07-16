import { NextRequest, NextResponse } from 'next/server'
import { ProjectInputSchema } from '@zlevel/types'
import { nanoid, resolveModels } from '@zlevel/pipeline'
import { createServerSupabase, createAdminSupabase } from '@/lib/supabase/server'
import { hasEnoughCredits } from '@/lib/credits'
import { checkRateLimit } from '@/lib/rate-limit'
import { dispatchJob } from '@/lib/jobs'
import { captureServer } from '@/lib/posthog-server'
import * as fs from 'fs/promises'
import * as path from 'path'

/**
 * Fork a project — the engine behind "Duplicate" (your own project) and "Remix"
 * (any published site). It clones the source's brief (prompt / style / goal)
 * into a NEW project owned by the requester and runs the normal free
 * plan-preview flow, so the remixer reviews a freshly-generated plan for the
 * same idea and pays for their own generation on approval.
 *
 * Deliberately lightweight: it copies the INPUT, not the rendered bytes — no
 * storage copy, no cross-account asset leakage, and it monetizes (the remixer
 * generates their own). This is the viral verb: gallery → remix → new builder.
 */
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params

    const supabase = await createServerSupabase()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
    }

    const admin = createAdminSupabase()
    const { data: source } = await admin
      .from('projects')
      .select('user_id, is_public, input, style_preset_id')
      .eq('id', id)
      .single()

    // Remix any published site; duplicate only your own. (404, not 403, so we
    // don't confirm a private project id to a stranger.)
    if (!source || (!source.is_public && source.user_id !== user.id)) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 })
    }

    const rl = await checkRateLimit(user.id, 'generate')
    if (!rl.ok) {
      return NextResponse.json(
        { error: rl.reason, code: 'RATE_LIMITED' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfter) } },
      )
    }
    if (!(await hasEnoughCredits(user.id, 'generate'))) {
      return NextResponse.json({ error: 'Insufficient credits', code: 'INSUFFICIENT_CREDITS' }, { status: 402 })
    }

    // Seed from the source's brief, but strip its server-set models + any uploaded
    // images (never copy another user's product/inspiration photos), then
    // re-resolve models for THIS user's plan. Schema strips unknown keys.
    const raw = { ...((source.input ?? {}) as Record<string, unknown>) }
    for (const k of ['siteModel', 'imageModel', 'videoModel', 'imageSize', 'videoResolution', 'productImageBase64', 'productImageMimeType', 'inspirationImageBase64', 'inspirationImageMimeType']) {
      delete raw[k]
    }
    const input = ProjectInputSchema.parse({ ...raw, prompt: raw.prompt || 'A cinematic 3D website.' })

    const { data: profile } = await admin.from('profiles').select('plan').eq('id', user.id).single()
    const models = resolveModels((profile as { plan?: string } | null)?.plan)
    input.siteModel = models.siteModel
    input.imageModel = models.imageModel
    input.videoModel = models.videoModel
    input.imageSize = models.imageSize
    input.videoResolution = models.resolution === '720p' ? '720p' : '1080p'

    const projectId = nanoid(12)
    await admin.from('projects').insert({
      id: projectId,
      user_id: user.id,
      status: 'idle',
      progress: 0,
      current_phase: 'Initializing',
      input: input as any,
      style_preset_id: source.style_preset_id || input.stylePresetId || null,
    })
    const outputDir = path.join(process.env.ZLEVEL_OUTPUT_DIR || '/tmp/zlevel', projectId)
    await fs.mkdir(outputDir, { recursive: true })

    // Free plan-preview step — the remixer reviews the plan and pays on approval.
    await dispatchJob(projectId, 'spec')
    captureServer(user.id, 'project_forked', { projectId, sourceId: id })

    return NextResponse.json({ projectId, redirectUrl: `/studio?p=${projectId}` })
  } catch (err) {
    console.error('Fork API error:', err)
    return NextResponse.json({ error: (err as Error).message }, { status: 400 })
  }
}
