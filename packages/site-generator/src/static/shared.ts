import type { ProjectSpec, StylePreset } from '@zlevel/types'

/** A secondary page of the generated site (multi-page composition). */
export interface PageLink {
  /** Output filename, e.g. 'menu.html' — links use the file directly so they
   * work identically on the published subdomain, ZIP export, and file://. */
  file: string
  /** Nav/footer label, e.g. 'Menu'. */
  label: string
}

export function enc(s: string): string { return s.replace(/\s+/g, '+') }

/** Brand → email/domain-safe slug: strip accents and punctuation (e.g. "L'Ombre Dorée" → "lombredoree"). */
export function brandSlug(s: string): string {
  return s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '')
}

/** Inline SVG letter-mark favicon — no extra asset, kills the /favicon.ico 404. */
export function buildFavicon(spec: ProjectSpec, preset: StylePreset): string {
  const initial = (spec.brandName || 'Z').trim().charAt(0).toUpperCase()
  return `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${preset.palette.background}"/><text x="32" y="43" text-anchor="middle" font-family="Georgia,serif" font-size="34" font-weight="600" fill="${preset.palette.accent}">${initial}</text></svg>`,
  )}`
}

export function fontStylesheetUrl(preset: StylePreset): string {
  return `https://fonts.googleapis.com/css2?family=${enc(preset.typography.displayFont)}:wght@300;400;500;600;700;800&family=${enc(preset.typography.bodyFont)}:wght@300;400;500;600;700&family=Marcellus&display=swap`
}

/** Frame filename for a 0-based index (frame files are 1-based, 4-padded). */
export function frameFile(index: number): string {
  return `frames/frame-${String(index + 1).padStart(4, '0')}.webp`
}

/**
 * Lead-form handler, shared by the homepage engine (main.js) and the
 * sub-page inline script. Posts to the relative `api/lead`, which the
 * platform serves on published sites (middleware → /_sites/{slug}/api/lead).
 * On hosts with no backend (ZIP export, file://) the POST fails and the
 * form degrades to a visible "email us at …" fallback — never a dead end.
 */
export const LEAD_FORM_JS = `(function(){
  document.querySelectorAll('form[data-zl-lead]').forEach(function(form){
    form.addEventListener('submit', function(e){
      e.preventDefault();
      var btn = form.querySelector('[type=submit]');
      var status = form.querySelector('.lead-status');
      var val = function(n){ var el = form.querySelector('[name=' + n + ']'); return el ? el.value : ''; };
      if (btn) { btn.disabled = true; btn.setAttribute('data-label', btn.textContent); btn.textContent = 'Sending…'; }
      fetch('api/lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: val('name'), email: val('email'), message: val('message'), company: val('company'), page: location.pathname })
      }).then(function(r){ if (!r.ok) throw new Error('send failed'); return r.json(); })
        .then(function(){
          form.innerHTML = '<div class="lead-thanks"><p class="lead-thanks-title">Message sent.</p><p class="lead-thanks-sub">We read everything — expect a reply soon.</p></div>';
        })
        .catch(function(){
          if (btn) { btn.disabled = false; btn.textContent = btn.getAttribute('data-label'); }
          if (status) { status.textContent = 'Could not send right now — email us at ' + (form.getAttribute('data-zl-fallback') || 'hello@example.com'); status.style.display = 'block'; }
        });
    });
  });
})();`

/**
 * Decide which secondary pages this site gets, from what the spec actually
 * contains — a menu section earns a menu page, pricing earns pricing, etc.
 * About + Contact always exist so every generated site feels like a real
 * multi-page website, not a lone landing page.
 */
export function planPages(spec: ProjectSpec): PageLink[] {
  const has = (t: string) => spec.sections.some(s => s.type === t)
  const goal = (spec.websiteGoal || '').toLowerCase()
  const pages: PageLink[] = [{ file: 'about.html', label: 'About' }]
  if (has('menu')) pages.push({ file: 'menu.html', label: goal === 'restaurant' ? 'Menu' : 'Services' })
  if (has('pricing')) pages.push({ file: 'pricing.html', label: 'Pricing' })
  if (has('gallery')) pages.push({ file: 'gallery.html', label: goal === 'portfolio' ? 'Work' : 'Gallery' })
  pages.push({ file: 'contact.html', label: 'Contact' })
  return pages
}
