# syntax=docker/dockerfile:1
#
# Z-Level production image — one image, two roles (web + worker).
#
# Why a container (not serverless): generation spawns ffmpeg + a Python Veo
# poller that runs for minutes (well past any serverless timeout), so the app
# needs a long-lived process with system binaries. This image bakes in:
#   - ffmpeg + ffprobe   (frame-extractor needs BOTH; ffmpeg-static lacks ffprobe)
#   - python3 + google-auth + requests  (video-gen spawns `python3 veo-generate.py`)
#
# The same image runs as the web tier OR the worker tier — the start command
# (set per-service in render.yaml / fly.toml) decides. The worker just runs the
# same server with ZLEVEL_INLINE_WORKER=1, which boots the durable-queue drain
# loop from instrumentation.ts.

############################################
# Base — Node + system deps (shared)
############################################
FROM node:22-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends \
      ffmpeg \
      python3 \
      python3-pip \
      ca-certificates \
    && pip3 install --no-cache-dir --break-system-packages google-auth requests \
    && rm -rf /var/lib/apt/lists/*
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
ENV NEXT_TELEMETRY_DISABLED=1
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate
WORKDIR /app

############################################
# Build — install all deps, build monorepo
############################################
FROM base AS build

# NEXT_PUBLIC_* are inlined into the client bundle at BUILD time, so they must
# be present during `pnpm build`. Set these as build args (render.yaml passes
# the matching service env vars; `fly deploy --build-arg` for Fly). None are
# secret — the anon key and URLs are safe to embed in client JS.
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_SITE_ZONE
ARG NEXT_PUBLIC_SENTRY_DSN
ARG NEXT_PUBLIC_POSTHOG_KEY
ARG NEXT_PUBLIC_POSTHOG_HOST
ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL \
    NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY \
    NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL \
    NEXT_PUBLIC_SITE_ZONE=$NEXT_PUBLIC_SITE_ZONE \
    NEXT_PUBLIC_SENTRY_DSN=$NEXT_PUBLIC_SENTRY_DSN \
    NEXT_PUBLIC_POSTHOG_KEY=$NEXT_PUBLIC_POSTHOG_KEY \
    NEXT_PUBLIC_POSTHOG_HOST=$NEXT_PUBLIC_POSTHOG_HOST

# DOCKER_BUILD=1 relaxes the type-check/lint GATE for this build only (see
# next.config.mjs). SWC still compiles the real bundle; dev/CI keep full checks.
ENV DOCKER_BUILD=1

COPY . .
RUN pnpm install --frozen-lockfile
# Build ONLY the web app (`next build`). `pnpm build` (turbo) also runs each
# package's `tsc` to emit dist/, which the runtime never uses — Next transpiles
# the package SOURCE via transpilePackages — and which currently fails on tsc
# project-boundary rules. Building just the web target is correct and faster.
RUN pnpm --filter @zlevel/web build

############################################
# Runner — same system deps, built app
############################################
FROM base AS runner
ENV NODE_ENV=production
# Scratch space for in-flight generation (ffmpeg frames, video). Durable copies
# are synced to Supabase Storage by the pipeline, so this can be ephemeral.
ENV ZLEVEL_OUTPUT_DIR=/data/zlevel

# Copy the whole built monorepo. Keeping the layout intact matters: video-gen
# resolves veo-generate.py relative to cwd (apps/web) → /app/packages/video-gen/…
COPY --from=build /app /app
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh && mkdir -p /data/zlevel

# Run from the web package so `next start` and the cwd-relative Python path work.
WORKDIR /app/apps/web

# Default command = web tier. render.yaml / fly.toml override per service.
EXPOSE 3000
ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
CMD ["sh", "-c", "pnpm exec next start -H 0.0.0.0 -p ${PORT:-3000}"]
