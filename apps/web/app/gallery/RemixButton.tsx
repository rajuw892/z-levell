'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

/**
 * Remix = fork a published site's brief into the viewer's own account (the
 * viral verb). Signup-gated: anonymous viewers are sent to login first, then
 * land in the studio on a freshly-generated plan for the same idea.
 */
export function RemixButton({ projectId }: { projectId: string }) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)

  const remix = async () => {
    if (loading) return
    setLoading(true)
    try {
      const r = await fetch(`/api/project/${projectId}/fork`, { method: 'POST' })
      if (r.status === 401) { router.push('/login?redirect=/gallery'); return }
      const d = await r.json().catch(() => ({}))
      if (d.code === 'INSUFFICIENT_CREDITS') { router.push('/billing'); return }
      if (d.projectId) { router.push(d.redirectUrl || `/studio?p=${d.projectId}`); return }
      setLoading(false)
    } catch {
      setLoading(false)
    }
  }

  return (
    <button
      onClick={remix}
      disabled={loading}
      className="px-3 py-1.5 rounded-lg text-[12px] font-semibold transition-all active:scale-95 disabled:opacity-60"
      style={{ background: 'linear-gradient(135deg,#2e5bff,#00dbe9)', color: '#001356' }}
    >
      {loading ? 'Remixing…' : 'Remix'}
    </button>
  )
}
