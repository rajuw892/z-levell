import { withSentryConfig } from '@sentry/nextjs'

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Next 14 needs this flag for instrumentation.ts `register()` to run (it's
  // default-on in 15+). Required for the in-process generation worker — and for
  // Sentry's server init when a DSN is set. withSentryConfig also sets it; both
  // setting `true` is harmless.
  experimental: {
    instrumentationHook: true,
    // Native-binary packages must be require()d at runtime, not bundled —
    // webpack can't parse .node binaries. onnxruntime-node arrives via
    // @zlevel/depth-gen (@huggingface/transformers); sharp via image-gen /
    // pipeline / depth-gen.
    serverComponentsExternalPackages: ['sharp', 'onnxruntime-node'],
  },
  webpack: (config, { isServer }) => {
    if (isServer) {
      config.externals.push('onnxruntime-node', 'sharp')
    }
    return config
  },
  // Type-checking and linting gate DEV and CI (`tsc --noEmit`, `pnpm lint`),
  // not the production image build. `next build` already compiles the runtime
  // bundle with SWC; we don't want a latent type/lint issue in an in-flight,
  // non-runtime code path (e.g. an optional third-party import) to block a
  // deploy. These only relax when DOCKER_BUILD=1 (set in the Dockerfile), so
  // local `next build` keeps full safety.
  eslint: {
    ignoreDuringBuilds: process.env.DOCKER_BUILD === '1',
  },
  typescript: {
    ignoreBuildErrors: process.env.DOCKER_BUILD === '1',
  },
  transpilePackages: [
    '@zlevel/types',
    '@zlevel/pipeline',
    '@zlevel/style-system',
    '@zlevel/prompt-engine',
    '@zlevel/image-gen',
    '@zlevel/video-gen',
    '@zlevel/frame-extractor',
    '@zlevel/scene-builder',
    '@zlevel/site-generator',
    '@zlevel/export-engine',
  ],
}

const sentryDsn = process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN
const sentryAuth = process.env.SENTRY_AUTH_TOKEN

export default sentryDsn
  ? withSentryConfig(nextConfig, {
      silent: !sentryAuth,
      org: process.env.SENTRY_ORG,
      project: process.env.SENTRY_PROJECT,
      authToken: sentryAuth,
      widenClientFileUpload: true,
      hideSourceMaps: true,
      disableLogger: true,
    })
  : nextConfig
