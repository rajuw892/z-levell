import {
  runStep0_GenerateSpec,
  runStep1_GenerateImages,
  runStep2_GenerateVideo,
  runStep3_BuildWebsite,
  regenerateImages,
} from '@zlevel/pipeline'
import type { ProjectInput, ProgressUpdate } from '@zlevel/types'
import { createAdminSupabase } from '@/lib/supabase/server'
import { refundCredits, type CreditAction } from '@/lib/credits'
import { sendGenerationComplete } from '@/lib/email'
import * as fs from 'fs/promises'
import * as path from 'path'

export type JobType = 'spec' | 'generate' | 'video-build' | 'regenerate-image'

/**
 * Optional per-job knobs the user can set when kicking off a re-run.
 *   tweakNote: free-text "what to change" appended to the prompt
 *   duration : 4 / 8 / 12 seconds for video re-runs
 *   motion   : subtle / dynamic / dramatic camera+subject energy
 * All optional — omitted → pipeline defaults.
 */
export type JobPayload = {
  tweakNote?: string
  duration?: number
  motion?: 'subtle' | 'dynamic' | 'dramatic'
}

/**
 * Queue mode is opt-in via ZLEVEL_INLINE_WORKER=1.
 *
 *  - OFF (default): work runs inline via setImmediate — the original behavior,
 *    fine for a single long-lived dev server, and requires no DB migration.
 *  - ON: API routes enqueue durable rows in `public.jobs` and the in-process
 *    worker (started from instrumentation.ts) drains them. Jobs then survive
 *    process restarts and a crashed worker's in-flight job is re-claimed.
 *
 * Run a long-lived container with `next start` and ZLEVEL_INLINE_WORKER=1 after
 * applying supabase/migrations/20260603_jobs_queue.sql.
 */
const QUEUE_MODE = process.env.ZLEVEL_INLINE_WORKER === '1'

/**
 * What each job type was charged, so we can refund the exact amount on failure.
 * 'spec' is intentionally absent — the plan-preview step is free (Gemini only),
 * so a failed spec job refunds nothing.
 */
const REFUND_ACTION: Partial<Record<JobType, CreditAction>> = {
  'generate': 'generate',
  'video-build': 'regenerate-video',
  'regenerate-image': 'regenerate-image',
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

// ── Worker liveness (read by /api/health) ────────────────────────────────
// The drain loop bumps _workerLastTick each idle poll AND from the per-job
// heartbeat, so a long Veo job still counts as "alive". /api/health flags the
// worker unhealthy if this goes stale, which surfaces a wedged loop to external
// uptime monitors (Render doesn't HTTP-health-check `type: worker` services).
let _workerRunning = false
let _workerLastTick = 0
function markWorkerTick() { _workerLastTick = Date.now() }
export function getWorkerHealth(): { running: boolean; ageMs: number | null } {
  return { running: _workerRunning, ageMs: _workerLastTick ? Date.now() - _workerLastTick : null }
}

/**
 * Run the actual pipeline work for a project, faithfully reproducing what the
 * API routes used to do inline. Syncs progress to the projects row throughout.
 *
 * The pipeline steps catch their own errors and RETURN a project with
 * status:'failed' rather than throwing, so we check the returned status (the
 * old `.catch()`-based refund never fired because nothing was thrown). On
 * failure — thrown or returned — we mark the project failed, refund the charge,
 * and rethrow so the caller can record the job outcome.
 */
export async function executeProjectJob(
  projectId: string,
  type: JobType,
  payload?: JobPayload,
  refundKey?: string,
): Promise<void> {
  const admin = createAdminSupabase()
  const { data: project } = await admin.from('projects').select('*').eq('id', projectId).single()
  if (!project) throw new Error(`project ${projectId} not found`)

  const onProgress = async (u: ProgressUpdate) => {
    await admin.from('projects')
      .update({ status: u.status, progress: u.progress, current_phase: u.currentPhase })
      .eq('id', projectId)
  }

  try {
    if (type === 'spec') {
      // Free plan-preview step — generate the spec, pause at spec-ready.
      const r = await runStep0_GenerateSpec(projectId, project.input as ProjectInput, onProgress, { tweakNote: payload?.tweakNote })
      if (r.status === 'failed') throw new Error(r.error || 'plan generation failed')
      await admin.from('projects').update({
        status: r.status,
        progress: r.progress,
        current_phase: r.currentPhase,
        spec: r.spec as unknown as Record<string, unknown>,
        style_preset_id: r.stylePreset?.id ?? null,
      }).eq('id', projectId)
    } else if (type === 'generate' || type === 'regenerate-image') {
      const r = type === 'generate'
        ? await runStep1_GenerateImages(projectId, project.input as ProjectInput, onProgress)
        : await regenerateImages(projectId, onProgress, { tweakNote: payload?.tweakNote })
      if (r.status === 'failed') throw new Error(r.error || 'image generation failed')
      // Sync the final step-1 state to the DB. runStep1 writes images-ready +
      // spec + keyframes to project.json on disk but never to the DB via
      // onProgress, so without this the polling UI stays stuck at
      // 'generating-images'/15% and the approval screen has no keyframes.
      await admin.from('projects').update({
        status: r.status,
        progress: r.progress,
        current_phase: r.currentPhase,
        spec: r.spec as unknown as Record<string, unknown>,
        assets: r.assets as unknown as Record<string, unknown>,
        style_preset_id: r.stylePreset?.id ?? null,
      }).eq('id', projectId)
    } else if (type === 'video-build') {
      const v = await runStep2_GenerateVideo(projectId, onProgress, {
        duration: payload?.duration,
        motion: payload?.motion,
        tweakNote: payload?.tweakNote,
      })
      if (v.status === 'failed') throw new Error(v.error || 'video generation failed')
      const b = await runStep3_BuildWebsite(projectId, onProgress)
      if (b.status === 'failed') throw new Error(b.error || 'site build failed')

      // Final state sync: scratch project.json → DB (spec/assets/scene/code).
      const projectPath = path.join(process.env.ZLEVEL_OUTPUT_DIR || '/tmp/zlevel', projectId, 'project.json')
      let brandName: string | null = null
      try {
        const data = JSON.parse(await fs.readFile(projectPath, 'utf-8'))
        brandName = data?.spec?.brandName ?? null
        await admin.from('projects').update({
          status: 'complete',
          progress: 100,
          spec: data.spec,
          assets: data.assets,
          scene_config: data.sceneConfig,
          website_code: data.websiteCode,
        }).eq('id', projectId)
      } catch (e) {
        console.error(`[job:${projectId}] final state sync failed:`, e)
      }

      // Phase 6: notify the owner that the long Veo job finished — they
      // probably closed the tab.
      if (project.user_id) {
        admin.auth.admin.getUserById(project.user_id)
          .then(({ data }) => data.user?.email
            ? sendGenerationComplete(data.user.email, { projectId, brandName, url: project.published_url })
            : null)
          .catch(() => {})
      }
    }
  } catch (err) {
    console.error(`[job:${projectId}] ${type} failed:`, err)
    await admin.from('projects').update({ status: 'failed', error: String(err) }).eq('id', projectId)
    const refundAction = REFUND_ACTION[type]
    if (project.user_id && refundAction) {
      // refundKey (the queue passes `refund:job:<id>`) makes this idempotent, so
      // a retry — or failExhaustedJob — can't refund the same charge twice.
      // (No-op for 'spec', which is free and has no refund action.)
      await refundCredits(project.user_id, refundAction, projectId, refundKey)
        .catch((e) => console.error(`[job:${projectId}] refund failed:`, e))
    }
    throw err
  }
}

/**
 * Routes call this to start background work. Queue mode → insert a durable job
 * row (the worker picks it up). Otherwise → run inline, fire-and-forget.
 */
export async function dispatchJob(
  projectId: string,
  type: JobType,
  payload?: JobPayload,
): Promise<void> {
  if (QUEUE_MODE) {
    const admin = createAdminSupabase()
    const { error } = await admin.from('jobs').insert({ project_id: projectId, type, payload: payload ?? null })
    if (error) throw new Error(`enqueue failed: ${error.message}`)
  } else {
    setImmediate(() => {
      executeProjectJob(projectId, type, payload).catch((e) =>
        console.error(`[job:${projectId}] inline ${type} crashed:`, e))
    })
  }
}

interface JobRow {
  id: string
  project_id: string
  type: JobType
  attempts: number
  max_attempts: number
  payload: JobPayload | null
}

/**
 * Worker loop: claim and drain the durable queue one job at a time (generation
 * is heavy; serial keeps a small box sane). Runs in-process from
 * instrumentation.ts, or standalone. Stops cleanly on SIGTERM/SIGINT.
 */
export async function runWorkerLoop(
  opts: { workerId?: string; pollMs?: number } = {},
): Promise<void> {
  const workerId = opts.workerId ?? `worker-${process.pid}`
  const pollMs = opts.pollMs ?? 3000
  const admin = createAdminSupabase()

  let running = true
  const stop = () => { running = false }
  process.once('SIGTERM', stop)
  process.once('SIGINT', stop)

  console.log(`[worker ${workerId}] started — polling jobs every ${pollMs}ms`)
  _workerRunning = true
  while (running) {
    markWorkerTick()
    let job: JobRow | null = null
    try {
      const { data, error } = await admin.rpc('claim_job', { p_worker: workerId })
      if (error) throw error
      job = ((Array.isArray(data) ? data[0] : data) as JobRow | undefined) ?? null
    } catch (err) {
      console.error(`[worker ${workerId}] claim failed (is the jobs migration applied?):`, (err as Error).message)
      await sleep(pollMs * 2)
      continue
    }

    if (!job) { await sleep(pollMs); continue }

    try {
      if (job.attempts > job.max_attempts) {
        await failExhaustedJob(admin, job)
      } else {
        const jobId = job.id
        // Heartbeat the lock while the job runs. claim_job re-claims a 'running'
        // job whose locked_at is older than the stale window (default 1800s) —
        // without this, a healthy-but-slow Veo run (or a worker scaled > 1)
        // could be re-claimed and run a SECOND Veo generation on one charge.
        // Bumping locked_at keeps an alive worker's claim fresh; a truly dead
        // worker stops heartbeating and is correctly re-claimed for recovery.
        const heartbeat = setInterval(() => {
          markWorkerTick()
          void admin.from('jobs').update({ locked_at: new Date().toISOString() }).eq('id', jobId)
        }, 60_000)
        try {
          await executeProjectJob(job.project_id, job.type, job.payload ?? undefined, `refund:job:${jobId}`)
          await admin.from('jobs')
            .update({ status: 'done', updated_at: new Date().toISOString() })
            .eq('id', jobId)
        } finally {
          clearInterval(heartbeat)
        }
      }
    } catch (err) {
      // executeProjectJob already marked the project failed + refunded.
      await admin.from('jobs')
        .update({ status: 'failed', last_error: String(err), updated_at: new Date().toISOString() })
        .eq('id', job.id)
    }
  }
  _workerRunning = false
  console.log(`[worker ${workerId}] stopped`)
}

/** A job that keeps crashing past max_attempts: fail it terminally and refund once. */
async function failExhaustedJob(admin: ReturnType<typeof createAdminSupabase>, job: JobRow): Promise<void> {
  const { data: project } = await admin.from('projects').select('user_id').eq('id', job.project_id).single()
  await admin.from('projects').update({ status: 'failed', error: 'job exceeded retry limit' }).eq('id', job.project_id)
  const refundAction = REFUND_ACTION[job.type]
  if (project?.user_id && refundAction) {
    // Same key the per-attempt refund uses, so a job that already refunded in
    // executeProjectJob's catch isn't refunded again here.
    await refundCredits(project.user_id, refundAction, job.project_id, `refund:job:${job.id}`).catch(() => {})
  }
  await admin.from('jobs')
    .update({ status: 'failed', last_error: 'exceeded retry limit', updated_at: new Date().toISOString() })
    .eq('id', job.id)
}
