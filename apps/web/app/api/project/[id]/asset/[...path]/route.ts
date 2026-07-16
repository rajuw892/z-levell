import { NextRequest, NextResponse } from 'next/server'
import * as path from 'path'
import { getStorage, LocalStorage } from '@zlevel/pipeline'
import { canReadProject } from '@/lib/project-access'

const MIME_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; path: string[] }> }
) {
  try {
    const { id, path: segments } = await params
    const assetPath = segments.join('/')

    if (assetPath.includes('..')) {
      return NextResponse.json({ error: 'Invalid path' }, { status: 400 })
    }

    // Broken-access-control guard: never serve a private project's assets to a
    // non-owner. 404 (not 403) so we don't confirm a project id exists.
    if (!(await canReadProject(id))) {
      return NextResponse.json({ error: 'Asset not found' }, { status: 404 })
    }

    const storage = getStorage()

    // SupabaseStorage and any future remote backend: 302 to a signed URL.
    // The browser then fetches the binary directly from the CDN, skipping
    // the app server hop. LocalStorage serves the buffer inline below.
    if (!(storage instanceof LocalStorage)) {
      const url = await storage.url(id, assetPath, 3600)
      return NextResponse.redirect(url, 302)
    }

    const buffer = await storage.read(id, assetPath)
    const ext = path.extname(assetPath).toLowerCase()
    const mimeType = MIME_TYPES[ext] || 'application/octet-stream'

    return new NextResponse(buffer as unknown as BodyInit, {
      headers: {
        'Content-Type': mimeType,
        'Cache-Control': 'public, max-age=3600',
      },
    })
  } catch {
    return NextResponse.json({ error: 'Asset not found' }, { status: 404 })
  }
}
