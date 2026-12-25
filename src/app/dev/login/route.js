import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { createClient } from '@/lib/supabase/server'

// ⚠️ LOCAL DEV ONLY — impersonate any user without their password.
// Hard-blocked in production. Logs in via a magic-link token exchanged
// server-side (verifyOtp), so NO password is read or changed.
//
//   http://localhost:3000/dev/login                  → logs in as DEFAULT_EMAIL
//   http://localhost:3000/dev/login?email=foo@bar.com → logs in as that user
export async function GET(request) {
  if (process.env.NODE_ENV === 'production') {
    return new NextResponse('Not found', { status: 404 })
  }

  const DEFAULT_EMAIL = 'plypalace@gmail.com'
  const email = request.nextUrl.searchParams.get('email') || DEFAULT_EMAIL

  // 1. Mint a magic-link token for the target user (service role, no password).
  const service = createServiceClient()
  const { data, error } = await service.auth.admin.generateLink({
    type: 'magiclink',
    email,
  })
  if (error || !data?.properties?.hashed_token) {
    return NextResponse.json(
      { error: error?.message || 'Could not generate link for ' + email },
      { status: 400 }
    )
  }

  // 2. Exchange the token for a session on the SSR client → sets sb-* cookies.
  const supabase = await createClient()
  const { error: verifyError } = await supabase.auth.verifyOtp({
    type: 'magiclink',
    token_hash: data.properties.hashed_token,
  })
  if (verifyError) {
    return NextResponse.json({ error: verifyError.message }, { status: 400 })
  }

  // 3. Land on the dashboard; middleware resolves the tenant cookie.
  // Drop the previous user's tenant cookies first, or the dashboard shows
  // "No active tenant" until the 10-minute validated marker runs out.
  const response = NextResponse.redirect(new URL('/dashboard', request.url))
  response.cookies.delete('x-tenant-id')
  response.cookies.delete('x-tenant-validated')
  return response
}
