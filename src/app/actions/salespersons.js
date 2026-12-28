'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { getUserRole } from './auth'
import { can, permissionError } from '@/lib/permission-guard'
import { revalidatePath } from 'next/cache'
import { featureOffError } from '@/lib/feature-guard'
import { attachSalespersonNames } from '@/lib/salespersons'

// Salesperson list, matching old typed names, and salesperson statistics.
// Optional feature 'salespersons' (switched on by the owner in Settings). Managing
// the list, matching and statistics are owner-only; picking a salesperson on
// a form is open to everyone who can create records.

async function context({ ownerOnly = false, permission = null } = {}) {
  const featureOff = await featureOffError('salespersons')
  if (featureOff) return { error: featureOff }
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }
  if (ownerOnly && (await getUserRole()) !== 'owner') {
    return { error: 'Only the business owner can do this' }
  }
  if (permission) {
    const denied = await permissionError(permission)
    if (denied) return { error: denied }
  }
  return { supabase: await createClient(), tenantId }
}

function revalidateAll() {
  revalidatePath('/dashboard/settings')
  revalidatePath('/dashboard/salespersons', 'layout')
}

// ---------------------------------------------------------------------------
// List
// ---------------------------------------------------------------------------

export async function getSalespersons() {
  const ctx = await context()
  if (ctx.error) return []
  const { data } = await ctx.supabase
    .from('salespersons')
    .select('id, name, is_active, created_at')
    .eq('tenant_id', ctx.tenantId)
    .order('name')
  return data || []
}

export async function createSalesperson(name) {
  const ctx = await context({ permission: 'salespersons.manage' })
  if (ctx.error) return { error: ctx.error }
  const clean = (name || '').trim().replace(/\s+/g, ' ')
  if (!clean) return { error: 'Name is required' }

  const { data, error } = await ctx.supabase
    .from('salespersons')
    .insert([{ tenant_id: ctx.tenantId, name: clean }])
    .select('id, name, is_active, created_at')
    .single()
  if (error) {
    if (error.code === '23505') return { error: `${clean} is already in the list` }
    return { error: error.message }
  }
  revalidateAll()
  return { success: true, data }
}

export async function updateSalesperson(id, { name, isActive } = {}) {
  const ctx = await context({ ownerOnly: true })
  if (ctx.error) return { error: ctx.error }

  const patch = {}
  if (name !== undefined) {
    const clean = (name || '').trim().replace(/\s+/g, ' ')
    if (!clean) return { error: 'Name is required' }
    patch.name = clean
  }
  if (isActive !== undefined) patch.is_active = !!isActive

  // Salespersons are never deleted (their history stays); inactive ones just
  // drop out of the pick lists.
  const { error } = await ctx.supabase
    .from('salespersons')
    .update(patch)
    .eq('tenant_id', ctx.tenantId)
    .eq('id', id)
  if (error) {
    if (error.code === '23505') return { error: `${patch.name} is already in the list` }
    return { error: error.message }
  }
  revalidateAll()
  return { success: true }
}

// ---------------------------------------------------------------------------
// Matching old typed names
// ---------------------------------------------------------------------------

export async function getOldSpellings() {
  const ctx = await context({ ownerOnly: true })
  if (ctx.error) return { error: ctx.error, data: [] }
  const { data, error } = await ctx.supabase.rpc('salesperson_old_spellings', { p_tenant: ctx.tenantId })
  if (error) return { error: error.message, data: [] }
  return { data: data || [] }
}

/**
 * Link every site/challan whose typed salesperson has this spelling to the
 * picked salesperson(s), or mark the spelling as "not a salesperson".
 * Only fills salesperson_ids; the typed text is never changed.
 */
export async function applySalespersonMatch(spelling, salespersonIds, ignored = false) {
  const ctx = await context({ ownerOnly: true })
  if (ctx.error) return { error: ctx.error }
  const ids = ignored ? [] : [...new Set((salespersonIds || []).filter(Boolean))]
  if (!ignored && ids.length === 0) return { error: 'Pick a salesperson' }

  const { data, error } = await ctx.supabase.rpc('apply_salesperson_match', {
    p_tenant: ctx.tenantId,
    p_spelling: spelling,
    p_ids: ids,
    p_ignored: !!ignored,
  })
  if (error) return { error: error.message }
  revalidateAll()
  return { success: true, updated: data || 0 }
}

// ---------------------------------------------------------------------------
// Statistics
// ---------------------------------------------------------------------------

export async function getSalespersonStats({ from, to }) {
  const ctx = await context({ permission: 'salespersons.view' })
  if (ctx.error) return { error: ctx.error }

  const monthsFrom = new Date(to)
  monthsFrom.setMonth(monthsFrom.getMonth() - 5, 1)
  const trendFrom = monthsFrom.toISOString().slice(0, 10)

  const [stats, monthly, list, spellings, pending] = await Promise.all([
    ctx.supabase.rpc('salesperson_stats', { p_tenant: ctx.tenantId, p_from: from, p_to: to }),
    ctx.supabase.rpc('salesperson_monthly', { p_tenant: ctx.tenantId, p_from: trendFrom, p_to: to }),
    ctx.supabase.from('salespersons').select('id, name, is_active').eq('tenant_id', ctx.tenantId).order('name'),
    ctx.supabase.rpc('salesperson_old_spellings', { p_tenant: ctx.tenantId }),
    ctx.supabase.rpc('salesperson_pending', { p_tenant: ctx.tenantId }),
  ])
  if (stats.error) return { error: stats.error.message }
  if (pending.error) console.error('salesperson_pending:', pending.error.message)

  // Old entries still to match (typed, unlinked, not marked "not a salesperson")
  const unmatched = (spellings.data || [])
    .filter(s => s.unlinked_count > 0 && !s.ignored)
    .reduce((n, s) => n + s.unlinked_count, 0)

  return {
    stats: stats.data || [],
    monthly: monthly.data || [],
    salespersons: list.data || [],
    unmatched,
    trendFrom,
    // Pending payment per (salesperson, customer), as of today; null if the
    // database function isn't there yet
    pending: pending.error ? null : (pending.data || []),
  }
}

/** One salesperson: their sites (any time) and their challans in the period. */
export async function getSalespersonDetail(id, { from, to }) {
  const ctx = await context({ permission: 'salespersons.view' })
  if (ctx.error) return { error: ctx.error }

  // Their quotations open the quotation itself, so they need that section
  const quotationsOn = !(await featureOffError('quotations')) && await can('quotations.view')

  const [person, sites, challans, stats, pending, quotations] = await Promise.all([
    ctx.supabase.from('salespersons').select('id, name, is_active').eq('tenant_id', ctx.tenantId).eq('id', id).maybeSingle(),
    ctx.supabase
      .from('sites')
      .select('id, address, flat_number, salesperson_ids, created_at, customer:customers(id, name, phone)')
      .eq('tenant_id', ctx.tenantId)
      .contains('salesperson_ids', [id])
      .order('created_at', { ascending: false })
      .limit(500),
    ctx.supabase
      .from('challans')
      .select('id, challan_number, date, customer_name, total_amount, is_walkin, site_id, salesperson_ids')
      .eq('tenant_id', ctx.tenantId)
      .contains('salesperson_ids', [id])
      .gte('date', from)
      .lte('date', to)
      .order('date', { ascending: false })
      .limit(200),
    ctx.supabase.rpc('salesperson_stats', { p_tenant: ctx.tenantId, p_from: from, p_to: to }),
    ctx.supabase.rpc('salesperson_pending', { p_tenant: ctx.tenantId }),
    quotationsOn
      ? ctx.supabase
        .from('quotations')
        .select('id, quotation_number, date, customer_name, phone, total_amount, is_walkin, salesperson_ids, converted_to_challan_id, challan:challans!quotations_converted_to_challan_id_fkey(challan_number)')
        .eq('tenant_id', ctx.tenantId)
        .contains('salesperson_ids', [id])
        .gte('date', from)
        .lte('date', to)
        .order('date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(500)
      : Promise.resolve({ data: null }),
  ])
  if (!person.data) return { error: 'Salesperson not found' }
  if (quotations.error) console.error('salesperson quotations:', quotations.error.message)

  // Partners on shared records, for the "with X" hint
  await attachSalespersonNames(ctx.supabase, ctx.tenantId, [...(sites.data || []), ...(challans.data || []), ...(quotations.data || [])])

  return {
    person: person.data,
    sites: sites.data || [],
    challans: challans.data || [],
    // null when this member can't see quotations, or they couldn't be loaded
    quotations: quotations.data || null,
    stats: (stats.data || []).find(s => s.salesperson_id === id) || null,
    // Customers owing through this salesperson, largest first; null if unavailable
    pending: pending.error ? null : (pending.data || [])
      .filter(r => r.salesperson_id === id)
      .map(r => ({ ...r, pending: Number(r.pending) || 0 }))
      .sort((a, b) => b.pending - a.pending),
  }
}
