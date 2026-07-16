import { createClient, SupabaseClient } from '@supabase/supabase-js'
import type { Storage } from './index'

/**
 * Supabase Storage backend. Files live in the `project-assets` bucket
 * under `{projectId}/{relativePath}`. Reads return signed URLs so the
 * bucket can stay private.
 *
 * Required env:
 *   - NEXT_PUBLIC_SUPABASE_URL
 *   - SUPABASE_SERVICE_ROLE_KEY  (we use the admin client; bucket can be private)
 *
 * The bucket must exist with name = SUPABASE_STORAGE_BUCKET (default 'project-assets').
 * Create it in Supabase Studio → Storage with public = false.
 */
export class SupabaseStorage implements Storage {
  private readonly client: SupabaseClient
  private readonly bucket: string

  constructor(opts?: { url?: string; serviceRoleKey?: string; bucket?: string }) {
    const url = opts?.url || process.env.NEXT_PUBLIC_SUPABASE_URL
    const key = opts?.serviceRoleKey || process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!url || !key) {
      throw new Error('SupabaseStorage requires NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY')
    }
    this.client = createClient(url, key, { auth: { persistSession: false } })
    this.bucket = opts?.bucket || process.env.SUPABASE_STORAGE_BUCKET || 'project-assets'
  }

  private key(projectId: string, relativePath: string): string {
    if (relativePath.includes('..')) {
      throw new Error(`Invalid path: ${relativePath}`)
    }
    return `${projectId}/${relativePath.replace(/^\/+/, '')}`
  }

  async write(projectId: string, relativePath: string, data: Buffer | Uint8Array | string): Promise<void> {
    const body = typeof data === 'string' ? Buffer.from(data) : data
    const { error } = await this.client.storage
      .from(this.bucket)
      .upload(this.key(projectId, relativePath), body, { upsert: true, contentType: contentTypeFor(relativePath) })
    if (error) throw new Error(`SupabaseStorage write failed (${relativePath}): ${error.message}`)
  }

  async read(projectId: string, relativePath: string): Promise<Buffer> {
    const { data, error } = await this.client.storage
      .from(this.bucket)
      .download(this.key(projectId, relativePath))
    if (error || !data) throw new Error(`SupabaseStorage read failed (${relativePath}): ${error?.message ?? 'no data'}`)
    return Buffer.from(await data.arrayBuffer())
  }

  async exists(projectId: string, relativePath: string): Promise<boolean> {
    // Storage API has no head() — list the parent directory and look for the basename.
    const key = this.key(projectId, relativePath)
    const lastSlash = key.lastIndexOf('/')
    const dir = key.slice(0, lastSlash)
    const name = key.slice(lastSlash + 1)
    const { data, error } = await this.client.storage.from(this.bucket).list(dir, { search: name, limit: 1 })
    if (error) return false
    return !!data?.some(f => f.name === name)
  }

  async list(projectId: string, prefix = ''): Promise<string[]> {
    // Supabase list is non-recursive; recurse manually.
    const out: string[] = []
    const root = `${projectId}/${prefix}`.replace(/\/+$/, '')
    const walk = async (dir: string): Promise<void> => {
      const { data, error } = await this.client.storage.from(this.bucket).list(dir, { limit: 1000 })
      if (error || !data) return
      for (const entry of data) {
        const full = `${dir}/${entry.name}`
        // Supabase returns files (with id) and folders (without id). The shape
        // isn't strictly typed but `id` is set on real objects.
        if (entry.id) out.push(full.slice(projectId.length + 1))
        else await walk(full)
      }
    }
    await walk(root)
    return out
  }

  async remove(projectId: string, relativePath: string): Promise<void> {
    const { error } = await this.client.storage.from(this.bucket).remove([this.key(projectId, relativePath)])
    if (error) throw new Error(`SupabaseStorage remove failed (${relativePath}): ${error.message}`)
  }

  async removeAll(projectId: string): Promise<void> {
    const paths = await this.list(projectId)
    if (!paths.length) return
    const keys = paths.map(p => `${projectId}/${p}`)
    const { error } = await this.client.storage.from(this.bucket).remove(keys)
    if (error) throw new Error(`SupabaseStorage removeAll failed (${projectId}): ${error.message}`)
  }

  async url(projectId: string, relativePath: string, ttlSeconds = 3600): Promise<string> {
    const { data, error } = await this.client.storage
      .from(this.bucket)
      .createSignedUrl(this.key(projectId, relativePath), ttlSeconds)
    if (error || !data) throw new Error(`SupabaseStorage url failed (${relativePath}): ${error?.message ?? 'no data'}`)
    return data.signedUrl
  }
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.zip': 'application/zip',
}

function contentTypeFor(p: string): string {
  const i = p.lastIndexOf('.')
  if (i < 0) return 'application/octet-stream'
  return MIME[p.slice(i).toLowerCase()] || 'application/octet-stream'
}
