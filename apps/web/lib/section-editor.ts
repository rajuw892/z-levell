/**
 * Server-side section editor (Phase 4C).
 *
 * Lovable's editor advantage is *speed*: change a headline, see it instantly,
 * no LLM round-trip. We match that by detecting common text slots in the
 * generated HTML and rewriting them in place with regex.
 *
 * Two pattern sets:
 *   - HERO_PATTERNS: the first hero section uses bespoke classes
 *     (hero-headline-text, hero-sub, hero-badge-dot, …) emitted by
 *     packages/site-generator/src/static/generate-html.ts.
 *   - GENERIC_PATTERNS: every other section uses the shared design tokens
 *     (text-large for headlines, text-body for body copy, text-label for
 *     eyebrow labels, btn-primary for the CTA). Generic patterns are
 *     applied SCOPED to a `<section id="...">` block so we don't touch
 *     the wrong section by accident.
 *
 * The functions here are pure — no DB / storage knowledge. The API route
 * handles persistence and version-history snapshotting.
 */

export type EditField = 'headline' | 'sub' | 'label' | 'cta'

export type EditResult =
  | { ok: true; html: string; before: string; after: string }
  | { ok: false; reason: string }

const HERO_PATTERNS: Record<EditField, RegExp> = {
  headline: /(<span class="hero-headline-text">)([^<]*)(<\/span>)/,
  sub:      /(<p class="hero-sub[^"]*"[^>]*>)([^<]*)(<\/p>)/,
  label:    /(<span class="hero-badge-dot"><\/span>\s*<span>)([^<]*)(<\/span>)/,
  cta:      /(<a href="#cta" class="btn-primary">)([^<]*?)(<svg)/,
}

const GENERIC_PATTERNS: Record<EditField, RegExp> = {
  headline: /(<h[1-6][^>]*class="[^"]*\btext-large\b[^"]*"[^>]*>)([^<]*)(<\/h[1-6]>)/,
  sub:      /(<p[^>]*class="[^"]*\btext-body\b[^"]*"[^>]*>)([^<]*)(<\/p>)/,
  label:    /(<p[^>]*class="[^"]*\btext-label\b[^"]*"[^>]*>)([^<]*)(<\/p>)/,
  cta:      /(<a[^>]*class="[^"]*\bbtn-primary\b[^"]*"[^>]*>)([^<]*?)(<svg|<\/a>)/,
}

function escapeHtmlContent(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function applySectionEdit(
  html: string,
  sectionId: string,
  field: EditField,
  value: string,
): EditResult {
  const safe = escapeHtmlContent(value.trim())

  // Hero is special-cased — the hero block doesn't always carry an id="hero"
  // attribute we can match, but its inner classes are unique. Treat empty
  // sectionId or 'hero' as "edit the hero".
  if (!sectionId || sectionId.toLowerCase() === 'hero') {
    const pattern = HERO_PATTERNS[field]
    const match = pattern.exec(html)
    if (!match) return { ok: false, reason: `hero.${field}: no matching element` }
    const replaced = html.replace(pattern, `$1${safe}$3`)
    return { ok: true, html: replaced, before: match[2], after: safe }
  }

  // Generic: find the section block, then match the field within it. This
  // prevents the global headline regex from picking up the *wrong* section's
  // h2 when two sections share the same class names.
  const sectionRegex = new RegExp(
    `(<section[^>]*id="${escapeRegex(sectionId)}"[^]*?</section>)`,
    'i',
  )
  const sectionMatch = sectionRegex.exec(html)
  if (!sectionMatch) return { ok: false, reason: `section #${sectionId} not found` }

  const sectionHtml = sectionMatch[1]
  const fieldPattern = GENERIC_PATTERNS[field]
  const fieldMatch = fieldPattern.exec(sectionHtml)
  if (!fieldMatch) return { ok: false, reason: `${field} not found in #${sectionId}` }

  const newSection = sectionHtml.replace(fieldPattern, `$1${safe}$3`)
  const replaced = html.replace(sectionMatch[1], newSection)
  return { ok: true, html: replaced, before: fieldMatch[2], after: safe }
}

/**
 * Read the current value of a field from HTML. Returns null if not found.
 * The editor UI calls this to pre-populate inputs with whatever's actually
 * live (which may diverge from spec after chat edits).
 */
export function readSectionField(
  html: string,
  sectionId: string,
  field: EditField,
): string | null {
  if (!sectionId || sectionId.toLowerCase() === 'hero') {
    const m = HERO_PATTERNS[field].exec(html)
    return m?.[2] ?? null
  }
  const sectionRegex = new RegExp(
    `(<section[^>]*id="${escapeRegex(sectionId)}"[^]*?</section>)`,
    'i',
  )
  const sm = sectionRegex.exec(html)
  if (!sm) return null
  const fm = GENERIC_PATTERNS[field].exec(sm[1])
  return fm?.[2] ?? null
}
