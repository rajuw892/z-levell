import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabase, createAdminSupabase } from '@/lib/supabase/server'
import { deductCredits, hasEnoughCredits, type CreditAction } from '@/lib/credits'
import { dispatchJob, type JobPayload } from '@/lib/jobs'
import { captureServer } from '@/lib/posthog-server'
import { checkRateLimit } from '@/lib/rate-limit'

const ALLOWED_DURATIONS = new Set([4, 8, 12])
const ALLOWED_MOTION = new Set(['subtle', 'dynamic', 'dramatic'])

/**
 * Sanitise user-supplied job knobs so we never round-trip arbitrary JSON to
 * the worker. tweakNote is trimmed + length-capped; duration must be one of
 * the picker's values; motion must be one of the three named modes.
 */
function sanitisePayload(input: unknown): JobPayload | undefined {
  if (!input || typeof input !== 'object') return undefined
  const out: JobPayload = {}
  const raw = input as Record<string, unknown>
  if (typeof raw.tweakNote === 'string') {
    const t = raw.tweakNote.trim().slice(0, 300)
    if (t) out.tweakNote = t
  }
  if (typeof raw.duration === 'number' && ALLOWED_DURATIONS.has(raw.duration)) {
    out.duration = raw.duration
  }
  if (typeof raw.motion === 'string' && ALLOWED_MOTION.has(raw.motion)) {
    out.motion = raw.motion as JobPayload['motion']
  }
  return Object.keys(out).length ? out : undefined
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await req.json()
    const action: string = body.action
    const payload = sanitisePayload(body)
    const admin = createAdminSupabase()

    // Check user auth and credits
    const supabase = await createServerSupabase()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
    }

    // Anti-burst on the most expensive action — it triggers Veo/Imagen jobs.
    const rl = await checkRateLimit(user.id, 'action')
    if (!rl.ok) {
      return NextResponse.json({ error: rl.reason, code: 'RATE_LIMITED' }, { status: 429, headers: { 'Retry-After': String(rl.retryAfter) } })
    }

    // Ownership: only the owner may drive a project's pipeline.
    const { data: owned } = await admin
      .from('projects')
      .select('user_id')
      .eq('id', id)
      .single()
    if (!owned || owned.user_id !== user.id) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 })
    }

    // 'approve-spec' is where the build is first charged (see-it-before-you-pay):
    // the free plan-preview is done, the user approved, so we charge for + run
    // the paid keyframe step. 'regenerate-spec' re-runs the free plan (no charge).
    const creditAction: CreditAction | null =
      action === 'approve-spec' ? 'generate' :
      action === 'approve-image' ? 'regenerate-video' :
      action === 'regenerate-image' ? 'regenerate-image' : null

    if (creditAction) {
      // The atomic deduct is the real guard (returns ok:false on a race or
      // insufficient balance); the pre-check just gives a faster 402 message.
      const enough = await hasEnoughCredits(user.id, creditAction)
      if (!enough) {
        return NextResponse.json({ error: 'Insufficient credits', code: 'INSUFFICIENT_CREDITS' }, { status: 402 })
      }
      const { ok } = await deductCredits(user.id, creditAction, id)
      if (!ok) {
        return NextResponse.json({ error: 'Insufficient credits', code: 'INSUFFICIENT_CREDITS' }, { status: 402 })
      }
    }

    // The pipeline run (progress sync, final state sync, failure marking, and
    // refund-on-failure) lives in lib/jobs. dispatchJob enqueues a durable job
    // in queue mode (survives restarts) or runs it inline otherwise. The
    // optional payload carries Phase 5 knobs (tweakNote / duration / motion).
    switch (action) {
      case 'approve-spec':
        // Plan approved → charge (above) + run the paid keyframe job.
        captureServer(user.id, 'plan_approved', { projectId: id })
        await dispatchJob(id, 'generate', payload)
        return NextResponse.json({ ok: true, next: 'generating-images' })

      case 'regenerate-spec':
        // Free re-plan with optional chat guidance (payload.tweakNote).
        await dispatchJob(id, 'spec', payload)
        return NextResponse.json({ ok: true, next: 'parsing' })

      case 'approve-image':
        captureServer(user.id, 'keyframes_approved', { projectId: id })
        await dispatchJob(id, 'video-build', payload)
        return NextResponse.json({ ok: true, next: 'generating-video' })

      case 'regenerate-image':
        await dispatchJob(id, 'regenerate-image', payload)
        return NextResponse.json({ ok: true, next: 'generating-images' })

      default:
        return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 })
    }
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 })
  }
}
