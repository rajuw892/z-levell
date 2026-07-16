import { NextRequest, NextResponse } from 'next/server'
import * as fs from 'fs/promises'
import * as path from 'path'
import { Readable, PassThrough } from 'stream'
import archiver from 'archiver'
import { createServerSupabase, createAdminSupabase } from '@/lib/supabase/server'
import { getStorage, scratchDir, generateNextjsProject, buildSceneComponents } from '@zlevel/pipeline'
import { getPreset } from '@zlevel/style-system'
import { captureServer } from '@/lib/posthog-server'
import { getEntitlements } from '@/lib/entitlements'
import { checkRateLimit } from '@/lib/rate-limit'
import type { ProjectSpec, StylePreset, GeneratedAssets, SceneConfig } from '@zlevel/types'

// Force Node runtime — archiver + dns aren't Edge-compatible.
export const runtime = 'nodejs'

/**
 * GET /api/project/[id]/export
 *   ?format=static  (default) — the existing pre-built static HTML zip
 *   ?format=nextjs           — fresh-zipped Next.js project, streamed
 *
 * The static format reads a pre-built zip off disk (cheap, instant).
 * The nextjs format regenerates the project on demand: pulls spec/assets
 * from DB, resolves the preset, rebuilds scene components, calls
 * generateNextjsProject, then streams a zip with the text files + the
 * project's video and frames.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    const format = req.nextUrl.searchParams.get('format') ?? 'static'

    const supabase = await createServerSupabase()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
    }
    const rl = await checkRateLimit(user.id, 'export')
    if (!rl.ok) {
      return NextResponse.json({ error: rl.reason, code: 'RATE_LIMITED' }, { status: 429, headers: { 'Retry-After': String(rl.retryAfter) } })
    }
    const admin = createAdminSupabase()
    const { data: project } = await admin
      .from('projects')
      .select('user_id, slug, spec, assets, scene_config, style_preset_id, status')
      .eq('id', id)
      .single()
    if (!project || project.user_id !== user.id) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 })
    }

    // Exporting code (static ZIP or Next.js) is a paid feature (Pro+).
    const { data: planRow } = await admin.from('profiles').select('plan').eq('id', user.id).maybeSingle()
    if (!getEntitlements((planRow as { plan?: string } | null)?.plan).canExport) {
      return NextResponse.json({ error: 'Exporting your code requires a Pro plan.', code: 'UPGRADE_REQUIRED' }, { status: 402 })
    }

    captureServer(user.id, 'site_exported', { projectId: id, format })

    if (format === 'nextjs') {
      return streamNextjsZip(id, project)
    }

    // Default: existing static zip on disk.
    return streamStaticZip(id)
  } catch (err) {
    console.error('export error:', err)
    return NextResponse.json({ error: 'Export not found' }, { status: 404 })
  }
}

async function streamStaticZip(id: string): Promise<NextResponse> {
  const exportDir = path.join(process.env.ZLEVEL_OUTPUT_DIR || '/tmp/zlevel', id, 'export')
  const files = await fs.readdir(exportDir)
  const zipFile = files.find(f => f.endsWith('.zip'))
  if (!zipFile) return NextResponse.json({ error: 'Export not ready' }, { status: 404 })
  const zipPath = path.join(exportDir, zipFile)
  const stat = await fs.stat(zipPath)
  const buf = await fs.readFile(zipPath)
  return new NextResponse(buf as unknown as BodyInit, {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${zipFile}"`,
      'Content-Length': String(stat.size),
    },
  })
}

async function streamNextjsZip(
  id: string,
  project: {
    spec: unknown
    assets: unknown
    scene_config: unknown
    style_preset_id: string | null
    slug: string | null
    status: string
  },
): Promise<Response> {
  if (project.status !== 'complete' && project.status !== 'editing') {
    return NextResponse.json({ error: 'Project is not ready to export' }, { status: 400 })
  }
  if (!project.spec || !project.assets || !project.scene_config) {
    return NextResponse.json({ error: 'Project is missing data — try regenerating' }, { status: 400 })
  }

  const spec = project.spec as ProjectSpec
  const assets = project.assets as GeneratedAssets
  const sceneConfig = project.scene_config as SceneConfig
  const preset: StylePreset = getPreset(project.style_preset_id ?? 'apex')
  const sceneFiles = buildSceneComponents(sceneConfig, preset)

  const { files, copyToPublic } = generateNextjsProject(spec, preset, assets, sceneFiles)

  const archive = archiver('zip', { zlib: { level: 6 } })
  const pass = new PassThrough()
  archive.pipe(pass)

  // Text files (configs, components, pages, CSS).
  for (const f of files) {
    archive.append(f.content, { name: f.path })
  }

  // Binary copies — pulled from local scratch first, falling back to Storage.
  // (In prod with STORAGE_DRIVER=supabase the scratch dir may be empty after a
  // restart; Storage is canonical.)
  const storage = getStorage()
  const scratch = scratchDir(id)
  for (const c of copyToPublic) {
    // `from` is relative to the project root (video/…, frames/…, site/…) —
    // the same layout in scratch and in Storage. The old basename-only lookup
    // matched neither, so exports silently shipped without their binaries.
    let data: Buffer | null = null
    try {
      data = await fs.readFile(path.join(scratch, c.from))
    } catch { /* fall through */ }
    if (!data) {
      try {
        data = await storage.read(id, c.from)
      } catch (err) {
        console.warn(`[export:nextjs:${id}] could not read ${c.from}:`, err)
        continue
      }
    }
    archive.append(data, { name: c.to })
  }

  archive.finalize()

  const slug = project.slug || id
  // Convert the Node PassThrough into a Web ReadableStream the App Router
  // can stream directly to the client without buffering everything in memory.
  const webStream = Readable.toWeb(pass) as unknown as ReadableStream

  return new Response(webStream, {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${slug}-nextjs.zip"`,
      'Cache-Control': 'no-store',
    },
  })
}
