'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createAuthUser, inviteUser } from '@/app/actions/admin'
import { Sparkles, UserPlus, Mail, KeyRound } from 'lucide-react'

export default function NewUserForm() {
  const router = useRouter()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)
  const [celebration, setCelebration] = useState(null)
  // celebration shape: { email, existing, invited }
  // 'invite' → they get an email and set their own password from their device.
  // 'password' → old flow: admin types the password (fallback if email fails).
  const [mode, setMode] = useState('invite')

  async function handleSubmit(e) {
    e.preventDefault()
    setError(null)
    setSubmitting(true)

    const formData = new FormData(e.target)
    const email = formData.get('email')
    const result = mode === 'invite' ? await inviteUser(formData) : await createAuthUser(formData)

    if (result.error) {
      setError(result.error)
      setSubmitting(false)
      return
    }

    setSubmitting(false)
    setCelebration({ email, existing: !!result.existing, invited: mode === 'invite' })
    e.target.reset()
  }

  // Fire confetti when celebration is shown (skip for "already exists" no-op)
  useEffect(() => {
    if (!celebration || celebration.existing) return
    let cancelled = false
    ;(async () => {
      const { default: confetti } = await import('canvas-confetti')
      if (cancelled) return

      const limeColors = ['#DFFC7F', '#FDFF9D', '#C1DE61', '#A8D14E', '#FFFFFF']

      // Initial burst from the centre
      confetti({
        particleCount: 140,
        spread: 90,
        startVelocity: 45,
        origin: { y: 0.55 },
        colors: limeColors,
      })

      // Two diagonal cannons fan in from the sides for ~1.2s
      const end = Date.now() + 1200
      const frame = () => {
        if (Date.now() > end || cancelled) return
        confetti({ particleCount: 6, angle: 60, spread: 55, origin: { x: 0, y: 0.7 }, colors: limeColors })
        confetti({ particleCount: 6, angle: 120, spread: 55, origin: { x: 1, y: 0.7 }, colors: limeColors })
        requestAnimationFrame(frame)
      }
      frame()
    })()
    return () => { cancelled = true }
  }, [celebration])

  if (celebration) {
    return (
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-10 max-w-xl text-center relative overflow-hidden">
        <div className="absolute inset-0 -z-0 opacity-20 pointer-events-none" style={{
          background: 'radial-gradient(circle at center, #DFFC7F 0%, transparent 60%)',
        }} />

        <div className="relative">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-brand/15 mb-5">
            <Sparkles size={28} className="text-brand" />
          </div>

          {celebration.existing ? (
            <>
              <h2 className="text-2xl font-bold text-white mb-2">{celebration.email} already exists</h2>
              <p className="text-[#C9C7C7] text-sm max-w-sm mx-auto">
                No new account was created and no email was sent. The existing user can sign in with their current password, or use &ldquo;Forgot password&rdquo; on the login page.
              </p>
            </>
          ) : (
            <>
              <h2 className="text-3xl font-bold text-white mb-2">Congrats!</h2>
              <p className="text-brand font-semibold text-lg mb-3">
                You&apos;ve just uplifted your business.
              </p>
              {celebration.invited ? (
                <p className="text-[#C9C7C7] text-sm max-w-sm mx-auto">
                  Invite sent to <span className="font-mono text-white">{celebration.email}</span>. When they open the link on their own device, they&apos;ll set their password and then their business details on <span className="font-mono text-brand">/onboard</span>.
                </p>
              ) : (
                <p className="text-[#C9C7C7] text-sm max-w-sm mx-auto">
                  <span className="font-mono text-white">{celebration.email}</span> can now sign in. They&apos;ll be guided to <span className="font-mono text-brand">/onboard</span> on first login to set up their business.
                </p>
              )}
            </>
          )}

          <div className="mt-7 flex justify-center gap-3">
            <button
              onClick={() => setCelebration(null)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-brand hover:bg-brand-dark text-brand-contrast text-sm font-semibold transition-colors"
            >
              <UserPlus size={16} />
              Create another
            </button>
            <button
              onClick={() => router.push('/admin/users')}
              className="px-5 py-2.5 rounded-full bg-white/5 hover:bg-white/10 text-sm font-medium text-[#FAFAFA] transition-colors"
            >
              See all users
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 md:p-8 space-y-5 max-w-xl">
      <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#131315] border border-white/10">
        {[
          { id: 'invite', label: 'Send invite email', icon: Mail },
          { id: 'password', label: 'Set password myself', icon: KeyRound },
        ].map(opt => (
          <button
            key={opt.id}
            type="button"
            onClick={() => { setMode(opt.id); setError(null) }}
            className={`inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
              mode === opt.id ? 'bg-brand text-brand-contrast' : 'text-[#C9C7C7] hover:text-white'
            }`}
          >
            <opt.icon size={15} />
            {opt.label}
          </button>
        ))}
      </div>

      <p className="text-xs text-[#C9C7C7]">
        {mode === 'invite'
          ? 'They get an email with a link. They choose their own password and fill in their business details from their own device.'
          : 'You choose the password and share it with them. Use this if the invite email isn\'t reaching them.'}
      </p>

      <Field label="Email" name="email" type="email" required placeholder="owner@example.com" />
      {mode === 'password' && (
        <Field label="Password" name="password" type="password" required placeholder="Minimum 6 characters" />
      )}

      {error && (
        <div className="px-4 py-3 bg-red-500/10 border border-red-500/30 rounded-xl text-sm text-red-300">
          {error}
        </div>
      )}

      <div className="flex justify-end gap-3 pt-2">
        <button
          type="button"
          onClick={() => router.push('/admin/users')}
          className="px-5 py-2.5 rounded-full bg-white/5 hover:bg-white/10 text-sm font-medium text-[#FAFAFA] transition-colors"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="px-5 py-2.5 rounded-full bg-brand hover:bg-brand-dark text-brand-contrast text-sm font-semibold transition-colors disabled:opacity-50"
        >
          {submitting
            ? (mode === 'invite' ? 'Sending...' : 'Creating...')
            : (mode === 'invite' ? 'Send Invite' : 'Create User')}
        </button>
      </div>
    </form>
  )
}

function Field({ label, name, type = 'text', required, placeholder }) {
  return (
    <div>
      <label className="block text-xs font-semibold text-[#C9C7C7] uppercase tracking-wider mb-1.5">
        {label}{required && <span className="text-red-400 ml-1">*</span>}
      </label>
      <input
        type={type}
        name={name}
        required={required}
        placeholder={placeholder}
        className="w-full px-4 py-2.5 bg-[#131315] border border-white/10 text-[#FAFAFA] rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent placeholder-[#6B6B6B] text-sm transition-all"
      />
    </div>
  )
}
