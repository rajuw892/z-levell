'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  const supabase = createClient()

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/reset-password`,
    })
    if (error) { setError(error.message); setLoading(false) }
    else setSent(true)
  }

  if (sent) {
    return (
      <div className="min-h-screen flex items-center justify-center px-6" style={{ background: '#131314' }}>
        <div className="text-center max-w-sm">
          <div className="w-12 h-12 rounded-full bg-tertiary/20 flex items-center justify-center mx-auto mb-4">
            <span className="material-symbols-outlined text-tertiary">mail</span>
          </div>
          <h2 className="text-xl font-bold font-headline mb-2">Check your email</h2>
          <p className="text-zinc-400 text-sm">We sent a password reset link to <strong className="text-zinc-200">{email}</strong>. Click it to set a new password.</p>
          <a href="/login" className="text-tertiary text-xs font-bold hover:underline mt-6 inline-block">Back to Sign In</a>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-6" style={{ background: '#131314' }}>
      <div className="w-full max-w-sm">
        <div className="text-center mb-10">
          <a href="/" className="text-2xl font-black tracking-tighter font-headline text-zinc-100 inline-block mb-2">Z-Level</a>
          <p className="text-zinc-500 text-sm">Reset your password</p>
        </div>

        <form onSubmit={handleReset} className="space-y-4">
          <div>
            <label className="text-[11px] text-zinc-500 block mb-1.5">Email</label>
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} required
              className="w-full bg-surface-container-lowest border border-outline-variant/10 rounded-lg px-4 py-3 text-sm text-on-surface focus:ring-1 focus:ring-tertiary placeholder:text-zinc-600"
              placeholder="you@example.com" />
          </div>
          {error && <p className="text-red-400 text-xs">{error}</p>}
          <button type="submit" disabled={loading}
            className="w-full bg-gradient-to-br from-primary to-primary-container py-3 rounded-lg text-on-primary font-bold text-sm tracking-tight active:scale-95 transition-all disabled:opacity-50">
            {loading ? 'Sending...' : 'Send Reset Link'}
          </button>
        </form>

        <p className="text-center text-zinc-500 text-xs mt-6">
          Remember your password? <a href="/login" className="text-tertiary font-bold hover:underline">Sign In</a>
        </p>
      </div>
    </div>
  )
}
