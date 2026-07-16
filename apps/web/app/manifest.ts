import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Z-Level — Cinematic AI Website Engine',
    short_name: 'Z-Level',
    description: 'Turn a prompt into a cinematic, scroll-driven 3D website — with real, exportable code.',
    start_url: '/',
    display: 'standalone',
    background_color: '#0a0a0c',
    theme_color: '#0a0a0c',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  }
}
