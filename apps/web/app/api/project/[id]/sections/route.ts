import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabase, createAdminSupabase } from '@/lib/supabase/server'
import { snapshotCurrentVersion } from '@/lib/versions'
import { renderSectionHtml, SECTION_LIBRARY, type SectionTypeKey } from '@/lib/section-library'
import { getStorage, nanoid } from '@zlevel/pipeline'
import { checkRateLimit } from '@/lib/rate-limit'

type FileBlob = { path: string; content: string; type: string }

const VALID_TYPES = new Set<SectionTypeKey>(SECTION_LIBRARY.map(s => s.key))

/**
 * GET  → returns the section library catalog (for the "Add Section" modal).
 * POST → { type: SectionTypeKey } inserts the rendered section into index.html,
 *        snapshots the pre-edit state, writes back to DB + Storage.
 *
 * Position: right before the existing `<!-- ═══ CTA ═══ -->` block if any,
 * otherwise right before `</body>`. Keeps the closing CTA the last thing on
 * the page, which is what brand sites typically want.
 */
export async function GET() {
  return NextResponse.json({ library: SECTION_LIBRARY })
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const body = await req.json().catch(() => ({}))
  const type = body.type as SectionTypeKey | undefined
  if (!type || !VALID_TYPES.has(type)) {
    return NextResponse.json({ error: 'Unknown section type' }, { status: 400 })
  }

  const supabase = await createServerSupabase()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })

  const rl = await checkRateLimit(user.id, 'edit')
  if (!rl.ok) return NextResponse.json({ error: rl.reason, code: 'RATE_LIMITED' }, { status: 429, headers: { 'Retry-After': String(rl.retryAfter) } })

  const admin = createAdminSupabase()
  const { data: project } = await admin
    .from('projects')
    .select('id, user_id, website_code')
    .eq('id', id)
    .single()
  if (!project || project.user_id !== user.id) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  const files = (project.website_code as { files?: FileBlob[] } | null)?.files
  if (!files?.length) return NextResponse.json({ error: 'No website yet' }, { status: 400 })

  const htmlIdx = files.findIndex(f => f.path === 'index.html')
  if (htmlIdx === -1) return NextResponse.json({ error: 'index.html not found' }, { status: 400 })

  await snapshotCurrentVersion(id, `Add section: ${type}`)

  const { id: sectionId, html } = renderSectionHtml(type, nanoid(6).toLowerCase().replace(/[^a-z0-9]/g, ''))

  // Splice in. Look for the CTA marker first so new sections appear above
  // the closing CTA. Fall back to before </body> if there's no CTA.
  const current = files[htmlIdx].content
  let next: string
  const ctaMarker = current.match(/(\s*<!--\s*═{3,}\s*CTA[^\n]*-->)/i)
  if (ctaMarker) {
    next = current.replace(ctaMarker[1], `\n${html}\n${ctaMarker[1]}`)
  } else if (current.includes('</body>')) {
    next = current.replace('</body>', `${html}\n</body>`)
  } else {
    next = current + '\n' + html
  }

  const newFiles = [...files]
  newFiles[htmlIdx] = { ...files[htmlIdx], content: next }

  const { error } = await admin
    .from('projects')
    .update({ website_code: { files: newFiles } })
    .eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  try {
    await getStorage().write(id, 'site/index.html', next)
  } catch (e) {
    console.warn(`[sections:add] storage write failed for ${id}:`, e)
  }

  return NextResponse.json({ ok: true, sectionId, type })
}
