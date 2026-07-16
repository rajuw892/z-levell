/**
 * Re-run ONLY the video + build steps for an existing project, reusing its
 * already-approved Imagen keyframes. Used to retry Veo after fixing the
 * execFile/poll timeout mismatch.
 *
 *   pnpm dlx tsx rerun-veo.mts [projectId]
 */
import * as fs from 'fs'
import * as path from 'path'
import { runStep2_GenerateVideo, runStep3_BuildWebsite, readProject } from '@zlevel/pipeline'
import type { ProgressUpdate } from '@zlevel/types'

const REPO = path.resolve(process.cwd(), '../..')

function loadEnv() {
  for (const line of fs.readFileSync(path.join(REPO, '.env.local'), 'utf-8').split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/)
    if (m) process.env[m[1]] = m[2].trim()
  }
  const saPath = path.join(REPO, 'service-account.json')
  process.env.GOOGLE_APPLICATION_CREDENTIALS = saPath
  process.env.GOOGLE_CLOUD_PROJECT = JSON.parse(fs.readFileSync(saPath, 'utf-8')).project_id
  process.env.GOOGLE_CLOUD_LOCATION ||= 'us-central1'
  process.env.ZLEVEL_OUTPUT_DIR = path.join(REPO, 'perfume-output')
}
loadEnv()

const projectId = process.argv[2] || 'perfume-mpx7it07'
const t0 = Date.now()
const since = () => `${((Date.now() - t0) / 1000).toFixed(0)}s`
const log = (u: ProgressUpdate) =>
  console.log(`  [${String(u.progress).padStart(3)}%] ${u.status.padEnd(18)} ${u.currentPhase}`)

console.log(`\n══ Re-running Veo + build for ${projectId} ══\n`)

const before = await readProject(projectId)
console.log(`  reusing keyframes: ${before.assets?.keyframeStart?.filename}, ${before.assets?.keyframeEnd?.filename}`)
console.log(`  old video: ${((before.assets?.video?.size ?? 0) / 1024 / 1024).toFixed(1)}MB\n`)

console.log('▸ STEP 2 — Veo video (timeout now 14 min, poll budget 13 min)')
let p = await runStep2_GenerateVideo(projectId, log)
if (p.status === 'failed') { console.error('✗ video failed:', p.error); process.exit(1) }
console.log(`  ✓ video: ${((p.assets?.video?.size ?? 0) / 1024 / 1024).toFixed(1)}MB (${since()})`)

console.log('\n▸ STEP 3 — re-extract frames + rebuild site')
p = await runStep3_BuildWebsite(projectId, log)
if (p.status === 'failed') { console.error('✗ build failed:', p.error); process.exit(1) }

const fresh = await readProject(projectId)
console.log(`\n══ DONE in ${since()} ══`)
console.log(`  frames: ${fresh.assets?.frameCount} @ ${fresh.assets?.fps}fps`)
console.log(`  video:  ${((fresh.assets?.video?.size ?? 0) / 1024 / 1024).toFixed(1)}MB`)
console.log(`RERUN_DONE=${projectId}`)
