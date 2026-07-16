import { createAdminSupabase } from './supabase/server'

/**
 * Transactional email via Brevo (policy: ONLY transactional / important
 * email — welcome, generation complete, low credits, domain verified, site
 * published, new lead. Marketing-flavored sends are disabled; see
 * sendAbandonedNudge).
 *
 * Every helper here is a NO-OP when BREVO_API_KEY isn't set, so dev and
 * self-hosted deploys don't error trying to send. Failures are logged but
 * never thrown — losing an email is bad, blocking the user's flow on it
 * (e.g. blocking publish because the success email failed) is worse.
 *
 * Templates live inline as small HTML strings — legible, no images, no JS.
 *
 * Env:
 *   BREVO_API_KEY          (required to send)
 *   EMAIL_FROM             (defaults to "Z-Level <hello@zlevel.app>")
 *   NEXT_PUBLIC_APP_URL    (used for absolute links in templates)
 */

const FROM = process.env.EMAIL_FROM || 'Z-Level <hello@zlevel.app>'
const APP = process.env.NEXT_PUBLIC_APP_URL || 'https://zlevel.app'

/** Parse `Name <email>` (or a bare address) into Brevo's sender shape. */
function sender(): { name: string; email: string } {
  const m = FROM.match(/^\s*(.*?)\s*<([^>]+)>\s*$/)
  if (m) return { name: m[1] || 'Z-Level', email: m[2] }
  return { name: 'Z-Level', email: FROM.trim() }
}

async function send(to: string, subject: string, html: string): Promise<void> {
  const key = process.env.BREVO_API_KEY
  if (!key) return
  try {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': key, 'Content-Type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender: sender(), to: [{ email: to }], subject, htmlContent: html }),
    })
    if (!res.ok) {
      const body = await res.text().catch(() => '')
      console.warn(`[email] Brevo ${res.status} (${subject}): ${body.slice(0, 200)}`)
    }
  } catch (err) {
    console.warn(`[email] send failed (${subject}):`, err)
  }
}

/* ─── Welcome ─── */
/**
 * Send the welcome once. Returns true if it was sent (caller can log /
 * track), false if the user was already welcomed. Idempotent — multiple
 * concurrent calls won't double-send because the UPDATE filters on
 * `welcomed_at IS NULL`.
 */
export async function maybeSendWelcome(userId: string, email: string | null | undefined): Promise<boolean> {
  if (!email) return false
  const admin = createAdminSupabase()
  const { data, error } = await admin
    .from('profiles')
    .update({ welcomed_at: new Date().toISOString() })
    .eq('id', userId)
    .is('welcomed_at', null)
    .select('id')
  if (error || !data?.length) return false

  await send(email, 'Welcome to Z-Level', welcomeHtml())
  return true
}

/* ─── Generation complete ─── */
export async function sendGenerationComplete(email: string, opts: { projectId: string; brandName?: string | null; url?: string | null }): Promise<void> {
  const subject = opts.brandName ? `${opts.brandName} is ready` : 'Your site is ready'
  await send(email, subject, generationCompleteHtml(opts))
}

/* ─── Low credits (≤10) ─── */
/**
 * Throttled: at most one low-credit email per 24h per user. Caller passes
 * the new balance after a deduction; we send only on the first crossing.
 */
export async function maybeSendLowCredits(userId: string, email: string | null | undefined, balance: number): Promise<boolean> {
  if (!email || balance > 10) return false
  const admin = createAdminSupabase()
  const cutoff = new Date(Date.now() - 24 * 60 * 60_000).toISOString()
  const { data, error } = await admin
    .from('profiles')
    .update({ low_credit_emailed_at: new Date().toISOString() })
    .eq('id', userId)
    .or(`low_credit_emailed_at.is.null,low_credit_emailed_at.lt.${cutoff}`)
    .select('id')
  if (error || !data?.length) return false

  await send(email, 'Running low on credits', lowCreditsHtml(balance))
  return true
}

/* ─── Domain verified ─── */
export async function sendDomainVerified(email: string, domain: string, slug: string): Promise<void> {
  await send(email, `${domain} is verified`, domainVerifiedHtml(domain, slug))
}

/* ─── Site published (lifecycle: celebrate + nudge sharing/remix) ─── */
export async function sendSitePublished(email: string, opts: { url: string; brandName?: string | null }): Promise<void> {
  await send(email, opts.brandName ? `${opts.brandName} is live` : 'Your site is live', sitePublishedHtml(opts))
}

/* ─── Abandoned-generation nudge ───
 * DISABLED by policy: only transactional/important email is sent. This is a
 * marketing-style re-engagement nudge, so it deliberately no-ops. The
 * lifecycle cron keeps calling it (harmless) so re-enabling is one line. */
export async function sendAbandonedNudge(_email: string, _opts: { projectId: string; brandName?: string | null }): Promise<void> {
  return
}

/* ─── New lead captured on a published site ─── */
export async function sendNewLead(
  email: string,
  opts: { projectId: string; brandName?: string | null; lead: { name: string; email: string; message: string } },
): Promise<void> {
  const who = opts.lead.name || opts.lead.email || 'Someone'
  const subject = opts.brandName ? `New lead for ${opts.brandName}: ${who}` : `New lead: ${who}`
  await send(email, subject, newLeadHtml(opts))
}

function newLeadHtml(opts: { projectId: string; brandName?: string | null; lead: { name: string; email: string; message: string } }): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const l = opts.lead
  return `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#111">
  <h2 style="font-size:18px;margin:0 0 16px">New lead${opts.brandName ? ` for ${esc(opts.brandName)}` : ''}</h2>
  <table style="width:100%;border-collapse:collapse;font-size:14px">
    ${l.name ? `<tr><td style="padding:6px 12px 6px 0;color:#888;vertical-align:top">Name</td><td style="padding:6px 0">${esc(l.name)}</td></tr>` : ''}
    ${l.email ? `<tr><td style="padding:6px 12px 6px 0;color:#888;vertical-align:top">Email</td><td style="padding:6px 0"><a href="mailto:${esc(l.email)}">${esc(l.email)}</a></td></tr>` : ''}
    ${l.message ? `<tr><td style="padding:6px 12px 6px 0;color:#888;vertical-align:top">Message</td><td style="padding:6px 0;white-space:pre-wrap">${esc(l.message)}</td></tr>` : ''}
  </table>
  <p style="margin:20px 0 0"><a href="${APP}/studio?p=${opts.projectId}" style="font-size:13px">View all leads in the studio →</a></p>
</div>`
}

/* ═══════════════════════════════════════════════════════
   Templates — kept inline. legible, no images / JS / tracking.
   ═══════════════════════════════════════════════════════ */

const baseStyles = `
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, system-ui, sans-serif; background: #0a0a0a; color: rgba(255,255,255,0.85); margin: 0; padding: 32px; }
  .wrap { max-width: 540px; margin: 0 auto; }
  h1 { font-size: 22px; margin: 0 0 16px; font-weight: 600; }
  p { font-size: 14px; line-height: 1.7; color: rgba(255,255,255,0.7); margin: 0 0 14px; }
  .btn { display: inline-block; padding: 12px 24px; background: #fff; color: #000; border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 13px; margin-top: 8px; }
  .meta { font-size: 11px; color: rgba(255,255,255,0.35); margin-top: 32px; padding-top: 16px; border-top: 1px solid rgba(255,255,255,0.06); }
  code { background: rgba(255,255,255,0.06); padding: 1px 6px; border-radius: 4px; font-family: ui-monospace, monospace; font-size: 12px; }
`

const shell = (inner: string) => `<!doctype html><html><head><meta charset="utf-8"><style>${baseStyles}</style></head><body><div class="wrap">${inner}<p class="meta">Z-Level · <a style="color:rgba(255,255,255,0.4)" href="${APP}">${APP.replace(/^https?:\/\//, '')}</a></p></div></body></html>`

function welcomeHtml(): string {
  return shell(`
    <h1>Welcome to Z-Level</h1>
    <p>Turn a prompt into a cinematic, scroll-driven 3D website — with real, exportable code.</p>
    <p><strong>How it works:</strong></p>
    <p>1. Describe what you want · 2. Review the plan (free) · 3. Approve the keyframes · 4. Edit copy &amp; sections · 5. Publish to your subdomain or push to GitHub.</p>
    <p><a class="btn" href="${APP}/dashboard">Start your first project</a></p>
    <p style="font-size:12px;color:rgba(255,255,255,0.45)">Tip: invite a friend from the billing page — you both get bonus credits.</p>
  `)
}

function sitePublishedHtml(opts: { url: string; brandName?: string | null }): string {
  return shell(`
    <h1>${opts.brandName ? `${opts.brandName} is live 🎉` : 'Your site is live 🎉'}</h1>
    <p>It's published and shareable at <code>${opts.url}</code>.</p>
    <p><a class="btn" href="${opts.url}">View your site</a></p>
    <p>Share the link anywhere — and from your billing page you can invite friends for bonus credits.</p>
    <p><a style="color:rgba(255,255,255,0.5)" href="${APP}/dashboard">Build another →</a></p>
  `)
}

function abandonedNudgeHtml(opts: { projectId: string; brandName?: string | null }): string {
  return shell(`
    <h1>${opts.brandName ? `Finish ${opts.brandName}?` : 'Pick up where you left off'}</h1>
    <p>Your build is waiting at the approval step — a couple of clicks from a published, cinematic 3D site.</p>
    <p><a class="btn" href="${APP}/studio?p=${opts.projectId}">Resume your build</a></p>
  `)
}

function generationCompleteHtml(opts: { projectId: string; brandName?: string | null; url?: string | null }): string {
  const link = opts.url || `${APP}/studio?p=${opts.projectId}`
  return shell(`
    <h1>${opts.brandName ? `${opts.brandName} is ready` : 'Your site is ready'}</h1>
    <p>The pipeline just finished generating your 3D scroll site. Take a look — edit copy and sections inline, or publish straight to your subdomain.</p>
    <p><a class="btn" href="${APP}/studio?p=${opts.projectId}">Open editor</a></p>
    ${opts.url ? `<p>Already published at <code>${opts.url}</code>.</p>` : ''}
  `)
}

function lowCreditsHtml(balance: number): string {
  return shell(`
    <h1>You have ${balance} credit${balance === 1 ? '' : 's'} left</h1>
    <p>Not a problem yet, but once you run out you can't start new generations. Top up so you don't get stuck mid-build.</p>
    <p><a class="btn" href="${APP}/billing">Buy more credits</a></p>
  `)
}

function domainVerifiedHtml(domain: string, slug: string): string {
  return shell(`
    <h1>${domain} is verified ✓</h1>
    <p>Your site is now serving at <code>https://${domain}</code>. The subdomain at <code>${slug}.zlevel.app</code> keeps working too — both point to the same project.</p>
    <p><a class="btn" href="https://${domain}">Visit your site</a></p>
  `)
}
