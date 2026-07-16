# Z-Level

**The cinematic 3D website engine.** One prompt becomes cinematic keyframes, a generated video, and a scroll-driven 3D website — with real, exportable code.

Prompt → Imagen keyframes → Veo video → frame-extracted scroll scene → static site → publish to a subdomain (or push to GitHub).

---

## Stack

- **Monorepo:** pnpm workspaces + Turbo
- **Web:** Next.js 14 (App Router), React 18, Tailwind, Framer Motion
- **Auth / DB / Storage:** Supabase (Postgres + RLS + Storage)
- **Billing:** Dodo Payments (credits, Standard Webhooks)
- **AI:** Vertex AI — Imagen (keyframes), Veo 3 (video), Gemini (spec + chat edits)
- **Media:** ffmpeg (frame extraction)
- **Monitoring / growth:** Sentry, PostHog, Brevo email (all env-gated)

## Layout

```
apps/web                 Next.js app (landing, dashboard, editor, publish, API routes)
packages/
  pipeline               Orchestrates the 3 steps + chat editing + storage + jobs
  prompt-engine          User prompt → structured ProjectSpec (LLM + fallback)
  image-gen              Imagen keyframes (start/end, product-conditioned)
  video-gen              Veo video between keyframes
  frame-extractor        ffmpeg → scroll frames + scroll map
  scene-builder          Scroll-driven 3D scene config + components
  site-generator         ProjectSpec + scene → static HTML/CSS/JS
  export-engine          Zip bundle / Next.js project export
  style-system           Style presets (apex / noir / forge / chrome / nebula / …)
  types                  Zod-validated domain types
supabase/migrations      SQL — apply via Supabase Studio
```

## Develop

```bash
pnpm install
pnpm --filter @zlevel/web dev      # http://localhost:3000
```

### Environment (`apps/web/.env.local`)

Everything degrades gracefully when a key is absent — light them up one at a time.

| Var | Purpose |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` / `SUPABASE_SERVICE_ROLE_KEY` | Supabase |
| `GOOGLE_APPLICATION_CREDENTIALS` / `GOOGLE_CLOUD_PROJECT` / `GOOGLE_CLOUD_LOCATION` | Vertex AI |
| `STORAGE_DRIVER` | `local` (default) or `supabase` |
| `SUPABASE_STORAGE_BUCKET` | default `project-assets` |
| `DODO_PAYMENTS_API_KEY` / `DODO_PAYMENTS_WEBHOOK_SECRET` | Billing |
| `NEXT_PUBLIC_SITE_ZONE` | publish zone, e.g. `zlevel.app` |
| `CUSTOM_DOMAIN_CNAME_TARGET` | CNAME target for custom domains |
| `ZLEVEL_INLINE_WORKER` | `1` to run the durable job worker in-process |
| `NEXT_PUBLIC_SENTRY_DSN` / `NEXT_PUBLIC_POSTHOG_KEY` / `BREVO_API_KEY` | optional |

### Before deploy

1. Apply the SQL in `supabase/migrations/` (Supabase Studio → SQL Editor).
2. Create the `project-assets` Storage bucket (private).
3. Set `STORAGE_DRIVER=supabase` and `ZLEVEL_INLINE_WORKER=1` on a persistent host.

> **Never commit** `.env.local` or `service-account.json` — both are gitignored.
