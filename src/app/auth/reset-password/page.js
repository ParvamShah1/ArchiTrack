'use client'

import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import { Eye, EyeOff, ShieldCheck } from 'lucide-react'

const interStyle = { fontFamily: 'var(--font-inter), "Helvetica Neue", Helvetica, Arial, sans-serif' }

export default function ResetPasswordPage() {
  const router = useRouter()
  const supabase = createClient()

  const [checking, setChecking] = useState(true)
  const [hasSession, setHasSession] = useState(false)
  const [email, setEmail] = useState('')
  // Invite links land here with ?invite=1 — same form, welcome wording.
  // Read from window (not useSearchParams) to avoid needing a Suspense boundary.
  const [isInvite, setIsInvite] = useState(false)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  // The callback route exchanged the recovery code for a session before
  // sending the user here — no session means the link was bad or expired.
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setIsInvite(new URLSearchParams(window.location.search).get('invite') === '1')
      setHasSession(!!data?.user)
      setEmail(data?.user?.email || '')
      setChecking(false)
    })
  }, [supabase])

  async function handleSubmit(e) {
    e.preventDefault()
    setError(null)

    if (password.length < 6) return setError('Password must be at least 6 characters')
    if (password !== confirm) return setError('Passwords do not match')

    setSaving(true)
    const { error: updateError } = await supabase.auth.updateUser({ password })
    setSaving(false)

    if (updateError) return setError(updateError.message)

    router.push('/dashboard')
    router.refresh()
  }

  const inputClass = 'w-full px-4 py-3 bg-[#131315] border border-white/10 text-[#FAFAFA] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#DFFC7F] focus:border-transparent placeholder-[#6B6B6B] transition-all'

  return (
    <div className="min-h-screen bg-[#0B0B0C] text-[#FAFAFA] flex items-center justify-center px-4 py-12" style={interStyle}>
      <div className="w-full max-w-md">
        <div className="bg-[#18181B] border border-white/10 rounded-2xl p-7 sm:p-8">
          <div className="flex items-center gap-3 mb-6">
            <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#DFFC7F]/10 text-[#DFFC7F]">
              <ShieldCheck size={20} />
            </span>
            <h1 className="text-xl font-bold tracking-tight">
              {isInvite ? 'Welcome! Set your password' : 'Set a new password'}
            </h1>
          </div>

          {isInvite && hasSession && (
            <p className="text-sm text-[#C9C7C7] -mt-2 mb-6">
              You&apos;ll use this password with <span className="text-[#FAFAFA] font-medium">{email}</span> to log in.
              Next, you&apos;ll set up your business details.
            </p>
          )}

          {checking ? (
            <p className="text-sm text-[#C9C7C7]">Checking your link...</p>
          ) : !hasSession ? (
            <div className="space-y-4">
              <p className="text-sm text-[#C9C7C7]">
                {isInvite
                  ? 'This invite link is invalid, expired, or has already been used. Ask the person who invited you to send a new one, or use "Forgot password" on the login page.'
                  : 'This reset link is invalid, expired, or has already been used. Ask for a new password reset email and try again.'}
              </p>
              <Link
                href="/login"
                className="block w-full text-center bg-[#DFFC7F] text-[#131315] py-3 rounded-xl font-semibold hover:opacity-90 transition-opacity"
              >
                Back to login
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className="block text-xs font-semibold mb-2 text-[#C9C7C7] uppercase tracking-wider">
                  New Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    autoComplete="new-password"
                    className={`${inputClass} pr-12`}
                    placeholder="At least 6 characters"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(v => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-11 h-11 text-[#6B6B6B] hover:text-[#FAFAFA] transition-colors"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-2 text-[#C9C7C7] uppercase tracking-wider">
                  Confirm Password
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  required
                  autoComplete="new-password"
                  className={inputClass}
                  placeholder="Re-enter the password"
                />
              </div>

              {error && (
                <div className="bg-red-500/10 border border-red-500/30 text-red-300 px-4 py-3 rounded-xl text-sm">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full bg-[#DFFC7F] text-[#131315] py-3 rounded-xl font-semibold hover:opacity-90 transition-opacity disabled:opacity-50"
              >
                {saving ? 'Saving...' : isInvite ? 'Set Password & Continue' : 'Update Password'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
