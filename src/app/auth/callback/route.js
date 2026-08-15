import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

/**
 * Auth callback for emailed links (password recovery, magic link, invites).
 *
 * Supabase's /auth/v1/verify redirects here with a `code` (PKCE). Without this
 * route the code is never exchanged, so the visitor lands signed out — which is
 * why emailed links previously did nothing.
 *
 * `next` decides where to send them afterwards; password-recovery links point
 * at /auth/reset-password so they can choose a new password.
 */
export async function GET(request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const next = searchParams.get('next') || '/dashboard'
  const errorDescription = searchParams.get('error_description')

  if (errorDescription) {
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent(errorDescription)}`
    )
  }

  if (!code) {
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent('That link is missing its verification code. Please request a new one.')}`
    )
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.exchangeCodeForSession(code)

  if (error) {
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent('This link has expired or was already used. Please request a new one.')}`
    )
  }

  // Only allow in-app destinations
  const safeNext = next.startsWith('/') ? next : '/dashboard'
  return NextResponse.redirect(`${origin}${safeNext}`)
}
