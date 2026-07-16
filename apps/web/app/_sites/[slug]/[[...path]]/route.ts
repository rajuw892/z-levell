import { NextRequest, NextResponse } from 'next/server'
import * as path from 'path'
import { getStorage } from '@zlevel/pipeline'
import { createAdminSupabase } from '@/lib/supabase/server'
import { getEntitlements } from '@/lib/entitlements'

/**
 * Public site renderer (Phase 3).
 *
 * Middleware rewrites `https://{slug}.zlevel.app/foo` → `/_sites/{slug}/foo`
 * and this route fulfils it. The slug from the URL is untrusted; we look it
 * up in `projects` (case-insensitive) and only serve if `is_public = true`.
 *
 * Files come from Storage at `{projectId}/site/{path}`. Pipeline puts them
 * there at the end of build/edit; publish guarantees they're up to date.
 *
 * HTML is proxied (no base injection — relative paths resolve naturally
 * against the slug root). Binary assets are streamed inline with caching.
 */

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ slug: string; path?: string[] }> },
) {
  const { slug, path: segments } = await params
  const filePath = segments?.join('/') || 'index.html'

  if (filePath.includes('..')) {
    return new NextResponse('Bad path', { status: 400 })
  }

  const admin = createAdminSupabase()
  const { data: project } = await admin
    .from('projects')
    .select('id, is_public, published_url, user_id')
    .ilike('slug', slug)
    .maybeSingle()

  if (!project || !project.is_public) {
    return new NextResponse('Site not found', { status: 404 })
  }

  try {
    const buffer = await getStorage().read(project.id, `site/${filePath}`)
    const ext = path.extname(filePath).toLowerCase()
    const mimeType = MIME_TYPES[ext] || 'application/octet-stream'

    // Cache by volatility (s-maxage = CDN/edge TTL; the egress lever).
    //  · Frames/video/fonts: the heavy bytes, rarely change → cache hard at the
    //    edge so we generate once and stop re-paying egress. stale-while-revalidate
    //    means a republish refreshes lazily without a cache-miss stall.
    //  · CSS/JS: stable filenames but they CHANGE on every edit/republish, so a
    //    year-long 'immutable' would serve stale styling forever — keep short.
    //  · HTML: always revalidate so content/edits show immediately.
    const HEAVY_STATIC = new Set(['.webp', '.jpg', '.jpeg', '.png', '.svg', '.ico', '.mp4', '.webm', '.woff', '.woff2'])
    const cacheControl =
      ext === '.html'        ? 'public, max-age=0, s-maxage=60, stale-while-revalidate=600'
      : HEAVY_STATIC.has(ext) ? 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000'
      :                         'public, max-age=300, s-maxage=300, stale-while-revalidate=86400' // css/js/json

    // Phase 6: inject a tiny anonymous view-ping into every HTML page. No
    // cookies / IP / fingerprinting — the server only records ts + referrer +
    // CDN-provided country + a "mobile|desktop" UA bucket.
    let body: Buffer | string = buffer
    if (ext === '.html') {
      let html = buffer.toString('utf-8')

      // ── Per-site social meta (3.2) ──
      // Absolute URLs need the published host, known only at serve time. og:image
      // is the hero frame — served from this same origin and always present in the
      // bundle (frame-0001.jpg), so shared links unfurl with a rich card.
      const host = _req.headers.get('host') || `${slug}.${process.env.NEXT_PUBLIC_SITE_ZONE || 'zlevel.app'}`
      const origin = `https://${host}`
      const ogImage = `${origin}/frames/frame-0001.jpg`
      if (html.includes('</head>') && !html.includes('og:image')) {
        const headMeta = [
          `<meta property="og:image" content="${ogImage}">`,
          `<meta property="og:url" content="${origin}/">`,
          `<meta property="og:type" content="website">`,
          `<meta name="twitter:card" content="summary_large_image">`,
          `<meta name="twitter:image" content="${ogImage}">`,
          `<link rel="canonical" href="${origin}/">`,
        ].join('\n  ')
        html = html.replace('</head>', `  ${headMeta}\n</head>`)
      }

      // ── "Made with Z-Level" badge + dofollow backlink (3.1, gated in 5.2) ──
      // The core builder growth loop, injected at serve time so it rides the
      // hosted free site (not the exported code). Paid tiers (removeBranding)
      // drop it. Default to showing it if the plan lookup fails.
      let removeBranding = false
      try {
        const { data: prof } = await admin.from('profiles').select('plan').eq('id', project.user_id).maybeSingle()
        removeBranding = getEntitlements((prof as { plan?: string } | null)?.plan).removeBranding
      } catch { /* keep the badge on error */ }
      const zone = process.env.NEXT_PUBLIC_SITE_ZONE || 'zlevel.app'
      const badge = removeBranding ? '' : `<a href="https://${zone}/?ref=made-with-zlevel" target="_blank" rel="noopener" aria-label="Made with Z-Level" style="position:fixed;bottom:16px;right:16px;z-index:2147483647;display:inline-flex;align-items:center;gap:7px;padding:7px 13px;border-radius:9999px;background:rgba(10,10,12,0.72);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,0.14);color:#fff;font:600 12px/1 system-ui,-apple-system,sans-serif;text-decoration:none;box-shadow:0 4px 16px rgba(0,0,0,0.35)"><span style="width:7px;height:7px;border-radius:9999px;background:linear-gradient(135deg,#2e5bff,#00dbe9)"></span>Made with Z-Level</a>`

      // Relative-origin path: on a site host, middleware rewrites /api/view →
      // /_sites/{slug}/api/view (same origin, works on custom domains too).
      // The old /api/sites/{slug}/view path never survived that rewrite, so
      // subdomain views were silently lost. Body carries the page path and
      // document.referrer — the fetch's own Referer header is just the page.
      const ping = `<script>try{fetch('/api/view',{method:'POST',credentials:'omit',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({page:location.pathname,ref:document.referrer||''})}).catch(()=>{})}catch(_){}</script>`
      const tail = `${badge}\n${ping}\n`
      body = html.includes('</body>') ? html.replace('</body>', `${tail}</body>`) : html + tail
    }

    return new NextResponse(body as unknown as BodyInit, {
      headers: { 'Content-Type': mimeType, 'Cache-Control': cacheControl },
    })
  } catch {
    return new NextResponse('File not found', { status: 404 })
  }
}
