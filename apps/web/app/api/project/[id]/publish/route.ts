import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabase, createAdminSupabase } from '@/lib/supabase/server'
import { syncProjectToStorage, getStorage } from '@zlevel/pipeline'
import { pickAvailableSlug } from '@/lib/slug'
import { siteUrlFor } from '@/lib/host'
import { captureServer } from '@/lib/posthog-server'
import { sendSitePublished } from '@/lib/email'
import { checkRateLimit } from '@/lib/rate-limit'

/**
 * Publish a project to its subdomain (Phase 3 rewrite).
 *
 * Before Phase 3 this route uploaded site files directly to a public
 * Supabase bucket and returned a long storage URL. Now:
 *
 *   1. Pipeline already syncs site files into Storage at the end of every
 *      build/edit (Phase 2B). We just ensure freshness with one more sync.
 *   2. Allocate a slug (kebab-case from brandName, suffix on collision)
 *      the first time the project is published; reuse it on republish.
 *   3. Flip `is_public = true`, store `published_url = https://{slug}.zone`.
 *
 * The /_sites/[slug]/[...path] route then renders each request by looking
 * the project up by slug and streaming files out of Storage. That gives us
 * one URL shape across dev/prod and lets Phase 6 inject analytics + a
 * future password-protect feature uniformly.
 */
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params

    const supabase = await createServerSupabase()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
    }

    const rl = await checkRateLimit(user.id, 'publish')
    if (!rl.ok) {
      return NextResponse.json({ error: rl.reason, code: 'RATE_LIMITED' }, { status: 429, headers: { 'Retry-After': String(rl.retryAfter) } })
    }

    const admin = createAdminSupabase()
    const { data: project } = await admin
      .from('projects')
      .select('id, user_id, status, slug, spec')
      .eq('id', id)
      .single()

    if (!project || project.user_id !== user.id) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 })
    }
    if (project.status !== 'complete' && project.status !== 'editing') {
      return NextResponse.json({ error: 'Project is not ready to publish' }, { status: 400 })
    }

    // Ensure the latest site files are in Storage. No-op for LocalStorage
    // (scratch IS the canonical store); a fast upsert pass for Supabase.
    try {
      await syncProjectToStorage(id)
    } catch (err) {
      console.warn(`[publish:${id}] sync had errors but proceeding:`, err)
    }

    // Zero-broken-builds gate: a published site whose canvas frames 404 is a
    // blank hero on a live URL. Verify every frame the scroll engine will
    // request actually exists in Storage before flipping the site public.
    const storage = getStorage()
    let html: string
    try {
      html = (await storage.read(id, 'site/index.html')).toString('utf-8')
    } catch {
      return NextResponse.json(
        { error: 'Site files are missing from storage — rebuild the site, then publish again.', code: 'ASSETS_MISSING' },
        { status: 409 },
      )
    }
    const totalFrames = Number(/totalFrames:\s*(\d+)/.exec(html)?.[1] ?? 0)
    if (totalFrames > 0) {
      const files = await storage.list(id, 'site/frames')
      const frameCount = files.filter(f => /frame-\d+\.webp$/.test(f)).length
      if (frameCount < totalFrames) {
        return NextResponse.json(
          {
            error: `Site assets are incomplete (${frameCount}/${totalFrames} scroll frames in storage). Retry publish; if it persists, rebuild the site.`,
            code: 'ASSETS_INCOMPLETE',
          },
          { status: 409 },
        )
      }
    }

    // First publish: allocate a slug. Republish: reuse the existing one.
    let slug = project.slug
    if (!slug) {
      const spec = (project.spec ?? {}) as { brandName?: string; headline?: string }
      const seed = spec.brandName || spec.headline || id
      slug = await pickAvailableSlug(seed, id)
    }

    const publishedUrl = siteUrlFor(slug)

    // Social cards need absolute URLs — patch the stored HTML now that the
    // final URL is known (idempotent: replaces on republish). Static exports
    // keep the relative tag for self-hosting.
    try {
      const ogImage = (await storage.exists(id, 'site/og.jpg'))
        ? `${publishedUrl}/og.jpg`
        : `${publishedUrl}/frames/frame-0001.webp`
      let patched = html
      patched = patched.includes('property="og:image"')
        ? patched.replace(/<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${ogImage}">`)
        : patched.replace('</head>', `  <meta property="og:image" content="${ogImage}">\n</head>`)
      patched = patched.includes('property="og:url"')
        ? patched.replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${publishedUrl}">`)
        : patched.replace('</head>', `  <meta property="og:url" content="${publishedUrl}">\n</head>`)
      if (!patched.includes('name="twitter:card"')) {
        patched = patched.replace('</head>', `  <meta name="twitter:card" content="summary_large_image">\n</head>`)
      }
      if (patched !== html) await storage.write(id, 'site/index.html', patched)
    } catch (err) {
      console.warn(`[publish:${id}] og patch failed (non-fatal):`, err)
    }

    const { error: updErr } = await admin
      .from('projects')
      .update({ slug, published_url: publishedUrl, is_public: true })
      .eq('id', id)
    if (updErr) {
      // 23505 = unique violation. Extremely unlikely given pickAvailableSlug,
      // but possible under racing publishes.
      if ((updErr as { code?: string }).code === '23505') {
        return NextResponse.json({ error: 'Slug conflict — try again' }, { status: 409 })
      }
      throw updErr
    }

    captureServer(user.id, 'site_published', { projectId: id, slug })
    // Celebrate + nudge sharing. Fire-and-forget — never block publish on email.
    if (user.email) {
      const brandName = (project.spec as { brandName?: string } | null)?.brandName ?? null
      void sendSitePublished(user.email, { url: publishedUrl, brandName }).catch(() => {})
    }
    return NextResponse.json({ ok: true, url: publishedUrl, slug })
  } catch (err) {
    console.error('Publish error:', err)
    return NextResponse.json({ error: (err as Error).message }, { status: 500 })
  }
}
