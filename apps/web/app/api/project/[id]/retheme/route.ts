import { NextRequest, NextResponse } from 'next/server'
import { generateStyleCss, getStorage, rethemeProject } from '@zlevel/pipeline'
import { createServerSupabase, createAdminSupabase } from '@/lib/supabase/server'
import { snapshotCurrentVersion } from '@/lib/versions'
import { checkRateLimit } from '@/lib/rate-limit'
import { getPreset } from '@zlevel/style-system'
import type { SceneConfig } from '@zlevel/types'
import * as fs from 'fs/promises'
import * as path from 'path'

/**
 * POST /api/project/[id]/retheme { presetId }
 * Rebuilds the static site under a new style preset, reusing the existing
 * frames + scene. No Veo, no Imagen → free and near-instant. Snapshots first
 * so it's undoable, then syncs the new files to the DB row.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    const { presetId } = await req.json()
    if (!presetId || typeof presetId !== 'string') {
      return NextResponse.json({ error: 'presetId required' }, { status: 400 })
    }

    const supabase = await createServerSupabase()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })

    const rl = await checkRateLimit(user.id, 'edit')
    if (!rl.ok) return NextResponse.json({ error: rl.reason, code: 'RATE_LIMITED' }, { status: 429, headers: { 'Retry-After': String(rl.retryAfter) } })

    const admin = createAdminSupabase()
    const { data: owned } = await admin.from('projects').select('user_id, scene_config').eq('id', id).single()
    if (!owned || owned.user_id !== user.id) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 })
    }

    await snapshotCurrentVersion(id, `Re-theme → ${presetId}`)
    const result = await rethemeProject(id, presetId)
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 })

    // The runtime scene is an independent creative decision. Re-theming must
    // not reset controls that were already tuned in the Scene panel.
    const savedScene = owned.scene_config as SceneConfig | null
    if (savedScene) {
      const css = generateStyleCss(getPreset(presetId), savedScene)
      const cssPath = path.join(process.env.ZLEVEL_OUTPUT_DIR || '/tmp/zlevel', id, 'site', 'style.css')
      await fs.writeFile(cssPath, css, 'utf-8')
      await getStorage().write(id, 'site/style.css', css)
    }

    // Sync the regenerated files to the DB so Code view + preview reflect it.
    try {
      const dir = path.join(process.env.ZLEVEL_OUTPUT_DIR || '/tmp/zlevel', id, 'site')
      const files = []
      for (const [p, t] of [['index.html', 'tsx'], ['style.css', 'css'], ['main.js', 'ts']] as const) {
        try { files.push({ path: p, content: await fs.readFile(path.join(dir, p), 'utf-8'), type: t }) } catch { /* */ }
      }
      if (files.length) {
        await admin.from('projects').update({ website_code: { files }, style_preset_id: presetId }).eq('id', id)
      }
    } catch (e) { console.error('[retheme] DB sync failed:', e) }

    return NextResponse.json({ ok: true })
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 })
  }
}
