import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabase, createAdminSupabase } from '@/lib/supabase/server'
import { applySceneEditorValues, validateSceneEditorValues } from '@/lib/scene-editor'
import { snapshotCurrentVersion } from '@/lib/versions'
import { getStorage, scratchDir } from '@zlevel/pipeline'
import { generateMainJs, generateStyleCss } from '@zlevel/pipeline'
import type { SceneConfig } from '@zlevel/types'
import { checkRateLimit } from '@/lib/rate-limit'
import * as fs from 'fs/promises'
import * as path from 'path'

type FileBlob = { path: string; content: string; type: string }

function replaceSceneMarkup(html: string, scene: SceneConfig): string {
  // Keep every overlay mounted. Besides making generated markup consistent,
  // this lets the Studio change texture layers in its live iframe preview
  // before the creator commits the scene.
  const overlays = `<div class="ov-color"></div>\n    <div class="ov-vignette"></div>\n    <div class="ov-top"></div>\n    <div class="ov-bottom"></div>\n    <div class="ov-grain"></div>\n    <div class="ov-scanlines"></div>`
  const nextOverlay = `<div id="scene-overlay">\n    ${overlays}\n  </div>`
  const nextConfig = `window.SCENE_CONFIG={totalFrames:${scene.totalFrames},scrollMultiplier:${scene.scrollMultiplier},parallaxDepth:${scene.depthLayers.length > 1 ? 1 - scene.depthLayers[scene.depthLayers.length - 1].parallaxFactor : 0},accentColor:'`

  return html
    .replace(/<div id="scene-overlay">[\s\S]*?<\/div>\s*<canvas id="glow-canvas">/, `${nextOverlay}\n  <canvas id="glow-canvas">`)
    .replace(/window\.SCENE_CONFIG=\{totalFrames:\d+,scrollMultiplier:[\d.]+,(?:parallaxDepth:[\d.]+,)?accentColor:'/,
      nextConfig)
}

/**
 * Persist the 3D scene controls and rebuild only its runtime shell. Frames,
 * copy and all section-level edits stay untouched, so this is immediate and
 * does not spend image or video credits.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    const values = validateSceneEditorValues(await req.json().catch(() => null))
    if (!values) return NextResponse.json({ error: 'Invalid scene settings' }, { status: 400 })

    const supabase = await createServerSupabase()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })

    const limited = await checkRateLimit(user.id, 'edit')
    if (!limited.ok) return NextResponse.json({ error: limited.reason, code: 'RATE_LIMITED' }, { status: 429 })

    const admin = createAdminSupabase()
    const { data: project } = await admin
      .from('projects')
      .select('user_id, scene_config, style_preset_id, website_code')
      .eq('id', id)
      .single()
    if (!project || project.user_id !== user.id) return NextResponse.json({ error: 'Project not found' }, { status: 404 })
    if (!project.scene_config || !project.website_code) return NextResponse.json({ error: 'Build the site before editing its scene' }, { status: 400 })

    const scene = applySceneEditorValues(project.scene_config as SceneConfig, values)
    const files = (project.website_code as { files?: FileBlob[] }).files
    if (!files?.length) return NextResponse.json({ error: 'Website files are unavailable' }, { status: 400 })

    const styleIndex = files.findIndex(file => file.path === 'style.css')
    const htmlIndex = files.findIndex(file => file.path === 'index.html')
    const scriptIndex = files.findIndex(file => file.path === 'main.js')
    if (styleIndex < 0 || htmlIndex < 0 || scriptIndex < 0) return NextResponse.json({ error: 'Website files are incomplete' }, { status: 400 })

    const presetId = typeof project.style_preset_id === 'string' ? project.style_preset_id : ''
    const { getPreset } = await import('@zlevel/style-system')
    const preset = getPreset(presetId)
    const updatedFiles = [...files]
    updatedFiles[styleIndex] = { ...updatedFiles[styleIndex], content: generateStyleCss(preset, scene) }
    updatedFiles[htmlIndex] = { ...updatedFiles[htmlIndex], content: replaceSceneMarkup(updatedFiles[htmlIndex].content, scene) }
    // Refresh the tiny runtime alongside the scene shell. Existing projects
    // immediately gain the live-preview bridge and any runtime fixes too.
    updatedFiles[scriptIndex] = { ...updatedFiles[scriptIndex], content: generateMainJs() }

    await snapshotCurrentVersion(id, 'Scene controls updated')
    const { error } = await admin.from('projects').update({
      scene_config: scene,
      website_code: { files: updatedFiles },
    }).eq('id', id)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })

    // Keep the local scratch mirror in lockstep too: publish performs a final
    // scratch → Storage sync, so skipping this would resurrect stale settings.
    const siteDir = path.join(scratchDir(id), 'site')
    await Promise.all([
      fs.writeFile(path.join(siteDir, 'style.css'), updatedFiles[styleIndex].content, 'utf-8'),
      fs.writeFile(path.join(siteDir, 'index.html'), updatedFiles[htmlIndex].content, 'utf-8'),
      fs.writeFile(path.join(siteDir, 'main.js'), updatedFiles[scriptIndex].content, 'utf-8'),
    ])

    const storage = getStorage()
    await Promise.all([
      storage.write(id, 'site/style.css', updatedFiles[styleIndex].content),
      storage.write(id, 'site/index.html', updatedFiles[htmlIndex].content),
      storage.write(id, 'site/main.js', updatedFiles[scriptIndex].content),
    ])

    return NextResponse.json({ ok: true, scene })
  } catch (error) {
    console.error('[scene] update failed:', error)
    return NextResponse.json({ error: (error as Error).message || 'Could not update scene' }, { status: 500 })
  }
}
