/** Re-parse the spec with the updated meta-prompt, inject into the existing
 *  project, and rebuild — to verify stats/testimonials/pricing are now
 *  brand-specific (data-driven) instead of hardcoded placeholders. */
import * as fs from 'fs'
import * as path from 'path'
import { parseUserInput } from '../../packages/prompt-engine/src/index'
import { runStep3_BuildWebsite, readProject } from '@zlevel/pipeline'
import type { ProjectInput, ProgressUpdate } from '@zlevel/types'

const REPO = path.resolve(process.cwd(), '../..')
for (const line of fs.readFileSync(path.join(REPO, '.env.local'), 'utf-8').split('\n')) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/); if (m) process.env[m[1]] = m[2].trim()
}
process.env.GOOGLE_APPLICATION_CREDENTIALS = path.join(REPO, 'service-account.json')
process.env.GOOGLE_CLOUD_PROJECT = JSON.parse(fs.readFileSync(path.join(REPO, 'service-account.json'), 'utf-8')).project_id
process.env.ZLEVEL_OUTPUT_DIR = path.join(REPO, 'perfume-output')

const projectId = process.argv[2] || 'perfume-mpx7it07'
const input: ProjectInput = {
  prompt: 'A luxury niche perfume house. The hero is a single sculptural glass flacon of deep amber-gold fragrance — oud, bergamot, dark rose — on black stone. Mysterious, nocturnal, expensive. A cinematic product-reveal site like a Tom Ford film.',
  industry: 'luxury fragrance', websiteGoal: 'product-reveal', tone: 'luxury', stylePresetId: 'noir',
}

console.log('▸ Re-parsing spec via Vertex (updated meta-prompt)…')
const spec = await parseUserInput(input)
console.log(`  brand: ${spec.brandName}`)
for (const s of spec.sections) {
  const extra = s.testimonials ? `testimonials=${s.testimonials.length}` : s.stats ? `stats=${s.stats.length}` : s.pricing ? `pricing=${s.pricing.length}` : s.items ? `items=${s.items.length}` : '—'
  console.log(`  · ${s.type.padEnd(22)} ${extra}`)
}
const tSection = spec.sections.find(s => s.type.startsWith('testimonials'))
if (tSection?.testimonials?.[0]) {
  const t = tSection.testimonials[0]
  console.log(`\n  TESTIMONIAL: "${t.quote}"\n   — ${t.name}, ${t.title}`)
}
const stSection = spec.sections.find(s => s.type.startsWith('stats'))
if (stSection?.stats) console.log(`  STATS: ${stSection.stats.map(s => s.value + s.suffix + ' ' + s.label).join('  |  ')}`)

// Inject the fresh spec into the existing project and rebuild from existing frames.
const projectPath = path.join(process.env.ZLEVEL_OUTPUT_DIR!, projectId, 'project.json')
const project = JSON.parse(fs.readFileSync(projectPath, 'utf-8'))
project.spec = spec
fs.writeFileSync(projectPath, JSON.stringify(project, null, 2))
console.log('\n▸ Rebuilding site with the new spec…')
const log = (u: ProgressUpdate) => console.log(`  [${String(u.progress).padStart(3)}%] ${u.currentPhase}`)
const p = await runStep3_BuildWebsite(projectId, log)
if (p.status === 'failed') { console.error('✗ build failed:', p.error); process.exit(1) }
console.log(`VERIFY_DONE=${projectId}`)
