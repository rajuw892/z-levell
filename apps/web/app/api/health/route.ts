import { NextResponse } from 'next/server'

// Lightweight liveness probe. Used as the web service's healthCheckPath (cheaper
// + more meaningful than rendering the marketing page) and as an external uptime
// probe for the worker container (which Render doesn't HTTP-health-check).
export const dynamic = 'force-dynamic'

export async function GET() {
  // Worker process: report unhealthy if the drain loop has gone silent, so an
  // external monitor (or an operator) can catch a wedged worker. The loop ticks
  // on every idle poll (~3s) and from the per-job heartbeat (~60s), so a healthy
  // worker — even mid-Veo — stays well under the threshold.
  if (process.env.ZLEVEL_INLINE_WORKER === '1') {
    const { getWorkerHealth } = await import('@/lib/jobs')
    const h = getWorkerHealth()
    const STALE_MS = 180_000
    const healthy = h.running && h.ageMs !== null && h.ageMs < STALE_MS
    return NextResponse.json(
      { ok: healthy, role: 'worker', ...h },
      { status: healthy ? 200 : 503 },
    )
  }

  return NextResponse.json({ ok: true, role: 'web' })
}
