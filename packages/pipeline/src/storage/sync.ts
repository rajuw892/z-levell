import * as fs from 'fs/promises'
import * as path from 'path'
import { getStorage, LocalStorage } from './index'

/**
 * Local scratch dir for a project. Pipeline sub-packages (ffmpeg, Veo,
 * site-generator) still write to disk synchronously here; the scratch dir
 * is *cached* state that can be wiped without losing the project.
 *
 * When STORAGE_DRIVER=local, scratch IS the canonical store (no sync).
 */
export function scratchDir(projectId: string): string {
  return path.join(process.env.ZLEVEL_OUTPUT_DIR || '/tmp/zlevel', projectId)
}

/**
 * Mirror everything in the scratch dir up to storage. No-op for LocalStorage
 * because scratch is already the canonical store there.
 *
 * Call at the end of each pipeline phase so a crash between phases doesn't
 * lose work.
 */
export async function syncProjectToStorage(projectId: string): Promise<{ uploaded: number }> {
  const storage = getStorage()
  if (storage instanceof LocalStorage) return { uploaded: 0 }

  const root = scratchDir(projectId)
  let uploaded = 0

  const walk = async (dir: string): Promise<void> => {
    let entries
    try { entries = await fs.readdir(dir, { withFileTypes: true }) }
    catch { return }
    for (const e of entries) {
      const full = path.join(dir, e.name)
      if (e.isDirectory()) {
        await walk(full)
      } else {
        const rel = path.relative(root, full)
        await storage.write(projectId, rel, await fs.readFile(full))
        uploaded++
      }
    }
  }
  await walk(root)
  return { uploaded }
}

/**
 * Pull a project's files from storage back into scratch, but only files that
 * aren't already on local disk. Used at the start of a pipeline phase after a
 * restart so the next step's ffmpeg/site-generator sees the expected files.
 * No-op for LocalStorage.
 */
export async function restoreProjectFromStorage(projectId: string): Promise<{ restored: number }> {
  const storage = getStorage()
  if (storage instanceof LocalStorage) return { restored: 0 }

  const root = scratchDir(projectId)
  await fs.mkdir(root, { recursive: true })

  const remote = await storage.list(projectId)
  let restored = 0
  for (const rel of remote) {
    const full = path.join(root, rel)
    try {
      await fs.access(full)
      continue // already on disk
    } catch { /* missing — fetch */ }
    const buf = await storage.read(projectId, rel)
    await fs.mkdir(path.dirname(full), { recursive: true })
    await fs.writeFile(full, buf)
    restored++
  }
  return { restored }
}
