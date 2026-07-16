'use client'

import posthog from 'posthog-js'

/**
 * Tiny PostHog wrapper (Phase 6).
 *
 * One init per page load (the provider component handles that). Identify the
 * user as soon as we know their auth state. Every call here is a NO-OP when
 * NEXT_PUBLIC_POSTHOG_KEY isn't set — we don't want dev or self-hosted
 * deploys to noisily fail.
 */

let initialized = false

export function initPostHog() {
  if (initialized || typeof window === 'undefined') return
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY
  if (!key) return
  posthog.init(key, {
    api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST ?? 'https://us.i.posthog.com',
    person_profiles: 'identified_only',
    capture_pageview: true,
    capture_pageleave: true,
    autocapture: true,
    persistence: 'localStorage+cookie',
  })
  initialized = true
}

export function identifyUser(userId: string, email?: string | null) {
  if (!initialized) return
  posthog.identify(userId, email ? { email } : undefined)
}

export function track(event: string, props?: Record<string, unknown>) {
  if (!initialized) return
  posthog.capture(event, props)
}

export function resetUser() {
  if (!initialized) return
  posthog.reset()
}
