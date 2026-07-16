'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

export default function ResetPasswordPage() {
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)

  const supabase = createClient()

  useEffect(() => {
    // Supabase sends the recovery token via URL hash — the client lib picks it up automatically
    supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setReady(true)
    })
  }, [supabase.auth])

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (password !== confirm) { setError('Passwords do not match'); return }
    if (password.length < 6) { setError('Password must be at least 6 characters'); return }
    setLoading(true)
    setError('')
    const { error } = await supabase.auth.updateUser({ password })
    if (error) { setError(error.message); setLoading(false) }
    else router.push('/dashboard')
  }

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center px-6" style={{ background: '#131314' }}>
        <div className="text-center max-w-sm">
          <div className="w-8 h-8 border-2 border-tertiary border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-zinc-400 text-sm">Verifying reset link...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-6" style={{ background: '#131314' }}>
      <div className="w-full max-w-sm">
        <div className="text-center mb-10">
          <a href="/" className="text-2xl font-black tracking-tighter font-headline text-zinc-100 inline-block mb-2">Z-Level</a>
          <p className="text-zinc-500 text-sm">Set a new password</p>
        </div>

        <form onSubmit={handleUpdate} className="space-y-4">
          <div>
            <label className="text-[11px] text-zinc-500 block mb-1.5">New Password</label>
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={6}
              className="w-full bg-surface-container-lowest border border-outline-variant/10 rounded-lg px-4 py-3 text-sm text-on-surface focus:ring-1 focus:ring-tertiary placeholder:text-zinc-600"
              placeholder="Min 6 characters" />
          </div>
          <div>
            <label className="text-[11px] text-zinc-500 block mb-1.5">Confirm Password</label>
            <input type="password" value={confirm} onChange={e => setConfirm(e.target.value)} required minLength={6}
              className="w-full bg-surface-container-lowest border border-outline-variant/10 rounded-lg px-4 py-3 text-sm text-on-surface focus:ring-1 focus:ring-tertiary placeholder:text-zinc-600"
              placeholder="Confirm your password" />
          </div>
          {error && <p className="text-red-400 text-xs">{error}</p>}
          <button type="submit" disabled={loading}
            className="w-full bg-gradient-to-br from-primary to-primary-container py-3 rounded-lg text-on-primary font-bold text-sm tracking-tight active:scale-95 transition-all disabled:opacity-50">
            {loading ? 'Updating...' : 'Update Password'}
          </button>
        </form>
      </div>
    </div>
  )
}
