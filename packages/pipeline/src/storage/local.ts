import * as fs from 'fs/promises'
import * as path from 'path'
import type { Storage } from './index'

/**
 * On-disk Storage backend. Files live at `${ZLEVEL_OUTPUT_DIR}/{projectId}/{relativePath}`.
 * URLs point back through `/api/project/{id}/asset/{relativePath}` so the
 * existing asset route still serves them.
 */
export class LocalStorage implements Storage {
  private readonly root: string
  private readonly publicBase: string

  constructor(opts?: { root?: string; publicBase?: string }) {
    this.root = opts?.root || process.env.ZLEVEL_OUTPUT_DIR || '/tmp/zlevel'
    this.publicBase = opts?.publicBase || process.env.NEXT_PUBLIC_APP_URL || ''
  }

  private resolve(projectId: string, relativePath: string): string {
    // Defence-in-depth path-traversal guard. Routes also check, but the lib
    // should be safe by itself.
    if (relativePath.includes('..')) {
      throw new Error(`Invalid path: ${relativePath}`)
    }
    return path.join(this.root, projectId, relativePath)
  }

  async write(projectId: string, relativePath: string, data: Buffer | Uint8Array | string): Promise<void> {
    const full = this.resolve(projectId, relativePath)
    await fs.mkdir(path.dirname(full), { recursive: true })
    await fs.writeFile(full, data as Buffer)
  }

  async read(projectId: string, relativePath: string): Promise<Buffer> {
    return fs.readFile(this.resolve(projectId, relativePath))
  }

  async exists(projectId: string, relativePath: string): Promise<boolean> {
    try {
      await fs.access(this.resolve(projectId, relativePath))
      return true
    } catch {
      return false
    }
  }

  async list(projectId: string, prefix = ''): Promise<string[]> {
    const root = path.join(this.root, projectId)
    const start = path.join(root, prefix)
    const out: string[] = []
    const walk = async (dir: string): Promise<void> => {
      let entries
      try {
        entries = await fs.readdir(dir, { withFileTypes: true })
      } catch {
        return
      }
      for (const e of entries) {
        const full = path.join(dir, e.name)
        if (e.isDirectory()) await walk(full)
        else out.push(path.relative(root, full))
      }
    }
    await walk(start)
    return out
  }

  async remove(projectId: string, relativePath: string): Promise<void> {
    try {
      await fs.unlink(this.resolve(projectId, relativePath))
    } catch (err) {
      const e = err as NodeJS.ErrnoException
      if (e.code !== 'ENOENT') throw err
    }
  }

  async removeAll(projectId: string): Promise<void> {
    const dir = path.join(this.root, projectId)
    await fs.rm(dir, { recursive: true, force: true })
  }

  async url(projectId: string, relativePath: string): Promise<string> {
    // The existing asset route serves files from disk. No TTL — local URLs
    // are valid as long as the dev server is up.
    const p = relativePath.replace(/^\/+/, '')
    return `${this.publicBase}/api/project/${projectId}/asset/${p}`
  }
}
