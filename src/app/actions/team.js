'use server'

import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getTenantId } from '@/lib/tenant'
import { getUser } from '@/app/actions/auth'
import { revalidatePath } from 'next/cache'
import { findAuthUserByEmail, sendInvite, attachMembership } from '@/lib/auth-invites'
import { cleanOverrides } from '@/lib/permissions'

// Owner-facing team management (Settings → Team). Owners can invite staff and
// viewers to their own business, change those roles, and remove them. Owners
// themselves can't be changed or removed from here — that stays with the
// super admin (/admin/tenants/[id]).
//
// Inviting needs the service-role client (auth admin API), so every action
// first proves the caller is an owner of the *current* tenant, then scopes
// every query to that tenant id.

const TEAM_ROLES = ['staff', 'viewer']

async function requireOwner() {
  const user = await getUser()
  const tenantId = await getTenantId()
  if (!user || !tenantId) throw new Error('Not signed in')

  const supabase = await createClient()
  const { data: membership } = await supabase
    .from('tenant_members')
    .select('role')
    .eq('tenant_id', tenantId)
    .eq('user_id', user.id)
    .maybeSingle()

  if (membership?.role !== 'owner') {
    throw new Error('Only the business owner can manage the team')
  }
  return { tenantId, userId: user.id }
}

// Load a member of the caller's tenant; refuses owners (not editable here).
async function getEditableMember(service, tenantId, memberId) {
  const { data: member } = await service
    .from('tenant_members')
    .select('id, user_id, email, role')
    .eq('id', memberId)
    .eq('tenant_id', tenantId)
    .maybeSingle()
  if (!member) throw new Error('Member not found')
  if (member.role === 'owner') throw new Error('Owners can only be changed by ArchiTrack support')
  return member
}

export async function getTeamMembers() {
  try {
    const { tenantId, userId } = await requireOwner()
    const service = createServiceClient()

    const { data: members, error } = await service
      .from('tenant_members')
      .select('id, user_id, email, role, permissions, created_at')
      .eq('tenant_id', tenantId)
      .order('created_at', { ascending: true })
    if (error) return { error: error.message, data: [] }

    // Pending = invited but never signed in. A business has a handful of
    // members, so one lookup each is fine.
    const data = await Promise.all((members || []).map(async (m) => {
      const { data: authData } = await service.auth.admin.getUserById(m.user_id)
      const authUser = authData?.user
      return {
        ...m,
        is_you: m.user_id === userId,
        invite_pending: !!authUser?.invited_at && !authUser?.last_sign_in_at,
        last_sign_in_at: authUser?.last_sign_in_at || null,
      }
    }))

    return { data }
  } catch (err) {
    return { error: err.message, data: [] }
  }
}

export async function inviteTeamMember(formData) {
  try {
    const { tenantId } = await requireOwner()
    const service = createServiceClient()

    const email = (formData.get('email') || '').trim().toLowerCase()
    const role = formData.get('role') || 'staff'
    if (!email) return { error: 'Email is required' }
    if (!TEAM_ROLES.includes(role)) return { error: 'Invalid role' }

    let user = await findAuthUserByEmail(service, email)

    if (user) {
      // Don't let an invite silently change an existing member's role (that
      // could demote another owner) — role changes go through the list.
      const { data: existing } = await service
        .from('tenant_members')
        .select('id')
        .eq('tenant_id', tenantId)
        .eq('user_id', user.id)
        .maybeSingle()
      if (existing) return { error: `${email} is already in your team` }
    }

    let invited = false
    if (!user) {
      user = await sendInvite(service, email)
      invited = true
    }

    await attachMembership(service, tenantId, user, role)

    revalidatePath('/dashboard/settings')
    return { success: true, invited }
  } catch (err) {
    return { error: err.message }
  }
}

export async function updateTeamMemberRole(memberId, role) {
  try {
    const { tenantId } = await requireOwner()
    if (!TEAM_ROLES.includes(role)) return { error: 'Invalid role' }
    const service = createServiceClient()
    await getEditableMember(service, tenantId, memberId)

    const { error } = await service
      .from('tenant_members')
      // Custom access is "this role, plus/minus these boxes", so it starts
      // again from the new role's defaults
      .update({ role, permissions: null })
      .eq('id', memberId)
      .eq('tenant_id', tenantId)
    if (error) return { error: error.message }

    revalidatePath('/dashboard/settings')
    return { success: true }
  } catch (err) {
    return { error: err.message }
  }
}

/**
 * Save one member's custom access (Settings → Team → Access). `access` is a
 * { permissionKey: boolean } map of what the owner ticked; only the boxes that
 * differ from the member's role default are stored (null = role defaults).
 */
export async function updateTeamMemberAccess(memberId, access) {
  try {
    const { tenantId } = await requireOwner()
    const service = createServiceClient()
    const member = await getEditableMember(service, tenantId, memberId)

    const { error } = await service
      .from('tenant_members')
      .update({ permissions: cleanOverrides(member.role, access) })
      .eq('id', memberId)
      .eq('tenant_id', tenantId)
    if (error) return { error: error.message }

    // Their sidebar, pages and buttons all depend on it
    revalidatePath('/dashboard', 'layout')
    return { success: true }
  } catch (err) {
    return { error: err.message }
  }
}

export async function removeTeamMember(memberId) {
  try {
    const { tenantId } = await requireOwner()
    const service = createServiceClient()
    await getEditableMember(service, tenantId, memberId)

    // Only the membership is removed; their login stays (they may belong to
    // other businesses).
    const { error } = await service
      .from('tenant_members')
      .delete()
      .eq('id', memberId)
      .eq('tenant_id', tenantId)
    if (error) return { error: error.message }

    revalidatePath('/dashboard/settings')
    return { success: true }
  } catch (err) {
    return { error: err.message }
  }
}

export async function resendTeamInvite(memberId) {
  try {
    const { tenantId } = await requireOwner()
    const service = createServiceClient()
    const member = await getEditableMember(service, tenantId, memberId)

    const { data: authData } = await service.auth.admin.getUserById(member.user_id)
    const authUser = authData?.user
    if (!authUser) return { error: 'Account not found' }
    if (authUser.last_sign_in_at) {
      return { error: `${authUser.email} has already set up their login. They can use "Forgot password" if needed.` }
    }

    await sendInvite(service, authUser.email)
    return { success: true }
  } catch (err) {
    return { error: err.message }
  }
}
