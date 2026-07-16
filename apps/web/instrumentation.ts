export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    await import('./sentry.server.config')

    // Durable-queue worker: on a long-lived server / container with
    // ZLEVEL_INLINE_WORKER=1 (and the jobs migration applied), drain generation
    // jobs in-process so they survive restarts. Off by default. Fire-and-forget:
    // the loop runs for the lifetime of the process.
    if (process.env.ZLEVEL_INLINE_WORKER === '1') {
      const { runWorkerLoop } = await import('./lib/jobs')
      // Supervise: runWorkerLoop resolves only on a clean stop signal
      // (SIGTERM/SIGINT). If it ever rejects (an unhandled error escapes the
      // loop's per-iteration try/catch), restart it after a short backoff so the
      // queue keeps draining instead of silently stalling until a redeploy.
      void (async () => {
        for (;;) {
          try {
            await runWorkerLoop({ workerId: `inline-${process.pid}` })
            break // clean stop — don't restart
          } catch (e) {
            console.error('[worker] loop crashed — restarting in 5s:', e)
            await new Promise((r) => setTimeout(r, 5000))
          }
        }
      })()
    }
  }
  if (process.env.NEXT_RUNTIME === 'edge') {
    await import('./sentry.edge.config')
  }
}
