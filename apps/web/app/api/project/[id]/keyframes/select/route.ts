import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabase, createAdminSupabase } from '@/lib/supabase/server'
import { checkRateLimit } from '@/lib/rate-limit'
import type { GeneratedAssets, KeyframePair } from '@zlevel/types'

/**
 * POST /api/project/[id]/keyframes/select { index: number }
 *
 * Phase 5.1 — select one of the N candidate keyframe pairs generated when
 * runStep1_GenerateImages emitted multiple variants. We just point
 * keyframeStart / keyframeEnd at the chosen pair; no regeneration, no
 * credits charged. The next time the user clicks Approve, Step 2 picks up
 * the new keyframeStart/End and Veo animates between them.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const body = await req.json().catch(() => ({}))
  const index = typeof body.index === 'number' ? body.index : -1

  const supabase = await createServerSupabase()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })

  const rl = await checkRateLimit(user.id, 'publish')
  if (!rl.ok) return NextResponse.json({ error: rl.reason, code: 'RATE_LIMITED' }, { status: 429, headers: { 'Retry-After': String(rl.retryAfter) } })

  const admin = createAdminSupabase()
  const { data: project } = await admin
    .from('projects')
    .select('user_id, assets, status')
    .eq('id', id)
    .single()
  if (!project || project.user_id !== user.id) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }
  if (project.status !== 'images-ready') {
    return NextResponse.json({ error: 'Project is not at the images-ready step' }, { status: 400 })
  }

  const assets = project.assets as GeneratedAssets | null
  const candidates = assets?.keyframeCandidates ?? []
  if (!candidates.length) {
    return NextResponse.json({ error: 'No candidates to select from' }, { status: 400 })
  }
  if (!Number.isInteger(index) || index < 0 || index >= candidates.length) {
    return NextResponse.json({ error: `Index must be 0–${candidates.length - 1}` }, { status: 400 })
  }

  const picked: KeyframePair = candidates[index]
  const next: GeneratedAssets = {
    ...assets!,
    keyframeStart: picked.start,
    keyframeEnd: picked.end,
    selectedCandidateIndex: index,
  }

  const { error } = await admin.from('projects').update({ assets: next }).eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ ok: true, selectedIndex: index })
}
