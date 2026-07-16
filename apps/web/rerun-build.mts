/** Re-run ONLY step 3 (extract frames + scene + site) for an existing project. */
import * as fs from 'fs'
import * as path from 'path'
import { runStep3_BuildWebsite, readProject } from '@zlevel/pipeline'
import type { ProgressUpdate } from '@zlevel/types'

const REPO = path.resolve(process.cwd(), '../..')
for (const line of fs.readFileSync(path.join(REPO, '.env.local'), 'utf-8').split('\n')) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/); if (m) process.env[m[1]] = m[2].trim()
}
process.env.GOOGLE_APPLICATION_CREDENTIALS = path.join(REPO, 'service-account.json')
process.env.GOOGLE_CLOUD_PROJECT = JSON.parse(fs.readFileSync(path.join(REPO, 'service-account.json'), 'utf-8')).project_id
process.env.ZLEVEL_OUTPUT_DIR = path.join(REPO, 'perfume-output')

const projectId = process.argv[2] || 'perfume-mpx7it07'
const log = (u: ProgressUpdate) => console.log(`  [${String(u.progress).padStart(3)}%] ${u.status.padEnd(18)} ${u.currentPhase}`)
console.log(`\n══ Rebuild ${projectId} from real Veo video ══\n`)
const p = await runStep3_BuildWebsite(projectId, log)
if (p.status === 'failed') { console.error('✗ build failed:', p.error); process.exit(1) }
const fresh = await readProject(projectId)
console.log(`\n✓ frames: ${fresh.assets?.frameCount} @ ${fresh.assets?.fps}fps from ${((fresh.assets?.video?.size ?? 0)/1024/1024).toFixed(1)}MB video`)
console.log(`REBUILD_DONE=${projectId}`)
