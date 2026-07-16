import { NextRequest, NextResponse } from 'next/server'
import { createAdminSupabase } from '@/lib/supabase/server'
import { checkIpRateLimit, getClientIp } from '@/lib/rate-limit'
import { sendNewLead } from '@/lib/email'
import { captureServer } from '@/lib/posthog-server'

/**
 * Public lead capture (forms sprint).
 *
 * Generated sites POST their contact forms to the relative path `api/lead`.
 * On a published site that resolves to `https://{slug}.zlevel.app/api/lead`,
 * which middleware rewrites to `/_sites/{slug}/api/lead` — this route. Same
 * origin as the site, so no CORS. The static-segment path wins over the
 * `[[...path]]` file-serving catch-all.
 *
 * Unauthenticated by design (visitors submit it), so: IP rate-limited,
 * payload length-capped, project must be public, and the insert runs with
 * the service role — there is no anon insert policy on `leads`.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await params

    const rl = await checkIpRateLimit(getClientIp(req), 'lead')
    if (!rl.ok) {
      return NextResponse.json({ error: rl.reason }, { status: 429, headers: { 'Retry-After': String(rl.retryAfter) } })
    }

    const body = await req.json().catch(() => null) as
      | { name?: unknown; email?: unknown; message?: unknown; page?: unknown; company?: unknown }
      | null
    if (!body) return NextResponse.json({ error: 'Invalid request' }, { status: 400 })

    // Honeypot: the generated form ships a visually-hidden "company" field.
    // Bots fill it; humans never see it. Pretend success so bots move on.
    if (typeof body.company === 'string' && body.company.trim() !== '') {
      return NextResponse.json({ ok: true })
    }

    const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
    const lead = {
      name: str(body.name, 200),
      email: str(body.email, 320),
      message: str(body.message, 5000),
      page: str(body.page, 300),
    }
    if (!lead.email && !lead.message) {
      return NextResponse.json({ error: 'Say something — an email or a message.' }, { status: 400 })
    }

    const admin = createAdminSupabase()
    const { data: project } = await admin
      .from('projects')
      .select('id, user_id, is_public, spec')
      .ilike('slug', slug)
      .single()
    if (!project || !project.is_public) {
      return NextResponse.json({ error: 'Site not found' }, { status: 404 })
    }

    const { error: insErr } = await admin.from('leads').insert({ project_id: project.id, ...lead })
    if (insErr) throw insErr

    captureServer(project.user_id, 'lead_captured', { projectId: project.id, page: lead.page })

    // Notify the owner — fire-and-forget, never blocks the visitor's submit.
    if (project.user_id) {
      void admin.auth.admin.getUserById(project.user_id).then(({ data }) => {
        const email = data?.user?.email
        if (!email) return
        const brandName = (project.spec as { brandName?: string } | null)?.brandName ?? null
        return sendNewLead(email, { projectId: project.id, brandName, lead })
      }).catch(() => {})
    }

    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[lead] capture failed:', err)
    return NextResponse.json({ error: 'Something went wrong — please try again.' }, { status: 500 })
  }
}
