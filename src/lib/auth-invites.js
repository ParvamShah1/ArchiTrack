// Shared auth/invite helpers for the super-admin area (actions/admin.js) and
// the owner-facing Team settings (actions/team.js).
//
// ⚠️ Server-only and deliberately NOT a 'use server' file: these take a
// service-role client and perform no permission checks of their own, so they
// must never be exposed as callable Server Actions. Callers check permissions
// first.

/**
 * Look up an auth user by email via the admin API. Returns the user object
 * or null. Iterates page by page (Supabase's listUsers is paginated).
 */
export async function findAuthUserByEmail(service, email) {
  const needle = email.trim().toLowerCase()
  let page = 1
  while (true) {
    const { data, error } = await service.auth.admin.listUsers({ page, perPage: 200 })
    if (error) throw new Error('Failed to list users: ' + error.message)
    const users = data?.users || []
    if (users.length === 0) return null
    const match = users.find(u => (u.email || '').toLowerCase() === needle)
    if (match) return match
    if (users.length < 200) return null
    page++
    if (page > 50) return null
  }
}

/**
 * Email an invite link. The person clicks it on their own device, lands on
 * /auth/confirm (type=invite) → /auth/reset-password?invite=1 to choose a
 * password, then the middleware sends them to /onboard (no tenant yet) or
 * straight into the tenant they were attached to.
 *
 * Relies on the Supabase "Invite user" email template pointing at
 *   {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite
 *
 * Re-inviting an address that never accepted re-sends the email. An address
 * that already accepted (or was created with a password) is rejected by
 * Supabase — those people should use "Forgot password" instead.
 */
export async function sendInvite(service, email) {
  const { data, error } = await service.auth.admin.inviteUserByEmail(email)
  if (error) {
    if (/already been registered|already exists|email_exists/i.test(error.message)) {
      throw new Error(
        `${email} already has an account. They can log in, or use "Forgot password" on the login page to set a new password.`
      )
    }
    throw new Error(error.message)
  }
  return data.user
}

/**
 * Add a user to a tenant with the given role, or update the role if they are
 * already a member. Returns { alreadyMember }.
 */
export async function attachMembership(service, tenantId, user, role) {
  const { data: existing } = await service
    .from('tenant_members')
    .select('id, role')
    .eq('tenant_id', tenantId)
    .eq('user_id', user.id)
    .maybeSingle()

  if (existing) {
    if (existing.role !== role) {
      const { error: uErr } = await service
        .from('tenant_members')
        .update({ role })
        .eq('id', existing.id)
      if (uErr) throw new Error(uErr.message)
    }
    return { alreadyMember: true }
  }

  const { error: iErr } = await service
    .from('tenant_members')
    .insert([{ tenant_id: tenantId, user_id: user.id, email: user.email, role }])
  if (iErr) throw new Error(iErr.message)
  return { alreadyMember: false }
}
