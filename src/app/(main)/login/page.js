'use client'

import { createClient } from '@/lib/supabase/client'
import { useRouter, useSearchParams } from 'next/navigation'
import { useState, useEffect, Suspense } from 'react'
import Link from 'next/link'
import { Eye, EyeOff } from 'lucide-react'
import AuthShell, { authField, authButton, authButtonSoft } from './auth-shell'

function LoginForm() {
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [mode, setMode] = useState('login')      // 'login' | 'forgot'
  const [resetSent, setResetSent] = useState(false)
  const [resetEmail, setResetEmail] = useState('')
  const router = useRouter()
  const searchParams = useSearchParams()
  const supabase = createClient()

  // The auth callback redirects back here with a message when a link fails
  useEffect(() => {
    const msg = searchParams.get('error')
    if (msg) setError(msg)
  }, [searchParams])

  async function handleForgotPassword(e) {
    e.preventDefault()
    setLoading(true)
    setError('')

    const { error: resetError } = await supabase.auth.resetPasswordForEmail(resetEmail, {
      redirectTo: `${window.location.origin}/auth/callback?next=/auth/reset-password`,
    })
    setLoading(false)

    if (resetError) setError(resetError.message)
    else setResetSent(true)
  }

  async function handleLogin(e) {
    e.preventDefault()
    setLoading(true)
    setError('')

    const formData = new FormData(e.target)
    const email = formData.get('email')
    const password = formData.get('password')

    const { error } = await supabase.auth.signInWithPassword({ email, password })

    if (error) {
      setError(error.message)
      setLoading(false)
    } else {
      // Always push to /dashboard. Middleware handles the rest:
      // - tenant member → loads the dashboard
      // - super-admin (no memberships) → middleware redirects to /admin
      router.push('/dashboard')
      router.refresh()
    }
  }

  const forgot = mode === 'forgot'

  return (
    <AuthShell
      title={forgot ? 'Reset password' : 'Log in'}
      sub={forgot ? (resetSent ? null : 'We will email you a link to set a new password.') : 'Welcome to ArchiTrack.'}
      back={forgot ? () => { setMode('login'); setResetSent(false); setError('') } : undefined}
      backLabel="Back to login"
    >
      {forgot ? (
        resetSent ? (
          <>
            <p className="muted">
              If an account exists for <span className="font-semibold text-[#131315] dark:text-[#FAFAFA] break-all">{resetEmail}</span>,
              a password reset link is on its way. The link works once and expires in an hour.
            </p>
            <button
              type="button"
              onClick={() => { setMode('login'); setResetSent(false); setError('') }}
              className={authButton}
            >
              Back to login
            </button>
          </>
        ) : (
          <form onSubmit={handleForgotPassword} className="flex flex-col gap-4">
            <div>
              <label htmlFor="reset_email" className="field-label">Email</label>
              <input
                id="reset_email"
                type="email"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                required
                autoComplete="email"
                className={authField}
                placeholder="you@example.com"
              />
            </div>

            {error && <p role="alert" className="status-bad">{error}</p>}

            <div className="action-bar md:mt-0">
              <button type="submit" disabled={loading || !resetEmail.trim()} className={`${authButton} md:!w-full`}>
                {loading ? 'Sending…' : 'Send link'}
              </button>
            </div>
          </form>
        )
      ) : (
        <form onSubmit={handleLogin} className="flex flex-col gap-4">
          <div>
            <label htmlFor="login_email" className="field-label">Email</label>
            <input
              id="login_email"
              type="email"
              name="email"
              required
              autoComplete="email"
              className={authField}
              placeholder="you@example.com"
            />
          </div>

          <div>
            <label htmlFor="login_password" className="field-label">Password</label>
            <div className="relative">
              <input
                id="login_password"
                type={showPassword ? 'text' : 'password'}
                name="password"
                required
                autoComplete="current-password"
                className={`${authField} pr-14`}
              />
              <button
                type="button"
                onClick={() => setShowPassword(v => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                title={showPassword ? 'Hide password' : 'Show password'}
                className="btn-icon-plain absolute right-1 top-1/2 -translate-y-1/2"
              >
                {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>
          </div>

          {error && <p role="alert" className="status-bad">{error}</p>}

          <button type="submit" disabled={loading} className={`${authButton} h-14 max-md:h-[46px]`}>
            {loading ? 'Logging in…' : 'Log in'}
          </button>

          <button
            type="button"
            onClick={() => { setMode('forgot'); setError(''); setResetSent(false) }}
            className={authButtonSoft}
          >
            Forgot password
          </button>
        </form>
      )}

      <p className="text-[15px] max-md:text-[13px] muted text-center">
        New here? After logging in you can <Link href="/onboard" className="link">set up a new business</Link>.
      </p>
    </AuthShell>
  )
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  )
}
