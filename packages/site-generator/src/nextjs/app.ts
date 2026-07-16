import type { ProjectSpec, StylePreset } from '@zlevel/types'

export function generateLayout(spec: ProjectSpec, preset: StylePreset): string {
  const headline = escape(spec.headline)
  const sub = escape(spec.subheadline)
  const display = preset.typography?.displayFont ?? 'Space Grotesk'
  const body = preset.typography?.bodyFont ?? 'Manrope'
  return `import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: '${escape(spec.brandName)} — ${headline}',
  description: '${sub}',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=${encodeURIComponent(display).replace(/'/g, '%27')}:wght@400;500;600;700;800&family=${encodeURIComponent(body).replace(/'/g, '%27')}:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  )
}
`
}

export function generateGlobalsCss(preset: StylePreset): string {
  const accent = preset.palette?.accent || '#B8C3FF'
  const accentRgb = hexToRgbString(accent)
  const bgDeep = preset.palette?.background || '#0a0a0a'
  const display = preset.typography?.displayFont || 'Space Grotesk'
  const body = preset.typography?.bodyFont || 'Manrope'

  return `@tailwind base;
@tailwind components;
@tailwind utilities;

:root {
  --accent: ${accent};
  --accent-rgb: ${accentRgb};
  --bg: ${bgDeep};
  --font-display: '${display}', system-ui, sans-serif;
  --font-body: '${body}', system-ui, sans-serif;
  --font-mono: 'JetBrains Mono', ui-monospace, monospace;
}

html, body {
  background: var(--bg);
  color: rgba(255, 255, 255, 0.85);
  font-family: var(--font-body);
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}

/* Shared utility classes used by the generated section templates.
   Mirrors the static site's design system so the React export looks
   identical to the published static version. */

@layer components {
  .text-gradient {
    background: linear-gradient(135deg, #fff 0%, rgba(255,255,255,0.6) 100%);
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
  }
  .text-large {
    font-family: var(--font-display);
    font-size: clamp(2.25rem, 5vw, 4.5rem);
    line-height: 1;
    letter-spacing: -0.03em;
    font-weight: 700;
  }
  .text-huge {
    font-family: var(--font-display);
    font-size: clamp(3rem, 8vw, 7rem);
    line-height: 0.95;
    letter-spacing: -0.04em;
    font-weight: 800;
  }
  .text-body {
    font-size: 1rem;
    line-height: 1.7;
    color: rgba(255, 255, 255, 0.55);
  }
  .text-label {
    font-size: 0.7rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.18em;
    color: rgba(255, 255, 255, 0.4);
  }
  .glass {
    background: rgba(255, 255, 255, 0.04);
    backdrop-filter: blur(20px);
    border: 1px solid rgba(255, 255, 255, 0.08);
  }
  .btn-primary {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    background: #fff;
    color: #000;
    padding: 0.85rem 1.75rem;
    border-radius: 0.75rem;
    font-weight: 600;
    font-size: 0.85rem;
    transition: transform 200ms;
  }
  .btn-primary:hover { transform: translateY(-2px); }
  .btn-glass {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.85rem 1.75rem;
    border-radius: 0.75rem;
    font-weight: 500;
    font-size: 0.85rem;
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.08);
  }
  .section-gap { padding-top: 6rem; padding-bottom: 6rem; }
  .section-gap-lg { padding-top: 8rem; padding-bottom: 8rem; }
  .card-accent {
    width: 24px; height: 1px; background: var(--accent);
  }
}
`
}

// generatePage is intentionally NOT here — it's produced by
// templates/sections/index.ts → generateAllSections() so it stays in sync
// with whatever section components were emitted.
export function generatePage(_spec: ProjectSpec, _preset: StylePreset): string {
  throw new Error('Use generateAllSections().pageContent instead')
}

function escape(s: string | undefined | null): string {
  if (!s) return ''
  return s.replace(/'/g, "\\'")
}

function hexToRgbString(hex: string): string {
  const h = hex.replace('#', '')
  const n = h.length === 3
    ? [h[0]+h[0], h[1]+h[1], h[2]+h[2]]
    : [h.slice(0,2), h.slice(2,4), h.slice(4,6)]
  return n.map(x => parseInt(x, 16)).join(' ')
}
