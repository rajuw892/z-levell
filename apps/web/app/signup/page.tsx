'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

// Cloudflare Turnstile. When this is unset the widget and the server-side check
// are both skipped (env-gated), so local dev needs no keys.
const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY

export default function SignupPage() {
  const router = useRouter()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [agreed, setAgreed] = useState(false)
  const [resending, setResending] = useState(false)
  const [resent, setResent] = useState(false)
  const [referralCode, setReferralCode] = useState('')

  const supabase = createClient()

  // Capture a referral code from ?ref=… so both users get bonus credits.
  useEffect(() => {
    const r = new URLSearchParams(window.location.search).get('ref')
    if (r) setReferralCode(r)
  }, [])

  // Load the Turnstile script once, only when a site key is configured.
  useEffect(() => {
    if (!TURNSTILE_SITE_KEY) return
    if (document.querySelector('script[data-turnstile]')) return
    const s = document.createElement('script')
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js'
    s.async = true
    s.defer = true
    s.setAttribute('data-turnstile', '')
    document.head.appendChild(s)
  }, [])

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    // When Turnstile is enabled, the widget injects a hidden input with the
    // solved token; require it before hitting the server.
    let captchaToken: string | undefined
    if (TURNSTILE_SITE_KEY) {
      captchaToken = (document.querySelector('[name="cf-turnstile-response"]') as HTMLInputElement | null)?.value || undefined
      if (!captchaToken) { setError('Please complete the captcha.'); setLoading(false); return }
    }

    // Create the account pre-confirmed via the server route, then sign in.
    const res = await fetch('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, name, captchaToken, referralCode: referralCode || undefined }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { setError(data.error || 'Signup failed'); setLoading(false); return }
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password })
    if (signInError) { setError(signInError.message); setLoading(false); return }
    router.push('/dashboard')
  }

  const handleOAuth = async (provider: 'google' | 'github') => {
    await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/auth/callback?redirect=/dashboard` },
    })
  }

  if (success) {
    return (
      <div className="min-h-screen flex items-center justify-center px-6" style={{ background: '#131314' }}>
        <div className="text-center max-w-sm">
          <div className="w-12 h-12 rounded-full bg-tertiary/20 flex items-center justify-center mx-auto mb-4">
            <span className="material-symbols-outlined text-tertiary">check</span>
          </div>
          <h2 className="text-xl font-bold font-headline mb-2">Check your email</h2>
          <p className="text-zinc-400 text-sm mb-6">We sent a confirmation link to <strong className="text-zinc-200">{email}</strong>. Click it to activate your account.</p>
          <button
            onClick={async () => {
              setResending(true)
              await supabase.auth.resend({ type: 'signup', email })
              setResending(false)
              setResent(true)
            }}
            disabled={resending || resent}
            className="text-tertiary text-xs font-bold hover:underline disabled:opacity-50"
          >
            {resent ? 'Email resent!' : resending ? 'Resending...' : 'Resend email'}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-6" style={{ background: '#131314' }}>
      <div className="w-full max-w-sm">
        <div className="text-center mb-10">
          <a href="/" className="text-2xl font-black tracking-tighter font-headline text-zinc-100 inline-block mb-2">Z-Level</a>
          <p className="text-zinc-500 text-sm">Create your account</p>
        </div>

        {/* OAuth */}
        <div className="flex flex-col gap-3 mb-6">
          <button onClick={() => handleOAuth('google')} className="w-full flex items-center justify-center gap-3 py-3 rounded-lg bg-surface-container border border-outline-variant/10 text-sm font-medium hover:bg-surface-container-high transition-colors">
            <svg width="18" height="18" viewBox="0 0 24 24"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
            Continue with Google
          </button>
          <button onClick={() => handleOAuth('github')} className="w-full flex items-center justify-center gap-3 py-3 rounded-lg bg-surface-container border border-outline-variant/10 text-sm font-medium hover:bg-surface-container-high transition-colors">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z"/></svg>
            Continue with GitHub
          </button>
        </div>

        <div className="flex items-center gap-3 mb-6">
          <div className="flex-1 h-px bg-outline-variant/10" />
          <span className="text-[10px] uppercase tracking-widest text-zinc-600">or</span>
          <div className="flex-1 h-px bg-outline-variant/10" />
        </div>

        {/* Email/Password */}
        <form onSubmit={handleSignup} className="space-y-4">
          <div>
            <label className="text-[11px] text-zinc-500 block mb-1.5">Name</label>
            <input type="text" value={name} onChange={e => setName(e.target.value)} required
              className="w-full bg-surface-container-lowest border border-outline-variant/10 rounded-lg px-4 py-3 text-sm text-on-surface focus:ring-1 focus:ring-tertiary placeholder:text-zinc-600"
              placeholder="Your name" />
          </div>
          <div>
            <label className="text-[11px] text-zinc-500 block mb-1.5">Email</label>
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} required
              className="w-full bg-surface-container-lowest border border-outline-variant/10 rounded-lg px-4 py-3 text-sm text-on-surface focus:ring-1 focus:ring-tertiary placeholder:text-zinc-600"
              placeholder="you@example.com" />
          </div>
          <div>
            <label className="text-[11px] text-zinc-500 block mb-1.5">Password</label>
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={6}
              className="w-full bg-surface-container-lowest border border-outline-variant/10 rounded-lg px-4 py-3 text-sm text-on-surface focus:ring-1 focus:ring-tertiary placeholder:text-zinc-600"
              placeholder="Min 6 characters" />
          </div>
          <label className="flex items-start gap-2 cursor-pointer">
            <input type="checkbox" checked={agreed} onChange={e => setAgreed(e.target.checked)}
              className="mt-0.5 rounded border-outline-variant/10 bg-surface-container-lowest text-tertiary focus:ring-tertiary" />
            <span className="text-[11px] text-zinc-500">I agree to the <a href="/terms" className="text-tertiary hover:underline">Terms of Service</a> and <a href="/privacy" className="text-tertiary hover:underline">Privacy Policy</a></span>
          </label>
          {TURNSTILE_SITE_KEY && <div className="cf-turnstile" data-sitekey={TURNSTILE_SITE_KEY} data-theme="dark" />}
          {error && <p className="text-red-400 text-xs">{error}</p>}
          <button type="submit" disabled={loading || !agreed}
            className="w-full bg-gradient-to-br from-primary to-primary-container py-3 rounded-lg text-on-primary font-bold text-sm tracking-tight active:scale-95 transition-all disabled:opacity-50">
            {loading ? 'Creating account...' : 'Create Account'}
          </button>
        </form>

        <p className="text-center text-zinc-500 text-xs mt-6">
          Already have an account? <a href="/login" className="text-tertiary font-bold hover:underline">Sign In</a>
        </p>
      </div>
    </div>
  )
}
