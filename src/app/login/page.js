'use client'

import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Eye, EyeOff } from 'lucide-react'

const interStyle = { fontFamily: 'var(--font-inter), "Helvetica Neue", Helvetica, Arial, sans-serif' }
const headingStyle = { ...interStyle, letterSpacing: '-0.035em' }

export default function LoginPage() {
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const router = useRouter()
  const supabase = createClient()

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

  return (
    <div className="min-h-screen bg-[#131315] text-[#FAFAFA] flex flex-col" style={interStyle}>
      {/* Top bar */}
      <div className="px-4 sm:px-6 lg:px-10 py-4 sm:py-6 flex items-center justify-between">
        <Link href="/" className="flex items-center hover:opacity-80 transition-opacity">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/architrack-wordmark.png" alt="ArchiTrack" className="h-10 sm:h-12 w-auto" />
        </Link>
        <Link href="/" className="hidden sm:inline-flex items-center gap-2 text-sm text-[#C9C7C7] hover:text-[#FAFAFA] transition-colors">
          <ArrowLeft size={16} />
          Back to home
        </Link>
      </div>

      {/* Body */}
      <div className="flex-1 flex items-center justify-center px-4 sm:px-6 py-12 relative overflow-hidden">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 -z-0 w-[600px] h-[400px] rounded-full blur-[140px] opacity-15" style={{ background: '#DFFC7F' }} />

        <div className="relative w-full max-w-md">
          <div className="text-center mb-8">
            <h1 className="text-3xl sm:text-4xl font-bold mb-3" style={headingStyle}>
              Welcome back
            </h1>
            <p className="text-[#C9C7C7] text-sm">
              Sign in to manage your business
            </p>
          </div>

          <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-7 sm:p-8">
            <form onSubmit={handleLogin} className="space-y-5">
              <div>
                <label className="block text-xs font-semibold mb-2 text-[#C9C7C7] uppercase tracking-wider">
                  Email
                </label>
                <input
                  type="email"
                  name="email"
                  required
                  autoComplete="email"
                  className="w-full px-4 py-3 bg-[#131315] border border-white/10 text-[#FAFAFA] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#DFFC7F] focus:border-transparent placeholder-[#6B6B6B] transition-all"
                  placeholder="you@example.com"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-2 text-[#C9C7C7] uppercase tracking-wider">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    name="password"
                    required
                    autoComplete="current-password"
                    className="w-full px-4 py-3 pr-12 bg-[#131315] border border-white/10 text-[#FAFAFA] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#DFFC7F] focus:border-transparent placeholder-[#6B6B6B] transition-all"
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(v => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    title={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-11 h-11 text-[#6B6B6B] hover:text-[#FAFAFA] transition-colors"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="bg-red-500/10 border border-red-500/30 text-red-300 px-4 py-3 rounded-xl text-sm">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-[#DFFC7F] hover:bg-[#cdee69] text-[#131315] py-3 rounded-full font-semibold transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
          </div>

          <p className="text-center text-xs text-[#6B6B6B] mt-6">
            New here? After signing in, you can <Link href="/onboard" className="text-[#DFFC7F] hover:underline">set up a new business</Link>.
          </p>
        </div>
      </div>
    </div>
  )
}
