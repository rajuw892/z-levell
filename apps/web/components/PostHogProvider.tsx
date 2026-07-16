'use client'

import { Suspense, useEffect } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { initPostHog, track } from '@/lib/posthog'

/**
 * Mounted once at the root layout. Initialises PostHog (no-op when no key set)
 * and fires synthetic `$pageview` events on route changes — Next's App Router
 * doesn't trigger them automatically because navigations are client-side.
 *
 * useSearchParams() forces the consumer into Suspense per Next's rules; wrap
 * the page-view tracker in its own boundary so the rest of the layout never
 * blocks on it.
 */
export function PostHogProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => { initPostHog() }, [])
  return (
    <>
      <Suspense fallback={null}>
        <PageViewTracker />
      </Suspense>
      {children}
    </>
  )
}

function PageViewTracker() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  useEffect(() => {
    if (!pathname) return
    const url = pathname + (searchParams?.toString() ? `?${searchParams}` : '')
    track('$pageview', { $current_url: url })
  }, [pathname, searchParams])
  return null
}
