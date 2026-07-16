import type {
  ProjectInput, Project, ProgressUpdate, GeneratedAssets, ChatMessage, GeneratedFile,
  ProjectSpec, StylePreset,
} from '@zlevel/types'
import { nanoid } from 'nanoid'
import * as fs from 'fs/promises'
import * as path from 'path'

import { parseUserInput, buildImagePrompt, buildVideoPrompt } from '@zlevel/prompt-engine'
import { getPreset, inferPreset, applySpecBranding } from '@zlevel/style-system'
import { generateKeyframes, generateKeyframePairs } from '@zlevel/image-gen'

// One keyframe pair per generation (start + end = 2 Imagen calls). Generating
// 4 candidate pairs (8 calls) routinely tripped Imagen's per-minute quota, so
// failed frames fell back to an identical gradient placeholder. At 1 pair the
// editor shows that single result (no picker) and the quota headroom is ample.
const DEFAULT_KEYFRAME_CANDIDATE_COUNT = 1
import { generateVideo } from '@zlevel/video-gen'
import { extractFrames } from '@zlevel/frame-extractor'
import { buildSceneConfig, buildSceneComponents } from '@zlevel/scene-builder'
import { generateSite, generateStyleCss, generateMainJs } from '@zlevel/site-generator'
import { createExportBundle } from '@zlevel/export-engine'

export { nanoid }
export { resolveModels, type ResolvedModels, type PlanTier, type Resolution } from './model-router'
export { getStorage, type Storage, LocalStorage, SupabaseStorage } from './storage'
export { syncProjectToStorage, restoreProjectFromStorage, scratchDir } from './storage/sync'
export { generateNextjsProject, generateStyleCss, generateMainJs, type NextjsExportPlan } from '@zlevel/site-generator'
export { buildSceneComponents } from '@zlevel/scene-builder'

import { syncProjectToStorage, restoreProjectFromStorage } from './storage/sync'

/**
 * Pick the base style preset, then overlay the spec's brand identity
 * (inspiration/LLM colors + fonts) so the generated site looks like what was
 * asked for. An attached inspiration screenshot is the strongest style
 * signal — its matched preset beats the homepage's default-selected chip.
 */
function resolveStylePreset(input: ProjectInput, spec: ProjectSpec): StylePreset {
  let base: StylePreset | null = null
  if (input.inspirationImageBase64 && spec.suggestedPresetId) {
    try { base = getPreset(spec.suggestedPresetId) } catch { base = null }
  }
  if (!base) base = input.stylePresetId ? getPreset(input.stylePresetId) : inferPreset(spec)
  return applySpecBranding(base, spec)
}

/* ═══════════════════════════════════════════════════════
   Helpers: read/write project.json
   ═══════════════════════════════════════════════════════ */
function projectDir(projectId: string): string {
  return path.join(process.env.ZLEVEL_OUTPUT_DIR || '/tmp/zlevel', projectId)
}

export async function readProject(projectId: string): Promise<Project> {
  const raw = await fs.readFile(path.join(projectDir(projectId), 'project.json'), 'utf-8')
  return JSON.parse(raw)
}

async function saveProject(project: Project): Promise<void> {
  const dir = projectDir(project.id)
  await fs.mkdir(dir, { recursive: true })
  await fs.writeFile(path.join(dir, 'project.json'), JSON.stringify(project, null, 2))
}

/* ═══════════════════════════════════════════════════════
   Step 0: Generate the spec (the editable "plan") → pause at spec-ready.
   Free (Gemini only), runs BEFORE any paid generation so the user reviews and
   approves the plan before spending on keyframes (see-it-before-you-pay).
   ═══════════════════════════════════════════════════════ */
export async function runStep0_GenerateSpec(
  projectId: string,
  input: ProjectInput,
  onProgress?: (u: ProgressUpdate) => void,
  opts?: { tweakNote?: string },
): Promise<Project> {
  const dir = projectDir(projectId)
  await fs.mkdir(dir, { recursive: true })

  // Reuse the project on a plan-regenerate; otherwise start fresh.
  let project: Project
  try {
    await restoreProjectFromStorage(projectId).catch(() => {})
    project = await readProject(projectId)
  } catch {
    project = {
      id: projectId, createdAt: new Date(), status: 'parsing', progress: 5,
      currentPhase: 'Analyzing your vision', input, spec: null, stylePreset: null,
      assets: null, sceneConfig: null, websiteCode: null, exportPath: null, error: null, chatHistory: [],
    }
  }

  const emit = (u: Partial<ProgressUpdate>) => {
    Object.assign(project, u)
    onProgress?.({ status: project.status, progress: project.progress, currentPhase: project.currentPhase, detail: project.currentPhase })
  }

  try {
    emit({ status: 'parsing', progress: 6, currentPhase: opts?.tweakNote ? 'Revising the plan' : 'Analyzing your vision' })
    await saveProject(project)

    // A plan-regenerate carries a tweak — fold it into the prompt so the LLM revises.
    const effectiveInput: ProjectInput = opts?.tweakNote
      ? { ...input, prompt: `${input.prompt}\n\nRevision requested: ${opts.tweakNote}` }
      : input
    const spec = await parseUserInput(effectiveInput)
    project.spec = spec
    project.stylePreset = resolveStylePreset(input, spec)
    project.input = input

    // ── PAUSE: wait for the user to approve the plan ──
    emit({ status: 'spec-ready', progress: 12, currentPhase: 'Plan ready — review and approve' })
    await saveProject(project)
    await syncSafely(projectId, 'step0')
    return project
  } catch (err) {
    project.status = 'failed'
    project.error = (err as Error).message
    console.error('[pipeline] Step 0 failed:', err)
    await saveProject(project)
    return project
  }
}

/* ═══════════════════════════════════════════════════════
   Step 1: Generate keyframes from the approved spec → pause at images-ready.
   Called when the user approves the plan. Reuses the reviewed spec (runStep0);
   generates one only if missing (legacy direct path).
   ═══════════════════════════════════════════════════════ */
export async function runStep1_GenerateImages(
  projectId: string,
  input: ProjectInput,
  onProgress?: (u: ProgressUpdate) => void,
): Promise<Project> {
  const dir = projectDir(projectId)
  await fs.mkdir(dir, { recursive: true })

  // Restore + reuse the project the plan-preview step created (with the reviewed
  // spec) so keyframes honor the approved plan; fall back fresh for the legacy path.
  await restoreProjectFromStorage(projectId).catch(() => {})
  let project: Project
  try {
    project = await readProject(projectId)
    input = project.input ?? input
  } catch {
    project = {
      id: projectId,
      createdAt: new Date(),
      status: 'parsing',
      progress: 5,
      currentPhase: 'Analyzing your vision',
      input,
      spec: null,
      stylePreset: null,
      assets: null,
      sceneConfig: null,
      websiteCode: null,
      exportPath: null,
      error: null,
      chatHistory: [],
    }
  }

  const emit = (u: Partial<ProgressUpdate>) => {
    Object.assign(project, u)
    onProgress?.({
      status: project.status,
      progress: project.progress,
      currentPhase: project.currentPhase,
      detail: project.currentPhase,
    })
  }

  try {
    await saveProject(project)

    // Parse the prompt only if no spec exists yet (the plan-preview step makes
    // it). Reusing it means the keyframes + site honor the approved/edited plan.
    if (!project.spec) {
      const spec = await parseUserInput(input)
      project.spec = spec
      project.stylePreset = resolveStylePreset(input, spec)
      emit({ progress: 12, currentPhase: 'Vision analyzed' })
      await saveProject(project)
    }
    if (!project.stylePreset) {
      project.stylePreset = resolveStylePreset(input, project.spec)
    }
    if (!project.spec || !project.stylePreset) throw new Error('spec or preset missing')

    // Generate keyframe images
    emit({ status: 'generating-images', progress: 15, currentPhase: 'Generating cinematic keyframes' })
    await saveProject(project)

    const hasProductImage = !!input.productImageBase64
    const startPrompt = buildImagePrompt(project.spec, project.stylePreset, 'start', hasProductImage)
    const endPrompt = buildImagePrompt(project.spec, project.stylePreset, 'end', hasProductImage)
    const pairs = await generateKeyframePairs(startPrompt, endPrompt, dir, DEFAULT_KEYFRAME_CANDIDATE_COUNT, {
      productImageBase64: input.productImageBase64,
      productImageMimeType: input.productImageMimeType,
      imageModel: input.imageModel,
      imageSize: input.imageSize,
    })

    // Phase 5.1: keep ALL candidate pairs available so the editor can show
    // a picker. keyframeStart / keyframeEnd mirror the currently-selected
    // pair (index 0 by default — first one wins until the user picks).
    project.assets = {
      keyframeStart: pairs[0].start,
      keyframeEnd: pairs[0].end,
      keyframeCandidates: pairs,
      selectedCandidateIndex: 0,
      video: { filename: '', path: '', url: '', mimeType: '', size: 0 },
      frames: [],
      frameCount: 0,
      fps: 0,
      duration: 0,
    }

    // ── PAUSE: wait for user approval ──
    // Emit via onProgress (not just saveProject) so 'images-ready' lands on the
    // projects row through the same path that wrote 15%. jobs.ts then persists
    // spec/assets after we return; without this live emit, a stale or skipped
    // post-return sync would leave the DB pinned at generating-images/15%.
    emit({
      status: 'images-ready',
      progress: 30,
      currentPhase: pairs.length > 1
        ? `${pairs.length} variants ready — pick one, then approve or regenerate`
        : 'Keyframes ready — approve or regenerate',
    })
    await saveProject(project)
    await syncSafely(projectId, 'step1')

    return project
  } catch (err) {
    project.status = 'failed'
    project.error = (err as Error).message
    console.error('[pipeline] Step 1 failed:', err)
    await saveProject(project)
    return project
  }
}

/**
 * Sync scratch to storage. Errors are logged but never thrown — losing
 * durability is bad, but losing the user's pipeline run mid-flight is worse.
 * A subsequent step's restore will pick up whatever is in storage so far.
 *
 * TODO: surface sync failures via a `needs_resync` flag on the project row
 * so an admin job can retry.
 */
async function syncSafely(projectId: string, phase: string): Promise<void> {
  try {
    const { uploaded } = await syncProjectToStorage(projectId)
    if (uploaded > 0) console.log(`[pipeline] ${phase}: synced ${uploaded} files to storage`)
  } catch (err) {
    console.error(`[pipeline] ${phase}: storage sync failed — continuing:`, err)
  }
}

/* ═══════════════════════════════════════════════════════
   Step 1b: Regenerate images (user didn't like them)
   ═══════════════════════════════════════════════════════ */
export async function regenerateImages(
  projectId: string,
  onProgress?: (u: ProgressUpdate) => void,
  opts?: { tweakNote?: string },
): Promise<Project> {
  await restoreProjectFromStorage(projectId).catch(err =>
    console.error('[pipeline] regenerateImages: restore failed:', err),
  )
  const project = await readProject(projectId)
  const dir = projectDir(projectId)

  if (!project.spec || !project.stylePreset) {
    project.status = 'failed'
    project.error = 'Cannot regenerate — spec not ready'
    await saveProject(project)
    return project
  }

  try {
    project.status = 'generating-images'
    project.progress = 15
    project.currentPhase = opts?.tweakNote
      ? `Regenerating with tweak: "${opts.tweakNote.slice(0, 60)}"`
      : 'Regenerating cinematic keyframes'
    await saveProject(project)
    onProgress?.({ status: 'generating-images', progress: 15, currentPhase: project.currentPhase, detail: '' })

    const hasProductImage = !!project.input.productImageBase64
    const startPrompt = buildImagePrompt(project.spec, project.stylePreset, 'start', hasProductImage, opts?.tweakNote)
    const endPrompt = buildImagePrompt(project.spec, project.stylePreset, 'end', hasProductImage, opts?.tweakNote)
    const pairs = await generateKeyframePairs(startPrompt, endPrompt, dir, DEFAULT_KEYFRAME_CANDIDATE_COUNT, {
      productImageBase64: project.input.productImageBase64,
      productImageMimeType: project.input.productImageMimeType,
      imageModel: project.input.imageModel,
      imageSize: project.input.imageSize,
    })

    project.assets = {
      keyframeStart: pairs[0].start,
      keyframeEnd: pairs[0].end,
      keyframeCandidates: pairs,
      selectedCandidateIndex: 0,
      video: { filename: '', path: '', url: '', mimeType: '', size: 0 },
      frames: [],
      frameCount: 0,
      fps: 0,
      duration: 0,
    }

    project.status = 'images-ready'
    project.progress = 30
    project.currentPhase = pairs.length > 1
      ? `${pairs.length} new variants — pick one, then approve or regenerate`
      : 'New keyframes ready — approve or regenerate'
    await saveProject(project)
    // Mirror the live status to the projects row right away (see runStep1 note).
    onProgress?.({ status: project.status, progress: project.progress, currentPhase: project.currentPhase, detail: '' })
    await syncSafely(projectId, 'regenerate-images')

    return project
  } catch (err) {
    project.status = 'failed'
    project.error = (err as Error).message
    await saveProject(project)
    return project
  }
}

/* ═══════════════════════════════════════════════════════
   Step 2: Generate video from approved images → pause at video-ready
   Called when user approves the images.
   ═══════════════════════════════════════════════════════ */
export async function runStep2_GenerateVideo(
  projectId: string,
  onProgress?: (u: ProgressUpdate) => void,
  opts?: { duration?: number; motion?: 'subtle' | 'dynamic' | 'dramatic'; tweakNote?: string },
): Promise<Project> {
  await restoreProjectFromStorage(projectId).catch(err =>
    console.error('[pipeline] runStep2: restore failed:', err),
  )
  const project = await readProject(projectId)
  const dir = projectDir(projectId)

  if (!project.spec || !project.stylePreset || !project.assets) {
    project.status = 'failed'
    project.error = 'Cannot generate video — images not ready'
    await saveProject(project)
    return project
  }

  try {
    project.status = 'generating-video'
    project.progress = 35
    project.currentPhase = 'Creating cinematic video'
    await saveProject(project)
    onProgress?.({ status: 'generating-video', progress: 35, currentPhase: project.currentPhase, detail: '' })

    const duration = opts?.duration ?? 8
    const motion = opts?.motion ?? 'dynamic'
    const videoPrompt = buildVideoPrompt(project.spec, project.stylePreset, {
      duration, motion, tweakNote: opts?.tweakNote,
    })
    const video = await generateVideo(
      videoPrompt,
      project.assets.keyframeStart.path,
      project.assets.keyframeEnd.path,
      dir,
      duration,
      project.input.videoModel,
      project.input.videoResolution ?? '1080p'
    )

    project.assets = { ...project.assets, video }

    // No pause — video flows straight to build
    project.progress = 55
    project.currentPhase = 'Video generated'
    await saveProject(project)
    await syncSafely(projectId, 'step2')

    return project
  } catch (err) {
    project.status = 'failed'
    project.error = (err as Error).message
    await saveProject(project)
    return project
  }
}

/* ═══════════════════════════════════════════════════════
   Step 2b: Regenerate video
   ═══════════════════════════════════════════════════════ */
export async function regenerateVideo(
  projectId: string,
  onProgress?: (u: ProgressUpdate) => void,
  opts?: { duration?: number; motion?: 'subtle' | 'dynamic' | 'dramatic'; tweakNote?: string },
): Promise<Project> {
  // Just re-run step 2 with the new options.
  return runStep2_GenerateVideo(projectId, onProgress, opts)
}

/* ═══════════════════════════════════════════════════════
   Step 3: Extract frames + build website + export
   Called when user approves the video.
   ═══════════════════════════════════════════════════════ */
export async function runStep3_BuildWebsite(
  projectId: string,
  onProgress?: (u: ProgressUpdate) => void,
): Promise<Project> {
  await restoreProjectFromStorage(projectId).catch(err =>
    console.error('[pipeline] runStep3: restore failed:', err),
  )
  const project = await readProject(projectId)
  const dir = projectDir(projectId)

  if (!project.spec || !project.stylePreset || !project.assets?.video?.path) {
    project.status = 'failed'
    project.error = 'Cannot build — video not ready'
    await saveProject(project)
    return project
  }

  const emit = (u: Partial<ProgressUpdate>) => {
    Object.assign(project, u)
    onProgress?.({ status: project.status, progress: project.progress, currentPhase: project.currentPhase, detail: '' })
  }

  try {
    // Extract frames
    emit({ status: 'extracting-frames', progress: 60, currentPhase: 'Extracting scroll frames' })
    await saveProject(project)

    // Native 24fps from the (24fps) Veo clip → ~192 real frames, not 64. The
    // progressive/adaptive loader (generated main.js) boots on a coarse subset
    // and streams the rest, so the larger set means smoother scrub, not a
    // slower first paint.
    const extraction = await extractFrames(project.assets.video.path, dir, {
      fps: 24, quality: 2, width: 1920, height: 1080,
    })

    const assets: GeneratedAssets = {
      ...project.assets,
      frames: extraction.frames,
      frameCount: extraction.frameCount,
      fps: 24,
      duration: extraction.duration,
    }
    project.assets = assets
    emit({ progress: 70, currentPhase: `${extraction.frameCount} frames extracted` })
    await saveProject(project)

    // Build scene
    emit({ status: 'building-scene', progress: 75, currentPhase: 'Building 3D scene engine' })
    await saveProject(project)

    const sceneConfig = buildSceneConfig(extraction.frames, extraction.scrollMap, project.stylePreset!, project.spec!)
    const sceneFiles = buildSceneComponents(sceneConfig, project.stylePreset!)
    project.sceneConfig = sceneConfig
    await saveProject(project)

    // Generate website
    emit({ status: 'generating-site', progress: 85, currentPhase: 'Generating website code' })
    await saveProject(project)

    const website = await generateSite(project.spec!, project.stylePreset!, sceneConfig, assets, sceneFiles, dir)
    project.websiteCode = website
    await saveProject(project)

    // Social preview card — 1200×630 from the establishing frame. index.html
    // references it relatively; the publish route rewrites it to an absolute
    // URL (og:image must be absolute for scrapers). JPEG, not WebP — Facebook
    // and LinkedIn scrapers still don't reliably render WebP og images.
    try {
      const sharp = (await import('sharp')).default
      await sharp(extraction.frames[0].path)
        .resize(1200, 630, { fit: 'cover' })
        .jpeg({ quality: 85 })
        .toFile(path.join(dir, 'site', 'og.jpg'))
    } catch (err) {
      console.warn('[pipeline] og image generation failed (non-fatal):', (err as Error).message)
    }

    // Depth maps for the WebGL depth-parallax renderer (Phase C) — estimated
    // from the first/last video frames (what the scrub actually shows, not the
    // keyframes, which Veo may reframe slightly). The renderer probes for
    // these files and degrades to flat parallax if absent — never blocking.
    emit({ progress: 92, currentPhase: 'Estimating scene depth' })
    try {
      const { generateDepthMap } = await import('@zlevel/depth-gen')
      const first = extraction.frames[0]?.path
      const last = extraction.frames[extraction.frames.length - 1]?.path
      if (first && last) {
        const [ds, de] = await Promise.all([
          generateDepthMap(first, path.join(dir, 'site', 'depth-start.webp')),
          generateDepthMap(last, path.join(dir, 'site', 'depth-end.webp')),
        ])
        if (ds && de) console.log(`[pipeline] depth maps ready (${ds.source})`)
      }
    } catch (err) {
      console.warn('[pipeline] depth estimation failed (non-fatal):', (err as Error).message)
    }

    // Export bundle
    emit({ status: 'exporting', progress: 95, currentPhase: 'Bundling for download' })
    await saveProject(project)

    const { zipPath, sizeBytes } = await createExportBundle(project.id, dir, website, assets)
    project.exportPath = zipPath

    // Complete
    project.status = 'complete'
    project.progress = 100
    project.currentPhase = `Website ready (${(sizeBytes / 1024 / 1024).toFixed(1)}MB)`
    await saveProject(project)
    await syncSafely(projectId, 'step3')

    return project
  } catch (err) {
    project.status = 'failed'
    project.error = (err as Error).message
    await saveProject(project)
    return project
  }
}

/* ═══════════════════════════════════════════════════════
   Prompt enhancer — expand a short idea into a vivid brief
   ═══════════════════════════════════════════════════════ */
export async function enhancePrompt(prompt: string): Promise<string> {
  const hasVertex = process.env.GOOGLE_CLOUD_PROJECT && process.env.GOOGLE_APPLICATION_CREDENTIALS
  if (!hasVertex || !prompt.trim()) return prompt
  try {
    const { getAccessToken, getProjectId, getLocation } = await import('./vertex-auth')
    const token = await getAccessToken(); const proj = getProjectId(); const loc = getLocation()
    const url = `https://${loc}-aiplatform.googleapis.com/v1/projects/${proj}/locations/${loc}/publishers/google/models/gemini-2.5-flash:generateContent`
    const sys = `You turn a short website idea into ONE vivid, cinematic creative brief for an engine that generates a scroll-driven 3D website with a Veo hero video. In 2–4 sentences, make it concrete: invent a tasteful brand name if none is given, describe the visual mood + lighting, the hero subject and a camera move (dolly/orbit/crane/rack-focus), and which sections to include (e.g. features, stats, pricing, testimonial). Evocative but specific. Output ONLY the brief — no preamble, no markdown.`
    const res = await fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], systemInstruction: { role: 'user', parts: [{ text: sys }] }, generationConfig: { temperature: 0.8 } }),
    })
    const data = await res.json()
    const text = (data.candidates?.[0]?.content?.parts?.[0]?.text || '').trim()
    return text.length > prompt.length ? text : prompt
  } catch (err) {
    console.error('[pipeline] enhancePrompt failed:', err)
    return prompt
  }
}

/* ═══════════════════════════════════════════════════════
   Instant re-theme — rebuild the static site under a new style
   preset, reusing the existing frames/scene (no Veo, no Imagen).
   ═══════════════════════════════════════════════════════ */
export async function rethemeProject(projectId: string, presetId: string): Promise<{ ok: boolean; error?: string }> {
  await restoreProjectFromStorage(projectId).catch(() => {})
  let preset
  try { preset = getPreset(presetId) } catch { return { ok: false, error: `Unknown style: ${presetId}` } }
  let storedProject: Project | null = null
  try { storedProject = await readProject(projectId) } catch { /* use preset defaults for legacy projects */ }

  // Operate on the on-disk site/ files — that's exactly what the preview serves,
  // so this preserves the user's current content + section edits. Style-only:
  // regenerate style.css and patch the <head> (fonts, accent). No Veo/Imagen.
  const siteDir = path.join(projectDir(projectId), 'site')
  let html: string
  try { html = await fs.readFile(path.join(siteDir, 'index.html'), 'utf-8') }
  catch { return { ok: false, error: 'Project must be fully built before re-theming.' } }

  const newCss = generateStyleCss(preset, storedProject?.sceneConfig ?? undefined)
  const enc = (s: string) => s.replace(/\s+/g, '+')
  const fontUrl = `https://fonts.googleapis.com/css2?family=${enc(preset.typography.displayFont)}:wght@300;400;500;600;700;800&family=${enc(preset.typography.bodyFont)}:wght@300;400;500;600;700&family=Marcellus&display=swap`
  const tailwindCfg = `<script>tailwind.config={theme:{extend:{fontFamily:{display:['${preset.typography.displayFont}','serif'],body:['${preset.typography.bodyFont}','sans-serif']}}}}</script>`
  html = html
    .replace(/<link href="https:\/\/fonts\.googleapis\.com\/css2[^"]*" rel="stylesheet">/, `<link href="${fontUrl}" rel="stylesheet">`)
    .replace(/<script>tailwind\.config=[\s\S]*?<\/script>/, tailwindCfg)
    .replace(/accentColor:'[^']*'/, `accentColor:'${preset.palette.accent}'`)
    .replace(/presetId:'[^']*'/, `presetId:'${preset.id}'`)

  await fs.writeFile(path.join(siteDir, 'index.html'), html, 'utf-8')
  await fs.writeFile(path.join(siteDir, 'style.css'), newCss, 'utf-8')

  // Keep project.json's websiteCode in sync with disk.
  try {
    const project = storedProject ?? await readProject(projectId)
    project.stylePreset = preset
    project.currentPhase = `Re-themed to ${preset.name}`
    if (project.websiteCode?.files) {
      project.websiteCode.files = project.websiteCode.files.map(f =>
        f.path === 'index.html' ? { ...f, content: html } : f.path === 'style.css' ? { ...f, content: newCss } : f)
    }
    await saveProject(project)
  } catch { /* disk is the source of truth; project.json is best-effort */ }
  await syncSafely(projectId, 'retheme')
  return { ok: true }
}

/* ═══════════════════════════════════════════════════════
   Step 4: Edit website via chat (Lovable-style)
   User sends a message, LLM modifies the generated code.
   ═══════════════════════════════════════════════════════ */

/* ═══════════════════════════════════════════════════════
   Section-level editing — like Lovable
   Detects which section/file the user wants to change,
   sends ONLY that file to the LLM, merges the result back.
   ═══════════════════════════════════════════════════════ */

const SECTION_EDIT_PROMPT = `You are an expert frontend developer editing a premium static website (HTML + Tailwind CDN + vanilla JS).

CRITICAL RULES:
1. Return the COMPLETE modified file. Not a diff — the full file content.
2. ONLY change what the user asked for. Every other line must stay IDENTICAL.
3. Keep all existing CSS variables, Tailwind classes, glass morphism, animations, reveal classes.
4. Keep all IDs, class names, and the existing design system.

WHEN USER SAYS "ADD" or "INSERT" a section:
- Insert the NEW section HTML into index.html at the correct position.
- Match the existing design: use the same glass cards, text-gradient headings, reveal/reveal-3d animations, section-gap spacing, btn-primary/btn-glass buttons.
- Give the new section a unique id attribute.
- Do NOT remove or modify any existing sections.
- Place it logically: "add after features" means insert between features and the next section.
- If no position specified, insert before the CTA section.

WHEN USER SAYS "ADD A PAGE":
- Generate a NEW complete HTML file for that page.
- Use the SAME style.css and main.js (they're shared).
- Include the same nav, footer, and scroll canvas setup.
- Return it as a new file with path like "about.html" or "pricing.html".

WHEN USER SAYS "REMOVE" or "DELETE":
- Remove that section from index.html. Keep everything else.
- Do NOT leave empty gaps or broken HTML.

SECTION TEMPLATE (use this style for new sections):
<section id="new-section" class="section-gap-lg px-6 md:px-12 lg:px-20">
  <div class="max-w-7xl mx-auto">
    <p class="text-label mb-5 reveal">Label</p>
    <h2 class="text-large text-gradient mb-6 reveal">Headline</h2>
    <p class="text-body reveal">Description</p>
    <!-- content with glass cards, reveal-3d animations -->
  </div>
</section>

Output ONLY the file content. No markdown fences. No explanation.`

/**
 * Fast-path edit prompt: the model emits only the changed regions as
 * search/replace blocks instead of rewriting the whole file (10–20× less
 * output → edits land in a few seconds, like Lovable).
 */
const DIFF_EDIT_PROMPT = `You are editing a premium static website file (HTML + Tailwind CDN + vanilla CSS/JS).
Return ONLY search/replace blocks — one per change — in this EXACT format:

<<<<<<< SEARCH
(lines copied VERBATIM from the file, with exact indentation)
=======
(the replacement lines)
>>>>>>> REPLACE

RULES:
- Copy the SEARCH text character-for-character from the file. Include 1–3 surrounding lines so it is UNIQUE, but keep it as small as possible.
- ONLY change what the user asked. Never touch anything else.
- Preserve all CSS variables, Tailwind classes, IDs, glass/reveal classes, animations.
- To ADD content: SEARCH a unique anchor line and REPLACE it with itself PLUS the new HTML — match the existing design (glass cards, text-gradient headings, reveal-3d, section-gap spacing, btn-primary/btn-glass).
- To REMOVE: SEARCH the block and REPLACE with an empty replacement.
- Emit several blocks if needed. If this file needs NO change, output exactly: NO_CHANGES
- Output ONLY the blocks (or NO_CHANGES). No markdown fences, no prose.`

/**
 * Apply SEARCH/REPLACE blocks to a file. Exact match first; if the model
 * returned a whole file instead of blocks, accept that. Misses are reported so
 * the caller can fall back to a full rewrite.
 */
function applyDiffBlocks(original: string, llmOutput: string): { content: string; applied: number; missed: number } {
  const hasBlocks = /<{5,9} SEARCH/.test(llmOutput) && />{5,9} REPLACE/.test(llmOutput)
  if (!hasBlocks) {
    const looksWhole = llmOutput.length > 200 && (llmOutput.includes('<!DOCTYPE') || llmOutput.includes('<section') || llmOutput.includes(':root') || llmOutput.includes('function'))
    return looksWhole ? { content: llmOutput, applied: 1, missed: 0 } : { content: original, applied: 0, missed: 1 }
  }
  const re = /<{5,9} SEARCH\n([\s\S]*?)\n={5,9}\n([\s\S]*?)\n>{5,9} REPLACE/g
  let content = original, applied = 0, missed = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(llmOutput)) !== null) {
    const search = m[1]
    const replace = m[2]
    if (!search) { missed++; continue }
    if (content.includes(search)) {
      // Function replacer so a `$` in the replacement isn't read as a backref.
      content = content.replace(search, () => replace)
      applied++
    } else {
      // Whitespace-tolerant fallback: indentation/newline drift between the
      // LLM's SEARCH block and the file shouldn't drop the edit (which would
      // otherwise fall through to a risky full-file rewrite).
      const flexed = whitespaceFlexibleReplace(content, search, replace)
      if (flexed !== null) { content = flexed; applied++ } else { missed++ }
    }
  }
  return { content, applied, missed }
}

/** Match `search` in `content` ignoring whitespace differences, then replace. */
function whitespaceFlexibleReplace(content: string, search: string, replace: string): string | null {
  const pattern = search.trim().split(/\s+/).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+')
  if (!pattern) return null
  try {
    const re = new RegExp(pattern)
    if (re.test(content)) return content.replace(re, () => replace)
  } catch { /* invalid pattern — skip */ }
  return null
}

/** Detect intent type */
type EditIntent = 'edit' | 'add-section' | 'add-page' | 'remove' | 'style' | 'behavior'

function detectIntent(message: string): EditIntent {
  const lower = message.toLowerCase()
  if (/\b(add|insert|create|new)\b.*\b(page|route)\b/.test(lower)) return 'add-page'
  if (/\b(add|insert|create|new)\b.*\b(section|block|area|part)\b/.test(lower)) return 'add-section'
  if (/\b(remove|delete|drop|hide)\b/.test(lower)) return 'remove'
  if (/\b(color|colour|font|size|spacing|padding|margin|background|border|radius|shadow|gradient|opacity|theme|glass|glow)\b/.test(lower)) return 'style'
  if (/\b(scroll|animation speed|parallax|particle|cursor|loading|lerp)\b/.test(lower)) return 'behavior'
  return 'edit'
}

/** Map user intent to the minimum files needed */
function detectAffectedFiles(message: string, allFiles: GeneratedFile[]): GeneratedFile[] {
  const intent = detectIntent(message)
  const affected: GeneratedFile[] = []
  const html = allFiles.find(f => f.path === 'index.html')
  const css = allFiles.find(f => f.path === 'style.css')
  const js = allFiles.find(f => f.path === 'main.js')

  switch (intent) {
    case 'add-page':
      // Need index.html as reference for design consistency + will create new file
      if (html) affected.push(html)
      break
    case 'add-section':
    case 'remove':
    case 'edit':
      if (html) affected.push(html)
      break
    case 'style':
      if (css) affected.push(css)
      // If they mention both style and content (e.g., "change hero color and text")
      if (/text|heading|headline|title|content|section|add/.test(message.toLowerCase()) && html) affected.push(html)
      break
    case 'behavior':
      if (js) affected.push(js)
      break
  }

  if (affected.length === 0 && html) affected.push(html)
  return affected
}

/** Extract only the relevant HTML section for context (not the whole file) */
function extractSectionContext(html: string, message: string): { section: string; sectionId: string } | null {
  const lower = message.toLowerCase()

  const sectionMap: Record<string, string> = {
    hero: 'hero', nav: 'nav', features: 'features', showcase: 'showcase',
    stats: 'stats', testimonial: 'testimonials', pricing: 'pricing',
    contact: 'contact', cta: 'cta', timeline: 'timeline', footer: 'contact',
  }

  for (const [keyword, id] of Object.entries(sectionMap)) {
    if (lower.includes(keyword)) {
      // Extract that section from HTML
      const regex = new RegExp(`(<!-- ═══ ${id.toUpperCase()}[^]*?<!-- ═══ (?!${id.toUpperCase()}))`, 'i')
      const match = html.match(regex)
      if (match) return { section: match[1], sectionId: id }

      // Try by id attribute
      const idRegex = new RegExp(`(<section[^>]*id="${id}"[^]*?</section>)`, 'i')
      const idMatch = html.match(idRegex)
      if (idMatch) return { section: idMatch[1], sectionId: id }
    }
  }

  return null
}

export async function editWebsite(
  projectId: string,
  userMessage: string,
): Promise<{ project: Project; reply: string }> {
  await restoreProjectFromStorage(projectId).catch(err =>
    console.error('[pipeline] editWebsite: restore failed:', err),
  )
  const project = await readProject(projectId)

  if (!project.websiteCode?.files?.length) {
    return { project, reply: 'No website code to edit yet. Complete the build first.' }
  }

  const userMsg: ChatMessage = {
    id: nanoid(8), role: 'user', content: userMessage, timestamp: new Date(),
  }
  project.chatHistory = [...(project.chatHistory || []), userMsg]
  project.status = 'editing'
  project.currentPhase = 'Applying changes...'
  await saveProject(project)

  try {
    // Step 1: Detect which files need changing
    const affectedFiles = detectAffectedFiles(userMessage, project.websiteCode.files)
    const fileNames = affectedFiles.map(f => f.path)
    console.log(`[edit] Affected files: ${fileNames.join(', ')}`)

    let edits: GeneratedFile[] = []
    let reply = ''

    const hasVertex = process.env.GOOGLE_CLOUD_PROJECT && process.env.GOOGLE_APPLICATION_CREDENTIALS

    if (hasVertex) {
      const intent = detectIntent(userMessage)
      const { getAccessToken, getProjectId, getLocation } = await import('./vertex-auth')
      const token = await getAccessToken()
      const proj = getProjectId()
      const loc = getLocation()
      const llmUrl = `https://${loc}-aiplatform.googleapis.com/v1/projects/${proj}/locations/${loc}/publishers/google/models/gemini-2.5-flash:generateContent`

      const callLLM = async (prompt: string, systemPrompt: string = SECTION_EDIT_PROMPT): Promise<string> => {
        const res = await fetch(llmUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            systemInstruction: { role: 'user', parts: [{ text: systemPrompt }] },
            generationConfig: { temperature: 0.2 },
          }),
        })
        const data = await res.json()
        let text = data.candidates?.[0]?.content?.parts?.[0]?.text || ''
        return text.replace(/^```(?:html|css|javascript|js)?\s*\n?/m, '').replace(/\n?```\s*$/m, '').trim()
      }

      if (intent === 'add-page') {
        // Create a NEW page — use index.html as design reference but generate fresh content
        const html = project.websiteCode.files.find(f => f.path === 'index.html')
        const pageName = userMessage.match(/\b(about|pricing|blog|contact|portfolio|services|team|faq)\b/i)?.[1]?.toLowerCase() || 'page'
        const newPath = `${pageName}.html`

        console.log(`[edit] Creating new page: ${newPath}`)
        const prompt = `Reference design (index.html):\n\n${html?.content?.substring(0, 3000) || ''}\n...(truncated)\n\nUser request: "${userMessage}"\n\nGenerate a COMPLETE new HTML page called "${newPath}" with the SAME design system, nav, footer, scroll canvas, and styling. Use the same Tailwind CDN, same style.css and main.js references. Make the content relevant to "${pageName}". Use glass cards, reveal animations, text-gradient headings — match the existing premium quality.`
        const text = await callLLM(prompt)
        if (text.length > 200) {
          edits.push({ path: newPath, content: text, type: 'tsx' })

          // Also update nav in index.html to link to new page
          if (html) {
            const navLink = `<a href="${newPath}">${pageName.charAt(0).toUpperCase() + pageName.slice(1)}</a>`
            const updatedHtml = html.content.replace(
              /(<a href="#contact"[^>]*>Contact<\/a>)/,
              `${navLink}\n        $1`
            )
            if (updatedHtml !== html.content) {
              edits.push({ path: 'index.html', content: updatedHtml, type: 'tsx' })
            }
          }
        }
        reply = `Created ${newPath} and added nav link.`
      } else {
        // Edit/add-section/remove/style/behavior — patch existing files with
        // search/replace blocks (fast: the model only emits changed regions).
        for (const file of affectedFiles) {
          const prompt = `File: ${file.path}\n\n${file.content}\n\nUser request: "${userMessage}"\n\nReturn search/replace blocks that make this change to ${file.path}, or NO_CHANGES if this file needs no change.`
          const raw = await callLLM(prompt, DIFF_EDIT_PROMPT)
          if (/^\s*NO_CHANGES\s*$/i.test(raw)) { console.log(`[edit] ${file.path}: no changes`); continue }

          let { content: patched, applied, missed } = applyDiffBlocks(file.content, raw)

          // Fallback: if nothing matched (model drifted / SEARCH didn't match),
          // do a single full rewrite so the edit still lands.
          if (applied === 0) {
            console.log(`[edit] ${file.path}: ${missed} block(s) missed — falling back to full rewrite`)
            const whole = await callLLM(`File: ${file.path}\n\n${file.content}\n\nUser request: "${userMessage}"\n\nReturn the complete modified file.`, SECTION_EDIT_PROMPT)
            if (whole.length > 50 && whole !== file.content) { patched = whole; applied = 1 }
          }

          if (applied > 0 && patched !== file.content) {
            edits.push({ path: file.path, content: patched, type: file.type })
            console.log(`[edit] ${file.path}: applied ${applied} change(s)${missed ? `, ${missed} missed` : ''}`)
          }
        }
        reply = edits.length > 0
          ? `Updated ${edits.map(e => e.path).join(', ')}`
          : 'No changes were made.'
      }
    } else {
      // Fallback: regex-based edits
      edits = applyFallbackEdit(project.websiteCode.files, userMessage)
      reply = edits.length > 0
        ? `Applied changes to ${edits.map(e => e.path).join(', ')}`
        : 'Set up Vertex AI credentials for AI-powered editing.'
    }

    // Step 3: Merge only changed files back
    if (edits.length > 0) {
      const fileMap = new Map(project.websiteCode.files.map(f => [f.path, f]))
      for (const edit of edits) {
        fileMap.set(edit.path, edit)
      }
      project.websiteCode = { files: Array.from(fileMap.values()) }

      // Write only changed files to disk
      const dir = projectDir(projectId)
      const siteDir = path.join(dir, 'site')
      for (const edit of edits) {
        const filePath = path.join(siteDir, edit.path)
        await fs.mkdir(path.dirname(filePath), { recursive: true })
        await fs.writeFile(filePath, edit.content, 'utf-8')
      }
    }

    const assistantMsg: ChatMessage = {
      id: nanoid(8), role: 'assistant', content: reply, timestamp: new Date(),
      filesChanged: edits.map(e => e.path),
    }
    project.chatHistory = [...project.chatHistory, assistantMsg]
    project.status = 'complete'
    project.currentPhase = 'Website updated'
    await saveProject(project)
    await syncSafely(projectId, 'edit')
    return { project, reply }
  } catch (err) {
    const errorReply = `Edit failed: ${(err as Error).message}`
    project.chatHistory = [...project.chatHistory, { id: nanoid(8), role: 'assistant' as const, content: errorReply, timestamp: new Date() }]
    project.status = 'complete'
    project.currentPhase = 'Edit failed'
    await saveProject(project)
    return { project, reply: errorReply }
  }
}

function parseEdits(text: string): GeneratedFile[] {
  try {
    const parsed = JSON.parse(text)
    const arr = Array.isArray(parsed) ? parsed : parsed.files || []
    return arr.filter((f: any) => f.path && f.content).map((f: any) => ({
      path: f.path,
      content: f.content,
      type: f.type || (f.path.endsWith('.css') ? 'css' : f.path.endsWith('.js') ? 'ts' : 'tsx'),
    }))
  } catch {
    const match = text.match(/```(?:json)?\s*([\s\S]*?)```/)
    if (match) return parseEdits(match[1])
    const braceMatch = text.match(/\[[\s\S]*\]/)
    if (braceMatch) return parseEdits(braceMatch[0])
    return []
  }
}

function applyFallbackEdit(files: GeneratedFile[], message: string): GeneratedFile[] {
  const lower = message.toLowerCase()
  const edits: GeneratedFile[] = []

  for (const file of files) {
    let content = file.content
    let changed = false

    // Color changes — only touch style.css
    const colorMatch = lower.match(/change (?:the )?(?:primary |accent |main )?colou?r to (#[0-9a-f]{3,8}|\w+)/i)
    if (colorMatch && file.path === 'style.css') {
      content = content.replace(/--accent:\s*[^;]+;/g, `--accent: ${colorMatch[1]};`)
      changed = true
    }

    // Text changes — only touch index.html
    if (file.path === 'index.html') {
      // Headline
      const headlineMatch = message.match(/change (?:the )?headline to ["'](.+?)["']/i)
      if (headlineMatch) {
        content = content.replace(/(class="hero-headline-text">)[^<]*(<)/, `$1${headlineMatch[1]}$2`)
        changed = true
      }

      // Tagline / badge
      const taglineMatch = message.match(/change (?:the )?(?:tagline|badge) to ["'](.+?)["']/i)
      if (taglineMatch) {
        content = content.replace(/(hero-badge-dot"><\/span>\s*<span>)[^<]*(<)/, `$1${taglineMatch[1]}$2`)
        changed = true
      }

      // Subheadline
      const subMatch = message.match(/change (?:the )?sub(?:headline|text|title) to ["'](.+?)["']/i)
      if (subMatch) {
        content = content.replace(/(class="hero-sub[^"]*">)[^<]*(<)/, `$1${subMatch[1]}$2`)
        changed = true
      }

      // CTA text
      const ctaMatch = message.match(/change (?:the )?(?:cta|button) (?:text )?to ["'](.+?)["']/i)
      if (ctaMatch) {
        content = content.replace(/(class="btn-primary">)[^<]*(<)/, `$1${ctaMatch[1]}$2`)
        changed = true
      }
    }

    if (changed) edits.push({ path: file.path, content, type: file.type })
  }

  return edits
}

/* ═══════════════════════════════════════════════════════
   Legacy: full auto-pipeline (kept for backwards compat)
   ═══════════════════════════════════════════════════════ */
export async function runPipeline(
  input: ProjectInput,
  onProgress: (update: ProgressUpdate) => void
): Promise<Project> {
  const id = nanoid(12)
  const project = await runStep1_GenerateImages(id, input, onProgress)
  if (project.status === 'failed') return project

  const p2 = await runStep2_GenerateVideo(id, onProgress)
  if (p2.status === 'failed') return p2

  return runStep3_BuildWebsite(id, onProgress)
}
