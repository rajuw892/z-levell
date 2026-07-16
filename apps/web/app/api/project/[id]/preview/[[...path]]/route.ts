import { NextRequest, NextResponse } from 'next/server'
import * as path from 'path'
import { getStorage } from '@zlevel/pipeline'
import { canReadProject } from '@/lib/project-access'

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; path?: string[] }> }
) {
  try {
    const { id, path: segments } = await params
    const filePath = segments?.join('/') || 'index.html'

    if (filePath.includes('..')) {
      return NextResponse.json({ error: 'Invalid path' }, { status: 400 })
    }

    // Broken-access-control guard: a private project's site/frames are only
    // readable by its owner; published projects are world-readable.
    if (!(await canReadProject(id))) {
      return NextResponse.json({ error: 'File not found' }, { status: 404 })
    }

    // Site files live under `site/` in the project storage.
    const storage = getStorage()
    const buffer = await storage.read(id, `site/${filePath}`)
    const ext = path.extname(filePath).toLowerCase()
    const mimeType = MIME_TYPES[ext] || 'application/octet-stream'

    // For HTML, inject <base> so the iframe resolves relative asset paths
    // back through this same preview route. Always proxy HTML (can't 302 it).
    if (ext === '.html') {
      let html = buffer.toString('utf-8')
      const baseUrl = `/api/project/${id}/preview/`
      if (!html.includes('<base')) {
        html = html.replace('<head>', `<head>\n  <base href="${baseUrl}">`)
      }
      return new NextResponse(html, {
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-cache',
        },
      })
    }

    // Cache image frames so the editor preview doesn't re-fetch ~7MB of frames
    // on every refresh; keep html/css/js uncached so edits show immediately.
    const isImage = ['.jpg', '.jpeg', '.png', '.webp', '.svg', '.ico'].includes(ext)
    return new NextResponse(buffer as unknown as BodyInit, {
      headers: {
        'Content-Type': mimeType,
        'Cache-Control': isImage ? 'public, max-age=3600' : 'no-cache',
      },
    })
  } catch {
    return NextResponse.json({ error: 'File not found' }, { status: 404 })
  }
}
