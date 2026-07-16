import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabase, createAdminSupabase } from '@/lib/supabase/server'
import { applySectionEdit, readSectionField, type EditField } from '@/lib/section-editor'
import { snapshotCurrentVersion } from '@/lib/versions'
import { getStorage } from '@zlevel/pipeline'
import { checkRateLimit } from '@/lib/rate-limit'

/**
 * Visual section editor endpoint (Phase 4C).
 *
 *   GET   → current values for headline / sub / label / cta (per section)
 *   PATCH → { edits: [{ field, value }, …] }, applied in order
 *
 * Edits run synchronously against the in-DB HTML. No LLM, no queue —
 * round-trip is whatever Supabase + Storage cost (~150ms typical), which
 * makes the UI feel sub-second.
 *
 * Each PATCH snapshots the pre-edit state (same path as chat edits) so the
 * version history dropdown shows the visual change too: "Visual edit:
 * features (headline)".
 */

type FileBlob = { path: string; content: string; type: string }

const FIELDS: EditField[] = ['headline', 'sub', 'label', 'cta']

async function loadOwned(id: string, userId: string) {
  const admin = createAdminSupabase()
  const { data } = await admin
    .from('projects')
    .select('id, user_id, website_code')
    .eq('id', id)
    .single()
  if (!data || data.user_id !== userId) return null
  return data as { id: string; user_id: string; website_code: { files?: FileBlob[] } | null }
}

function indexHtml(files: FileBlob[] | undefined): { idx: number; html: string } | null {
  if (!files?.length) return null
  const idx = files.findIndex(f => f.path === 'index.html')
  if (idx === -1) return null
  return { idx, html: files[idx].content }
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; sectionId: string }> },
) {
  const { id, sectionId } = await params
  const supabase = await createServerSupabase()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })

  const project = await loadOwned(id, user.id)
  if (!project) return NextResponse.json({ error: 'Project not found' }, { status: 404 })

  const html = indexHtml(project.website_code?.files)
  if (!html) return NextResponse.json({ error: 'No website yet' }, { status: 400 })

  const fields: Record<string, string | null> = {}
  for (const f of FIELDS) {
    fields[f] = readSectionField(html.html, sectionId, f)
  }
  return NextResponse.json({ sectionId, fields })
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; sectionId: string }> },
) {
  const { id, sectionId } = await params
  const supabase = await createServerSupabase()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })

  const rl = await checkRateLimit(user.id, 'edit')
  if (!rl.ok) return NextResponse.json({ error: rl.reason, code: 'RATE_LIMITED' }, { status: 429, headers: { 'Retry-After': String(rl.retryAfter) } })

  const body = await req.json().catch(() => ({}))
  const rawEdits = Array.isArray(body.edits) ? body.edits : []
  const edits = rawEdits
    .filter((e: unknown): e is { field: string; value: string } =>
      !!e && typeof (e as any).field === 'string' && typeof (e as any).value === 'string')
    .filter((e: { field: string }) => (FIELDS as string[]).includes(e.field))
  if (!edits.length) {
    return NextResponse.json({ error: 'No valid edits' }, { status: 400 })
  }

  const project = await loadOwned(id, user.id)
  if (!project) return NextResponse.json({ error: 'Project not found' }, { status: 404 })

  const indexed = indexHtml(project.website_code?.files)
  if (!indexed) return NextResponse.json({ error: 'No website yet' }, { status: 400 })

  // Snapshot before mutating. Same surface as chat-edit history.
  await snapshotCurrentVersion(
    id,
    `Visual edit: ${sectionId} (${edits.map((e: { field: string }) => e.field).join(', ')})`,
  )

  let html = indexed.html
  const applied: { field: string; before: string; after: string }[] = []
  const failed: { field: string; reason: string }[] = []
  for (const edit of edits) {
    const result = applySectionEdit(html, sectionId, edit.field as EditField, edit.value)
    if (result.ok) {
      html = result.html
      applied.push({ field: edit.field, before: result.before, after: result.after })
    } else {
      failed.push({ field: edit.field, reason: result.reason })
    }
  }

  if (!applied.length) {
    return NextResponse.json({ error: 'All edits failed', failed }, { status: 400 })
  }

  const files = project.website_code!.files!
  const newFiles = [...files]
  newFiles[indexed.idx] = { ...files[indexed.idx], content: html }

  const admin = createAdminSupabase()
  const { error } = await admin
    .from('projects')
    .update({ website_code: { files: newFiles } })
    .eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Push to storage so the iframe / published site picks it up immediately.
  try {
    await getStorage().write(id, 'site/index.html', html)
  } catch (e) {
    console.warn(`[sections] storage write failed for ${id}:`, e)
  }

  return NextResponse.json({ ok: true, applied, failed })
}
