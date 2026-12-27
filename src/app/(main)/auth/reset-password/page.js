'use client'

import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import { Eye, EyeOff } from 'lucide-react'
import AuthShell, { authField, authButton } from '@/app/(main)/login/auth-shell'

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

  return (
    <AuthShell
      title={isInvite ? 'Set your password' : 'Set a new password'}
      back={checking || isInvite ? undefined : hasSession ? '/dashboard/account' : '/login'}
    >
      {isInvite && hasSession && (
        <p className="muted">
          You&apos;ll use this password with <span className="font-semibold text-[#131315] dark:text-[#FAFAFA] break-all">{email}</span> to log in.
          Next, you&apos;ll set up your business details.
        </p>
      )}

      {checking ? (
        <p className="muted" role="status">Checking your link…</p>
      ) : !hasSession ? (
        <>
          <p className="muted">
            {isInvite
              ? 'This invite link is invalid, expired, or has already been used. Ask the person who invited you to send a new one, or use "Forgot password" on the login page.'
              : 'This reset link is invalid, expired, or has already been used. Ask for a new password reset email and try again.'}
          </p>
          <Link href="/login" className={authButton}>
            Back to login
          </Link>
        </>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label htmlFor="new_password" className="field-label">New password</label>
            <div className="relative">
              <input
                id="new_password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="new-password"
                className={`${authField} pr-14`}
                placeholder="At least 6 characters"
              />
              <button
                type="button"
                onClick={() => setShowPassword(v => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="btn-icon-plain absolute right-1 top-1/2 -translate-y-1/2"
              >
                {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="confirm_password" className="field-label">Confirm password</label>
            <input
              id="confirm_password"
              type={showPassword ? 'text' : 'password'}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
              autoComplete="new-password"
              className={authField}
              placeholder="Type it again"
            />
          </div>

          {error && <p role="alert" className="status-bad">{error}</p>}

          <button type="submit" disabled={saving} className={authButton}>
            {saving ? 'Saving…' : isInvite ? 'Set password and continue' : 'Update password'}
          </button>
        </form>
      )}
    </AuthShell>
  )
}
