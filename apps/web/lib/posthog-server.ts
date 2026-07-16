// Server-side PostHog capture via the HTTP API — no dependency, fire-and-forget,
// and a NO-OP when NEXT_PUBLIC_POSTHOG_KEY is unset (mirrors lib/posthog.ts).
//
// Instruments the core funnel server-side — signup → generate_started →
// plan_approved → keyframes_approved → site_published → credits_purchased →
// site_exported — which client-side autocapture can't reliably see.
const KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY
const HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST ?? 'https://us.i.posthog.com'

export function captureServer(
  distinctId: string,
  event: string,
  properties?: Record<string, unknown>,
): void {
  if (!KEY || !distinctId) return
  void fetch(`${HOST}/capture/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: KEY,
      event,
      distinct_id: distinctId,
      properties: { $lib: 'zlevel-server', ...properties },
    }),
    keepalive: true,
  }).catch(() => {})
}
