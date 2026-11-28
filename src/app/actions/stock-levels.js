'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { revalidatePath } from 'next/cache'
import { getUserRole } from './auth'
import { featureOffError } from '@/lib/feature-guard'
import { productKey } from '@/lib/item-name-key'
import { parseStockLevel, byUrgency, STOCK_LEVEL_MAX } from '@/lib/stock-levels'
import { getOpenPOStatus } from './purchase-orders'

// Stock alerts (feature 'stock_alerts', switched on per business by the super
// admin). Owners and managers set a low-stock level per product and see the
// Out of stock / Low stock lists. Everyone sees the highlight on the stock grid.

async function context({ manage = true } = {}) {
  const off = (await featureOffError('inventory')) || (await featureOffError('stock_alerts'))
  if (off) return { error: off }
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }
  if (manage) {
    const role = await getUserRole()
    if (role !== 'owner' && role !== 'manager') return { error: 'Only the owner or a manager can see stock alerts' }
  }
  return { supabase: await createClient(), tenantId }
}

function revalidate() {
  revalidatePath('/dashboard', 'layout')
}

function levelError(text) {
  const level = parseStockLevel(text)
  if (level === undefined) return { error: `Enter a number above 0 (up to ${STOCK_LEVEL_MAX.toLocaleString('en-IN')})` }
  return { level }
}

async function inventoryRows(ctx, ids) {
  const out = new Map()
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await ctx.supabase
      .from('inventory')
      .select('id, product_type, company_id, grade, measurement, thickness')
      .eq('tenant_id', ctx.tenantId)
      .in('id', ids.slice(i, i + 200))
    if (error) throw new Error(error.message)
    for (const r of data || []) out.set(r.id, r)
  }
  return out
}

/** Write (level > 0) or clear (null) the level of these inventory rows' products. */
async function writeLevels(ctx, invRows, level) {
  if (level == null) {
    const keys = [...new Set(invRows.map(productKey))]
    for (let i = 0; i < keys.length; i += 200) {
      const { error } = await ctx.supabase
        .from('stock_levels')
        .delete()
        .eq('tenant_id', ctx.tenantId)
        .in('product_key', keys.slice(i, i + 200))
      if (error) return error.message
    }
    return null
  }
  const seen = new Set()
  const rows = []
  for (const inv of invRows) {
    const k = productKey(inv)
    if (seen.has(k)) continue
    seen.add(k)
    rows.push({
      tenant_id: ctx.tenantId,
      product_type: inv.product_type,
      company_id: inv.company_id,
      grade: inv.grade,
      measurement: inv.measurement,
      thickness: inv.thickness,
      low_level: level,
      updated_at: new Date().toISOString(),
    })
  }
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await ctx.supabase
      .from('stock_levels')
      .upsert(rows.slice(i, i + 500), { onConflict: 'tenant_id,product_key' })
    if (error) return error.message
  }
  return null
}

// ---------------------------------------------------------------------------
// Inventory → Stock levels screen
// ---------------------------------------------------------------------------

export async function getStockLevelProducts({ search = '', companyId = null, onlyTracked = false, page = 1, pageSize = 50 } = {}) {
  const ctx = await context()
  if (ctx.error) return { error: ctx.error, products: [], total: 0 }
  const size = Math.min(Math.max(parseInt(pageSize, 10) || 50, 1), 2000)
  const safePage = Math.max(1, parseInt(page, 10) || 1)

  const { data, error } = await ctx.supabase.rpc('stock_level_products', {
    p_tenant: ctx.tenantId,
    p_search: String(search || '').slice(0, 100) || null,
    p_company: companyId || null,
    p_only_tracked: !!onlyTracked,
    p_limit: size,
    p_offset: (safePage - 1) * size,
  })
  if (error) return { error: error.message, products: [], total: 0 }
  return {
    products: (data || []).map(r => ({
      key: r.product_key,
      inventoryId: r.inventory_id,
      companyId: r.company_id,
      productType: r.product_type,
      grade: r.grade,
      measurement: r.measurement,
      thickness: r.thickness,
      realName: r.real_name,
      quantity: Number(r.quantity) || 0,
      lowLevel: r.low_level == null ? null : Number(r.low_level),
    })),
    total: Number(data?.[0]?.total || 0),
    page: safePage,
    pageSize: size,
  }
}

/** Companies (all product types) for the screen's filter and Set in bulk. */
export async function getStockLevelCompanies() {
  const ctx = await context()
  if (ctx.error) return []
  const { data } = await ctx.supabase
    .from('companies')
    .select('id, name, product_type')
    .eq('tenant_id', ctx.tenantId)
    .order('name')
  return data || []
}

/** Set one product's level from typed text; an empty box stops tracking it. */
export async function setStockLevel(inventoryId, text) {
  const ctx = await context()
  if (ctx.error) return { error: ctx.error }
  const { level, error: bad } = levelError(text)
  if (bad) return { error: bad }

  let inv
  try {
    inv = (await inventoryRows(ctx, [inventoryId])).get(inventoryId)
  } catch (e) {
    return { error: e.message }
  }
  if (!inv) return { error: 'Item not found' }

  const err = await writeLevels(ctx, [inv], level)
  if (err) return { error: err }
  revalidate()
  return { success: true, level }
}

/** Set (or clear, with an empty level) the same level on many products at once. */
export async function bulkSetStockLevels(inventoryIds, text) {
  const ctx = await context()
  if (ctx.error) return { error: ctx.error }
  if (!Array.isArray(inventoryIds) || inventoryIds.length === 0) return { error: 'No items selected' }
  if (inventoryIds.length > 2000) return { error: 'Too many at once (max 2000)' }
  const { level, error: bad } = levelError(text)
  if (bad) return { error: bad }

  let byId
  try {
    byId = await inventoryRows(ctx, [...new Set(inventoryIds.filter(Boolean))])
  } catch (e) {
    return { error: e.message }
  }
  if (byId.size === 0) return { error: 'Items not found' }

  const err = await writeLevels(ctx, [...byId.values()], level)
  if (err) return { error: err }
  revalidate()
  return { success: true, count: byId.size, level }
}

// ---------------------------------------------------------------------------
// Alerts (dashboard cards, Inventory banner, Stock alerts page)
// ---------------------------------------------------------------------------

/**
 * Tracked products out of stock or below their level, most urgent first.
 *   { out: Alert[], low: Alert[] }  or null when the feature is off / not allowed.
 */
export async function getStockAlerts() {
  const ctx = await context()
  if (ctx.error) return null
  const { data, error } = await ctx.supabase.rpc('stock_alert_items', { p_tenant: ctx.tenantId })
  if (error) return { out: [], low: [], error: error.message }

  const out = []
  const low = []
  for (const r of data || []) {
    const a = {
      key: r.product_key,
      inventoryId: r.inventory_id,
      companyId: r.company_id,
      productType: r.product_type,
      realName: r.real_name,
      quantity: Number(r.quantity) || 0,
      lowLevel: Number(r.low_level),
    }
    ;(a.quantity <= 0 ? out : low).push(a)
  }
  const companyIds = [...new Set([...out, ...low].map(a => a.companyId).filter(Boolean))]
  if (companyIds.length) {
    const { data: cos } = await ctx.supabase
      .from('companies')
      .select('id, name')
      .eq('tenant_id', ctx.tenantId)
      .in('id', companyIds)
    const names = new Map((cos || []).map(c => [c.id, c.name]))
    for (const a of [...out, ...low]) a.companyName = names.get(a.companyId) || null
  }
  // Purchase orders (if on): which alert items are already on an open PO
  const poStatus = await getOpenPOStatus([...out, ...low].map(a => a.key))
  for (const a of [...out, ...low]) a.po = poStatus[a.key] || null
  out.sort(byUrgency)
  low.sort(byUrgency)
  return { out, low }
}

/** { [productKey]: level } for highlighting the stock grid (any role). */
export async function getStockLevelMap() {
  const ctx = await context({ manage: false })
  if (ctx.error) return null
  const map = {}
  const PAGE = 1000
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await ctx.supabase
      .from('stock_levels')
      .select('product_key, low_level')
      .eq('tenant_id', ctx.tenantId)
      .order('product_key')
      .range(from, from + PAGE - 1)
    if (error) break
    for (const r of data || []) map[r.product_key] = Number(r.low_level)
    if (!data || data.length < PAGE) break
  }
  return map
}
