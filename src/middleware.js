import { createServerClient } from '@supabase/ssr'
import { NextResponse } from 'next/server'

// How long a validated tenant cookie is trusted before the membership is
// re-checked against the DB. Bounds how long a revoked member keeps access.
const TENANT_REVALIDATE_TTL = 10 * 60 // 10 minutes

function isExemptRoute(pathname) {
  return pathname.startsWith('/login') ||
    pathname.startsWith('/auth') ||
    pathname.startsWith('/onboard') ||
    pathname.startsWith('/select-tenant') ||
    pathname.startsWith('/account-inactive') ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/dev')
}

// The app has two designs that share everything except their screens: the new
// one (src/app/(main)/dashboard) and the old one (src/app/(classic)/classic/
// dashboard). Both use the same /dashboard addresses; the cookie ui=old picks
// the old screens for people who switched back.
const OLD_UI_PREFIX = '/classic'
const onDashboard = (pathname) => pathname === '/dashboard' || pathname.startsWith('/dashboard/')

// /switch-ui?to=old or ?to=new, linked from both designs
function switchUi(request) {
  const res = NextResponse.redirect(new URL('/dashboard', request.url))
  if (request.nextUrl.searchParams.get('to') === 'old') {
    res.cookies.set('ui', 'old', { path: '/', sameSite: 'lax', maxAge: 60 * 60 * 24 * 365 })
  } else {
    res.cookies.delete('ui')
  }
  return res
}

function wantsOldUi(request) {
  if (!onDashboard(request.nextUrl.pathname)) return false
  // A save goes back to the design its page came from, even if another tab has
  // switched since: old pages mark their requests with x-ui.
  if (request.headers.has('next-action')) return request.headers.get('x-ui') === 'old'
  return request.cookies.get('ui')?.value === 'old'
}

// Carry on to the page, with the request's headers and cookies as they are now
function openPage(request) {
  const init = { request: { headers: request.headers } }
  if (!wantsOldUi(request)) return NextResponse.next(init)
  const url = request.nextUrl.clone()
  url.pathname = OLD_UI_PREFIX + url.pathname
  return NextResponse.rewrite(url, init)
}

export async function middleware(request) {
  if (request.nextUrl.pathname === '/switch-ui') return switchUi(request)
  // The old screens have no address of their own
  if (request.method === 'GET' && request.nextUrl.pathname.startsWith(OLD_UI_PREFIX + '/')) {
    return NextResponse.redirect(new URL('/dashboard', request.url))
  }

  let response = openPage(request)

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          response = openPage(request)
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const pathname = request.nextUrl.pathname

  // Public routes that don't need auth
  if (pathname === '/') {
    return response
  }

  // No Supabase auth cookie at all → definitely not logged in
  const hasAuthCookie = request.cookies.getAll().some(c => c.name.startsWith('sb-'))
  if (!hasAuthCookie && !pathname.startsWith('/login') && !pathname.startsWith('/dev') && !pathname.startsWith('/auth')) {
    // Clear stale tenant cookie too
    const res = NextResponse.redirect(new URL('/login', request.url))
    res.cookies.delete('x-tenant-id')
    return res
  }

  // Fast path: verify the JWT locally via getClaims() — no auth-server round-trip.
  // Fall back to getUser() only when claims are missing/expired so the SSR client
  // can refresh the access token (and write the new cookie via setAll above).
  const { data: claimsData } = await supabase.auth.getClaims()
  let userId = claimsData?.claims?.sub || null
  if (!userId && hasAuthCookie) {
    const { data: { user } } = await supabase.auth.getUser()
    userId = user?.id || null
  }

  // Unauthenticated → login
  if (!userId && !pathname.startsWith('/login') && !pathname.startsWith('/dev') && !pathname.startsWith('/auth')) {
    const res = NextResponse.redirect(new URL('/login', request.url))
    res.cookies.delete('x-tenant-id')
    return res
  }

  // Authenticated on login → dashboard
  if (userId && pathname.startsWith('/login')) {
    return NextResponse.redirect(new URL('/dashboard', request.url))
  }

  // Exempt routes — no tenant resolution needed
  if (!userId || isExemptRoute(pathname)) {
    return response
  }

  // Check tenant cookie
  const tenantId = request.cookies.get('x-tenant-id')?.value

  if (tenantId) {
    // Happy path: if we validated THIS tenant for this session within the TTL,
    // trust the httpOnly cookie and skip the per-request DB round-trip. The
    // marker is httpOnly, scoped to the validated tenant id, and expires after
    // TENANT_REVALIDATE_TTL so membership revocations are picked up within that
    // window. Switching tenants changes the id, so the marker no longer matches.
    const validatedMarker = request.cookies.get('x-tenant-validated')?.value
    if (validatedMarker === tenantId) {
      // No DB round-trip here by design — this is the hot path, hit by every
      // navigation, RSC fetch and link prefetch. Deactivation is therefore
      // bounded by TENANT_REVALIDATE_TTL on in-app navigation; a full page load
      // still catches it immediately via the dashboard layout's fresh read.
      return response
    }

    // Validate this tenant actually belongs to this user, and pull its active
    // flag in the same round-trip so deactivation costs no extra query.
    const { data: membership } = await supabase
      .from('tenant_members')
      .select('tenant_id, tenants(is_active)')
      .eq('user_id', userId)
      .eq('tenant_id', tenantId)
      .maybeSingle()

    if (membership) {
      // Deactivated by a super admin — bounce, and don't stamp the marker, so
      // the flag is re-read on every request rather than cached for the TTL.
      if (membership.tenants?.is_active === false) {
        return NextResponse.redirect(new URL('/account-inactive', request.url))
      }
      // Valid — stamp the short-lived marker so subsequent requests skip the query
      response.cookies.set('x-tenant-validated', tenantId, {
        path: '/',
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: TENANT_REVALIDATE_TTL,
      })
      return response
    }

    // Invalid cookie (belongs to another user) — clear it and re-resolve
    response.cookies.delete('x-tenant-id')
    response.cookies.delete('x-tenant-validated')
  }

  // No valid tenant cookie — resolve from memberships
  const { data: memberships, error: membershipError } = await supabase
    .from('tenant_members')
    .select('tenant_id, tenants(is_active)')
    .eq('user_id', userId)

  if (membershipError) {
    console.error('Middleware: tenant_members query failed:', membershipError.message)
    return response
  }

  const count = memberships?.length || 0

  if (count === 0) {
    // Super-admins typically don't belong to any tenant — route them to /admin
    // instead of pushing them through the new-business onboarding flow.
    const { data: { user } } = await supabase.auth.getUser()
    if (user?.email) {
      const { data: adminRow } = await supabase
        .from('super_admins')
        .select('id')
        .eq('email', user.email)
        .maybeSingle()
      if (adminRow) {
        return NextResponse.redirect(new URL('/admin', request.url))
      }
    }
    return NextResponse.redirect(new URL('/onboard', request.url))
  }

  if (count === 1) {
    // Sole business is deactivated — there is nothing to auto-select into.
    if (memberships[0].tenants?.is_active === false) {
      return NextResponse.redirect(new URL('/account-inactive', request.url))
    }
    // Set the cookie on the OUTGOING response and also seed the incoming
    // request's cookies, so the page rendered for THIS request already sees the
    // tenant id (server actions calling getTenantId() return the new value).
    // Previously this used a redirect to set the cookie, but in some PWA
    // contexts the cookie didn't persist between requests, causing an infinite
    // redirect loop.
    const tenantIdValue = memberships[0].tenant_id
    request.cookies.set('x-tenant-id', tenantIdValue)
    response = openPage(request)
    response.cookies.set('x-tenant-id', tenantIdValue, {
      path: '/',
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 365,
    })
    // Membership was just confirmed here — stamp the marker so the next request
    // skips the validation query.
    response.cookies.set('x-tenant-validated', tenantIdValue, {
      path: '/',
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: TENANT_REVALIDATE_TTL,
    })
    return response
  }

  return NextResponse.redirect(new URL('/select-tenant', request.url))
}

export const config = {
  // Exclude _next, common static assets, and PWA files (sw.js / manifest.json)
  // Service workers refuse to register if their script is served via a redirect,
  // so /sw.js MUST bypass the auth middleware.
  matcher: ['/((?!_next|favicon.ico|sw\\.js|manifest\\.json|version\\.json|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp4|webm)$).*)'],
}
