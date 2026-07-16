/**
 * Storage abstraction for project assets (Phase 2).
 *
 * The pipeline writes keyframes, video, frames, generated-site files, and
 * export bundles. In dev, those live on local disk. In production, they live
 * in Supabase Storage so jobs survive restarts and asset reads scale across
 * instances. This module hides which one is in use behind a single interface.
 *
 * Pick the backend with the STORAGE_DRIVER env var:
 *   - STORAGE_DRIVER=local     → LocalStorage (default; writes under
 *                                process.env.ZLEVEL_OUTPUT_DIR or /tmp/zlevel)
 *   - STORAGE_DRIVER=supabase  → SupabaseStorage (bucket 'project-assets')
 */

export interface Storage {
  /** Write a file. Idempotent — overwrites if it exists. */
  write(projectId: string, relativePath: string, data: Buffer | Uint8Array | string): Promise<void>

  /** Read a file's full contents as a Buffer. Throws if it doesn't exist. */
  read(projectId: string, relativePath: string): Promise<Buffer>

  /** Return true if the file exists. */
  exists(projectId: string, relativePath: string): Promise<boolean>

  /**
   * List relative paths under `${projectId}/${prefix}`. Paths returned are
   * relative to the project root (not to `prefix`). Recursive.
   */
  list(projectId: string, prefix?: string): Promise<string[]>

  /** Delete a single file. No-op if it doesn't exist. */
  remove(projectId: string, relativePath: string): Promise<void>

  /** Delete every file under the project. Use when permanently deleting a project. */
  removeAll(projectId: string): Promise<void>

  /**
   * Return a URL the browser can fetch. For LocalStorage this points back
   * through the Next.js asset route; for SupabaseStorage it's a signed URL
   * valid for `ttlSeconds` (default 1h).
   */
  url(projectId: string, relativePath: string, ttlSeconds?: number): Promise<string>
}

import { LocalStorage } from './local'
import { SupabaseStorage } from './supabase'

let cached: Storage | null = null

export function getStorage(): Storage {
  if (cached) return cached
  const driver = (process.env.STORAGE_DRIVER || 'local').toLowerCase()
  cached = driver === 'supabase' ? new SupabaseStorage() : new LocalStorage()
  return cached
}

/** Reset the cached storage. Test-only. */
export function __resetStorageForTesting(): void {
  cached = null
}

export { LocalStorage, SupabaseStorage }
