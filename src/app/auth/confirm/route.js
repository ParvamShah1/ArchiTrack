import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

/**
 * Verifies emailed auth links (password recovery, magic link, invite, signup).
 *
 * Email templates point here on OUR domain rather than at the Supabase URL:
 *   {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery
 *
 * Keeping the link on architrack.store matters for deliverability — a mail
 * that says it's from architrack.store but links to supabase.co is the classic
 * phishing shape, and Gmail flags it as dangerous.
 */
export async function GET(request) {
  const { searchParams, origin } = new URL(request.url)
  const tokenHash = searchParams.get('token_hash')
  const type = searchParams.get('type')
  const next = searchParams.get('next') || '/dashboard'

  const failed = (msg) =>
    NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(msg)}`)

  if (!tokenHash || !type) {
    return failed('That link is incomplete. Please request a new one.')
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash })

  if (error) {
    return failed('This link has expired or was already used. Please request a new one.')
  }

  // Recovery and invite links always go to the set-password screen. Invited
  // people get the "welcome" variant; after saving, /dashboard routes them to
  // /onboard (no business yet) or into the business they were added to.
  const destination =
    type === 'recovery' ? '/auth/reset-password'
    : type === 'invite' ? '/auth/reset-password?invite=1'
    : next
  const safe = destination.startsWith('/') ? destination : '/dashboard'
  return NextResponse.redirect(`${origin}${safe}`)
}
