'use server'

import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { revalidatePath } from 'next/cache'

/**
 * Check whether the currently-signed-in user is a super admin.
 * Super-admin identity is keyed by email (matches a row in super_admins).
 * Always uses the service-role client so RLS can't hide rows from this check.
 */
export async function isSuperAdmin() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) return false

  const service = createServiceClient()
  const { data, error } = await service
    .from('super_admins')
    .select('id')
    .eq('email', user.email)
    .maybeSingle()

  if (error) {
    console.error('isSuperAdmin error:', error.message)
    return false
  }
  return !!data
}

async function requireSuperAdmin() {
  const ok = await isSuperAdmin()
  if (!ok) throw new Error('Unauthorized: super-admin access required')
}

/**
 * Look up an auth user by email via the admin API. Returns the user object
 * or null. Iterates page by page (Supabase's listUsers is paginated).
 */
async function findAuthUserByEmail(service, email) {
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

async function getOrCreateAuthUser(service, email, password) {
  const existing = await findAuthUserByEmail(service, email)
  if (existing) return { user: existing, created: false }

  const { data, error } = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  })
  if (error) throw new Error(error.message)
  return { user: data.user, created: true }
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
async function sendInvite(service, email) {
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

async function attachMembership(service, tenantId, user, role) {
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

/**
 * Invite a new person by email — they set their own password (and, if they
 * aren't attached to a tenant, their business details) from their own device.
 *
 * If the email belongs to someone who has already logged in, no email is sent
 * (returns existing=true).
 */
export async function inviteUser(formData) {
  await requireSuperAdmin()
  const service = createServiceClient()

  const email = (formData.get('email') || '').trim().toLowerCase()
  if (!email) return { error: 'Email is required' }

  try {
    const existing = await findAuthUserByEmail(service, email)
    if (existing?.last_sign_in_at) {
      return { success: true, existing: true, userId: existing.id }
    }

    const user = await sendInvite(service, email)

    revalidatePath('/admin')
    revalidatePath('/admin/users')
    return { success: true, invited: true, userId: user.id }
  } catch (err) {
    return { error: err.message }
  }
}

/** Re-send the invite email to someone who hasn't accepted it yet. */
export async function resendInvite(email) {
  await requireSuperAdmin()
  const service = createServiceClient()
  try {
    await sendInvite(service, (email || '').trim().toLowerCase())
    return { success: true }
  } catch (err) {
    return { error: err.message }
  }
}

/**
 * Create a fresh auth user with the supplied email/password. This is the
 * admin's only entry point — the user is then expected to log in and
 * self-onboard, which is what creates their tenant + makes them its owner.
 *
 * If the email already exists, no-op (returns existing=true).
 */
export async function createAuthUser(formData) {
  await requireSuperAdmin()
  const service = createServiceClient()

  const email = (formData.get('email') || '').trim().toLowerCase()
  const password = formData.get('password') || ''
  if (!email) return { error: 'Email is required' }
  if (!password || password.length < 6) {
    return { error: 'Password must be at least 6 characters' }
  }

  try {
    const existing = await findAuthUserByEmail(service, email)
    if (existing) {
      return { success: true, existing: true, userId: existing.id }
    }

    const { data, error } = await service.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    })
    if (error) return { error: error.message }

    revalidatePath('/admin')
    revalidatePath('/admin/users')
    return { success: true, userId: data.user.id }
  } catch (err) {
    return { error: err.message }
  }
}

/**
 * Delete an auth user. Refuses if the user is already a member of any tenant —
 * the admin should remove the memberships explicitly first.
 */
export async function deleteAuthUser(userId) {
  await requireSuperAdmin()
  const service = createServiceClient()

  const { data: memberships } = await service
    .from('tenant_members')
    .select('id')
    .eq('user_id', userId)

  if ((memberships || []).length > 0) {
    return { error: 'User belongs to one or more tenants. Remove memberships first.' }
  }

  const { error } = await service.auth.admin.deleteUser(userId)
  if (error) return { error: error.message }

  revalidatePath('/admin')
  revalidatePath('/admin/users')
  return { success: true }
}

/**
 * List every auth user with their tenant-membership state. A user with no
 * memberships hasn't onboarded yet — they'll land on /onboard at first login.
 *
 * Super-admin emails are excluded from this list — they don't go through the
 * regular tenant onboarding flow, so they'd otherwise show up perpetually as
 * "Not onboarded".
 */
export async function listAuthUsers() {
  await requireSuperAdmin()
  const service = createServiceClient()

  const allUsers = []
  let page = 1
  while (true) {
    const { data, error } = await service.auth.admin.listUsers({ page, perPage: 200 })
    if (error) return { error: error.message, data: [] }
    const batch = data?.users || []
    allUsers.push(...batch)
    if (batch.length < 200) break
    page++
    if (page > 50) break
  }

  // Pull all super-admin emails up front so we can hide them from the listing.
  const { data: adminRows } = await service.from('super_admins').select('email')
  const adminEmails = new Set((adminRows || []).map(r => (r.email || '').toLowerCase()))

  const filteredUsers = allUsers.filter(u => !adminEmails.has((u.email || '').toLowerCase()))

  const ids = filteredUsers.map(u => u.id)
  let memberRows = []
  if (ids.length > 0) {
    const { data } = await service
      .from('tenant_members')
      .select('user_id, tenant_id, role, tenants(name)')
      .in('user_id', ids)
    memberRows = data || []
  }

  const byUser = new Map()
  for (const r of memberRows) {
    const list = byUser.get(r.user_id) || []
    list.push({ tenant_id: r.tenant_id, tenant_name: r.tenants?.name || '—', role: r.role })
    byUser.set(r.user_id, list)
  }

  const data = filteredUsers
    .map(u => ({
      id: u.id,
      email: u.email,
      created_at: u.created_at,
      last_sign_in_at: u.last_sign_in_at,
      invite_pending: !!u.invited_at && !u.last_sign_in_at,
      memberships: byUser.get(u.id) || [],
    }))
    .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))

  return { data }
}

/**
 * Add (or attach an existing) auth user to a tenant with the given role.
 * If the email already has an auth user, the password input is ignored.
 * A new email with no password gets an invite email instead.
 */
export async function addTenantMember(formData) {
  await requireSuperAdmin()
  const service = createServiceClient()

  const tenantId = formData.get('tenant_id')
  const email = (formData.get('email') || '').trim().toLowerCase()
  const password = formData.get('password') || ''
  const role = formData.get('role') || 'staff'

  if (!tenantId) return { error: 'Tenant id required' }
  if (!email) return { error: 'Email required' }
  if (!['owner', 'manager', 'staff', 'viewer'].includes(role)) {
    return { error: 'Invalid role' }
  }

  try {
    // Existing account → just attach it. New email → create with the given
    // password, or (no password) email them an invite to set their own.
    let user = await findAuthUserByEmail(service, email)
    let invited = false
    if (!user) {
      if (password) {
        user = (await getOrCreateAuthUser(service, email, password)).user
      } else {
        user = await sendInvite(service, email)
        invited = true
      }
    }

    const { alreadyMember } = await attachMembership(service, tenantId, user, role)

    revalidatePath(`/admin/tenants/${tenantId}`)
    revalidatePath('/admin/users')
    return { success: true, invited, alreadyMember }
  } catch (err) {
    return { error: err.message }
  }
}

export async function removeTenantMember(memberId, tenantId) {
  await requireSuperAdmin()
  const service = createServiceClient()

  const { error } = await service
    .from('tenant_members')
    .delete()
    .eq('id', memberId)

  if (error) return { error: error.message }
  revalidatePath(`/admin/tenants/${tenantId}`)
  revalidatePath('/admin/users')
  return { success: true }
}

export async function resetMemberPassword(email, newPassword) {
  await requireSuperAdmin()
  if (!email || !newPassword) return { error: 'Email and password required' }
  const service = createServiceClient()
  const target = await findAuthUserByEmail(service, email)
  if (!target) return { error: 'User not found' }
  const { error } = await service.auth.admin.updateUserById(target.id, { password: newPassword })
  if (error) return { error: error.message }
  return { success: true }
}

export async function listTenantsAdmin() {
  await requireSuperAdmin()
  const service = createServiceClient()

  const { data, error } = await service
    .from('tenants')
    .select('id, name, business_name, slug, gstin, phone, is_active, created_at')
    .order('created_at', { ascending: false })

  if (error) return { error: error.message, data: [] }

  const ids = (data || []).map(t => t.id)
  if (ids.length === 0) return { data: [] }

  const { data: memberRows } = await service
    .from('tenant_members')
    .select('tenant_id')
    .in('tenant_id', ids)

  const counts = new Map()
  for (const m of memberRows || []) {
    counts.set(m.tenant_id, (counts.get(m.tenant_id) || 0) + 1)
  }

  return {
    data: (data || []).map(t => ({ ...t, member_count: counts.get(t.id) || 0 })),
  }
}

export async function getTenantAdmin(tenantId) {
  await requireSuperAdmin()
  const service = createServiceClient()

  const { data: tenant, error: tErr } = await service
    .from('tenants')
    .select('*')
    .eq('id', tenantId)
    .single()
  if (tErr) return { error: tErr.message }

  const { data: members, error: mErr } = await service
    .from('tenant_members')
    .select('id, user_id, email, role, created_at')
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: true })
  if (mErr) return { error: mErr.message }

  return { tenant, members: members || [] }
}

/**
 * Activate or deactivate a tenant. A deactivated tenant's members are bounced
 * to /account-inactive on their next request — see middleware.js and the
 * dashboard layout. Their data is left completely untouched, so reactivating
 * restores everything exactly as it was.
 */
export async function setTenantActive(tenantId, isActive) {
  await requireSuperAdmin()
  if (!tenantId) return { error: 'Tenant id required' }

  const service = createServiceClient()
  const { error } = await service
    .from('tenants')
    .update({ is_active: !!isActive })
    .eq('id', tenantId)

  if (error) return { error: error.message }

  revalidatePath('/admin/tenants')
  revalidatePath(`/admin/tenants/${tenantId}`)
  return { success: true }
}
