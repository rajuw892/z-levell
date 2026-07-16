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

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    // Model choice is backend-only — never honor client-sent model fields.
    // They're set below from the router based on the user's plan.
    if (body && typeof body === 'object') {
      delete (body as Record<string, unknown>).siteModel
      delete (body as Record<string, unknown>).imageModel
      delete (body as Record<string, unknown>).videoModel
    }
    const input = ProjectInputSchema.parse(body)
    const projectId = nanoid(12)

    // Require authenticated user
    const supabase = await createServerSupabase()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
    }

    const rl = await checkRateLimit(user.id, 'generate')
    if (!rl.ok) {
      return NextResponse.json(
        { error: rl.reason, code: 'RATE_LIMITED' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfter) } },
      )
    }

    // Affordability gate only — generation isn't charged until the user approves
    // the plan (see-it-before-you-pay). This just blocks starting a build the
    // user couldn't finish; the actual deduct happens at 'approve-spec'.
    const enough = await hasEnoughCredits(user.id, 'generate')
    if (!enough) {
      return NextResponse.json({ error: 'Insufficient credits', code: 'INSUFFICIENT_CREDITS' }, { status: 402 })
    }

    // Create project in Supabase DB
    const admin = createAdminSupabase()

    // Backend model/quality router (the keystone): pick provider · model ·
    // resolution by the user's plan tier — server-side, never user-selected —
    // and persist into the project input so every step + the regenerate paths
    // use the same models. resolveModels handles an unknown/absent plan.
    const { data: profile } = await admin.from('profiles').select('plan').eq('id', user.id).single()
    const models = resolveModels((profile as { plan?: string } | null)?.plan)
    input.siteModel = models.siteModel
    input.imageModel = models.imageModel
    input.videoModel = models.videoModel
    input.imageSize = models.imageSize
    input.videoResolution = models.resolution === '720p' ? '720p' : '1080p'

    await admin.from('projects').insert({
      id: projectId,
      user_id: user?.id || null,
      status: 'idle',
      progress: 0,
      current_phase: 'Initializing',
      input: input as any,
      style_preset_id: input.stylePresetId || null,
    })

    // Also create local working directory (pipeline still needs disk for ffmpeg/images)
    const outputDir = path.join(process.env.ZLEVEL_OUTPUT_DIR || '/tmp/zlevel', projectId)
    await fs.mkdir(outputDir, { recursive: true })

    if (input.productImageBase64 && input.productImageMimeType) {
      const ext = input.productImageMimeType.split('/')[1] || 'jpg'
      const imagePath = path.join(outputDir, `product.${ext}`)
      await fs.writeFile(imagePath, Buffer.from(input.productImageBase64, 'base64'))
    }

    // No charge here — the plan-preview (spec) step is free. The user reviews the
    // generated plan and only approval (api/project/[id]/action → 'approve-spec')
    // charges for + dispatches the paid keyframe job. In queue mode this enqueues
    // a durable job; otherwise it runs inline.
    await dispatchJob(projectId, 'spec')

    captureServer(user.id, 'generate_started', { projectId })
    return NextResponse.json({ projectId, redirectUrl: `/studio?p=${projectId}` })
  } catch (err) {
    console.error('Generate API error:', err)
    return NextResponse.json({ error: (err as Error).message }, { status: 400 })
  }
}
