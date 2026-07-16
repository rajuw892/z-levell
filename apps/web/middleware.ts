import { NextResponse, type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/middleware'
import { classifyHost } from '@/lib/host'
import { resolveCustomDomain } from '@/lib/domain-cache'

const PROTECTED_PREFIXES = ['/dashboard', '/studio', '/billing']
const AUTH_PAGES = new Set(['/login', '/signup', '/forgot-password'])

function rewriteToSite(request: NextRequest, slug: string) {
  const url = request.nextUrl.clone()
  if (!url.pathname.startsWith('/_sites/')) {
    const tail = url.pathname === '/' ? '' : url.pathname
    url.pathname = `/_sites/${slug}${tail}`
  }
  return NextResponse.rewrite(url)
}

export async function middleware(request: NextRequest) {
  const host = classifyHost(request.headers.get('host'))

  // Site host → serve the published project. The /_sites/[slug] route does
  // the DB lookup and storage fetch; the slug here is trusted only enough
  // to construct the rewrite path (the route checks is_public).
  if (host.type === 'site') {
    return rewriteToSite(request, host.slug)
  }

  // Custom-domain host → look up the slug from the projects table, cached
  // in-memory for ~1 min. If verified and public, treat exactly like a
  // site host. Otherwise fall through to the app (so an unverified domain
  // doesn't 500 — it just lands on whatever marketing surface answers at /).
  if (host.type === 'custom') {
    const slug = await resolveCustomDomain(host.hostname)
    if (slug) return rewriteToSite(request, slug)
    return NextResponse.next()
  }

  // App host. Only run the Supabase session refresh on routes that care —
  // unrelated static / API paths shouldn't pay the cookie-roundtrip cost.
  const pathname = request.nextUrl.pathname
  const needsAuth =
    PROTECTED_PREFIXES.some(p => pathname === p || pathname.startsWith(p + '/')) ||
    AUTH_PAGES.has(pathname)

  if (needsAuth) return await updateSession(request)
  return NextResponse.next()
}

export const config = {
  matcher: [
    // Match every request except Next internals and obvious static files.
    // The middleware itself decides what to do based on host + path.
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
}
