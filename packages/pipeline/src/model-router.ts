import type { SiteAIModel, ImageModel, VideoModel } from '@zlevel/types'

/**
 * The model / quality router — the ROADMAP's "keystone".
 *
 * Model choice is BACKEND-ONLY: the server picks provider · model · resolution
 * by plan tier (and, later, cost/availability signals). There is no user-facing
 * picker. `resolveModels` is called once at /api/generate where the user's plan
 * is known; the result is persisted into the project's `input` so every step
 * (and the regenerate paths) consume the same models without re-deciding.
 *
 * Today every tier resolves to the same VALIDATED config (Imagen 4 + Veo 3.0
 * Fast — the path proven to work, see memory), so this is a no-behavior-change
 * centralization that kills the model ids hardcoded across image-gen/video-gen.
 * The commented tier branches are the Sprint 5 hooks: once billing tiers exist
 * (and a ~$2 Veo 3.1 validation gen confirms the model id) flipping free→cheap
 * (nano-banana / veo-3.0-fast / 720p) and premium→max (Veo 3.1 / 2K) is a
 * one-line change here — nothing else moves.
 */
export type PlanTier = 'free' | 'starter' | 'pro' | 'studio' | (string & {})

export type Resolution = '720p' | '1080p' | '2k'

export interface ResolvedModels {
  siteModel: SiteAIModel
  imageModel: ImageModel
  videoModel: VideoModel
  resolution: Resolution
  /** Imagen keyframe size — '2K' on premium tiers, Imagen default (1K) otherwise. */
  imageSize: '1K' | '2K'
}

export function resolveModels(plan: PlanTier = 'free'): ResolvedModels {
  switch (plan) {
    // 2K keyframes for the paid tiers that gate premium output (entitlements
    // give pro+ the export/domain features; they get the sharper source too).
    case 'pro':
    case 'studio':
      return {
        siteModel: 'gemini-pro',
        imageModel: 'imagen-4',
        videoModel: 'veo-3.1-fast',
        resolution: '1080p',
        imageSize: '2K',
      }

    // ── Sprint 5 tier hooks (kept commented until billing lands, so we
    //    don't downgrade anyone) ─────────────────────────────────────────
    // case 'free':
    //   return { siteModel: 'gemini-flash', imageModel: 'nano-banana', videoModel: 'veo-3.0-fast', resolution: '720p', imageSize: '1K' }

    default:
      // Validated 2026-07-03: veo-3.1-fast @ native 1080p with first→last
      // keyframe interpolation (lastFrame) — final video frame lands on the
      // approved end keyframe; Imagen 2K (2816×1536) confirmed on pro tier.
      return {
        siteModel: 'gemini-pro',
        imageModel: 'imagen-4',
        videoModel: 'veo-3.1-fast',
        resolution: '1080p',
        imageSize: '1K',
      }
  }
}
