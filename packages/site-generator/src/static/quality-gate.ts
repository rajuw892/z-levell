import type { ProjectSpec } from '@zlevel/types'

const REDUCED_MOTION_CSS = `
/* Quality gate: honor prefers-reduced-motion (the generated CSS otherwise has
   none, and the whole site is motion-driven). */
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.001ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.001ms !important;
    scroll-behavior: auto !important;
  }
  .reveal, .reveal-3d, .reveal-left, .reveal-right, .reveal-scale, .reveal-clip {
    opacity: 1 !important;
    transform: none !important;
    clip-path: none !important;
  }
}`

export interface QualityResult {
  html: string
  css: string
  warnings: string[]
}

/**
 * Pre-publish quality gate (Sprint 6 — 6.3).
 *
 * Non-destructive: it injects accessibility/SEO floor fixes and *reports*
 * warnings — it never blocks the build (a flagged-but-shipped site beats a
 * blocked one). Applied to the static published output (the Next.js export is
 * the user's own code to tune).
 *
 * Fixes:
 *   • prefers-reduced-motion — respect the OS setting; the site is all motion.
 *   • a <noscript> fallback — the hero is a <canvas>, so without JS (and for
 *     crawlers that don't execute it) the page would render blank. This gives
 *     real, indexable headline text.
 * Warnings (logged at build): missing <h1>, <title>, or meta description.
 */
export function applyQualityGate(html: string, css: string, spec: ProjectSpec): QualityResult {
  const warnings: string[] = []
  const esc = (s: string) => (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

  const outCss = `${css}\n${REDUCED_MOTION_CSS}`

  let outHtml = html
  if (!/<noscript/i.test(outHtml)) {
    const heading = esc(spec.headline || spec.brandName || 'Welcome')
    const sub = esc(spec.subheadline || spec.tagline || '')
    const noscript = `<noscript><div style="position:fixed;inset:0;z-index:9999;background:#0a0a0c;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:8vw;font-family:system-ui,-apple-system,sans-serif"><h1 style="font-size:2rem;margin:0 0 .6rem;font-weight:700">${heading}</h1>${sub ? `<p style="opacity:.7;max-width:34rem;line-height:1.6">${sub}</p>` : ''}</div></noscript>`
    outHtml = outHtml.includes('<body>') ? outHtml.replace('<body>', `<body>\n  ${noscript}`) : `${noscript}${outHtml}`
  }

  if (!/<h1[\s>]/i.test(outHtml)) warnings.push('no <h1> in output (hurts LCP/SEO)')
  if (!/<title>[^<]+<\/title>/i.test(outHtml)) warnings.push('missing <title>')
  if (!/name="description"/i.test(outHtml)) warnings.push('missing meta description')

  return { html: outHtml, css: outCss, warnings }
}
