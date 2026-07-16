/**
 * Standalone runner — drives the REAL Z-Level pipeline end-to-end for a
 * luxury perfume brand, exactly as the production /api/generate → action flow
 * does, minus Supabase (storage sync/restore are best-effort and no-op here).
 *
 * Run from apps/web (so the Veo python bridge's cwd-relative path resolves):
 *   pnpm dlx tsx run-perfume.mts
 */
import * as fs from 'fs'
import * as path from 'path'
import {
  runStep1_GenerateImages,
  runStep2_GenerateVideo,
  runStep3_BuildWebsite,
  readProject,
} from '@zlevel/pipeline'
import type { ProjectInput, ProgressUpdate } from '@zlevel/types'

const REPO = path.resolve(process.cwd(), '../..')

/* ── Load env from .env.local (trimmed) + service account ── */
function loadEnv() {
  const envPath = path.join(REPO, '.env.local')
  for (const line of fs.readFileSync(envPath, 'utf-8').split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/)
    if (m) process.env[m[1]] = m[2].trim()
  }
  const saPath = path.join(REPO, 'service-account.json')
  process.env.GOOGLE_APPLICATION_CREDENTIALS = saPath
  // The .env.local project value is truncated/has a trailing tab — trust the SA file.
  const sa = JSON.parse(fs.readFileSync(saPath, 'utf-8'))
  process.env.GOOGLE_CLOUD_PROJECT = sa.project_id
  process.env.GOOGLE_CLOUD_LOCATION ||= 'us-central1'
  process.env.ZLEVEL_OUTPUT_DIR = path.join(REPO, 'perfume-output')
  console.log(`[env] project=${sa.project_id} location=${process.env.GOOGLE_CLOUD_LOCATION}`)
  console.log(`[env] output=${process.env.ZLEVEL_OUTPUT_DIR}`)
}
loadEnv()

const input: ProjectInput = {
  prompt:
    'A luxury niche perfume house. The hero is a single sculptural glass flacon of deep amber-gold fragrance — notes of oud, bergamot, and dark rose — resting on black stone. Mysterious, nocturnal, expensive: the scent worn at midnight. Make me a cinematic product-reveal site that feels like a Chanel or Tom Ford film.',
  industry: 'luxury fragrance',
  websiteGoal: 'product-reveal',
  tone: 'luxury',
  stylePresetId: 'noir',
  // Full AI run — Vertex Imagen 4 + Veo (falls back to Gemini key, then ffmpeg).
  imageModel: 'imagen-3',
  videoModel: 'veo-3.1-fast',
}

const t0 = Date.now()
const log = (u: ProgressUpdate) =>
  console.log(`  [${String(u.progress).padStart(3)}%] ${u.status.padEnd(18)} ${u.currentPhase}`)
const since = () => `${((Date.now() - t0) / 1000).toFixed(0)}s`

const projectId = `perfume-${Date.now().toString(36)}`
console.log(`\n══ Z-LEVEL perfume run — project ${projectId} ══\n`)

console.log('▸ STEP 1 — parse prompt + generate keyframes (Imagen)')
let project = await runStep1_GenerateImages(projectId, input, log)
if (project.status === 'failed') { console.error('✗ Step 1 failed:', project.error); process.exit(1) }
console.log(`  ✓ spec: "${project.spec?.brandName}" — ${project.spec?.headline} (${since()})`)
console.log(`  ✓ preset: ${project.stylePreset?.id}, sections: ${project.spec?.sections.map(s => s.type).join(', ')}`)
const ks = project.assets?.keyframeStart, ke = project.assets?.keyframeEnd
console.log(`  ✓ keyframes: start=${((ks?.size ?? 0) / 1024).toFixed(0)}KB end=${((ke?.size ?? 0) / 1024).toFixed(0)}KB`)

console.log('\n▸ STEP 2 — generate cinematic video (Veo)')
project = await runStep2_GenerateVideo(projectId, log)
if (project.status === 'failed') { console.error('✗ Step 2 failed:', project.error); process.exit(1) }
console.log(`  ✓ video: ${((project.assets?.video?.size ?? 0) / 1024 / 1024).toFixed(1)}MB (${since()})`)

console.log('\n▸ STEP 3 — extract frames + build scene + generate site + export')
project = await runStep3_BuildWebsite(projectId, log)
if (project.status === 'failed') { console.error('✗ Step 3 failed:', project.error); process.exit(1) }

const fresh = await readProject(projectId)
console.log(`\n══ DONE in ${since()} ══`)
console.log(`  status: ${fresh.status}`)
console.log(`  frames: ${fresh.assets?.frameCount} @ ${fresh.assets?.fps}fps`)
console.log(`  files:  ${fresh.websiteCode?.files.map(f => f.path).join(', ')}`)
console.log(`  export: ${fresh.exportPath}`)
console.log(`  site dir: ${path.join(process.env.ZLEVEL_OUTPUT_DIR!, projectId, 'site')}`)
console.log(`\nPROJECT_ID=${projectId}`)
