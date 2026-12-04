'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { revalidatePath } from 'next/cache'
import { getUserRole } from './auth'
import { featureOffError } from '@/lib/feature-guard'
import { itemNameRow } from '@/lib/item-names'
import { cleanItemName, realItemName, sameName, ITEM_NAME_MAX } from '@/lib/item-name-key'

// Item names: one stock item billed under several names (feature
// 'item_aliases', switched on per business by the super admin). Picking and
// typing names on challans/quotations is open to everyone who can make them
// (names typed there are saved by the challan/quotation actions). Managing the
// list on Inventory → Item names is owner/manager only.

async function context({ manage = false } = {}) {
  const featureOff = await featureOffError('item_aliases')
  if (featureOff) return { error: featureOff }
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }
  if (manage) {
    const role = await getUserRole()
    if (role !== 'owner' && role !== 'manager') return { error: 'Only the owner or a manager can change item names' }
  }
  return { supabase: await createClient(), tenantId }
}

function revalidate() {
  revalidatePath('/dashboard/inventory/item-names')
}

function nameError(text) {
  const name = cleanItemName(text)
  if (name) return { name }
  if (!String(text ?? '').trim()) return { error: 'Name is required' }
  if (/[\r\n]/.test(String(text).trim())) return { error: 'Name must be on one line' }
  return { error: `Name can be at most ${ITEM_NAME_MAX} characters` }
}

// ---------------------------------------------------------------------------
// For challan / quotation forms
// ---------------------------------------------------------------------------

/**
 * Every saved name per product, plus — with a customer — the name each product
 * was last billed to them under (challans and quotations, newest wins).
 *   { names: { [productKey]: string[] }, lastBilled: { [productKey]: string } }
 */
export async function getItemNameData(customerId = null) {
  const ctx = await context()
  if (ctx.error) return { names: {}, lastBilled: {} }

  const names = {}
  const PAGE = 1000
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await ctx.supabase
      .from('item_names')
      .select('product_key, name')
      .eq('tenant_id', ctx.tenantId)
      .order('name_key')
      .range(from, from + PAGE - 1)
    if (error) break
    for (const r of data || []) (names[r.product_key] ||= []).push(r.name)
    if (!data || data.length < PAGE) break
  }

  const lastBilled = {}
  if (customerId) {
    const { data } = await ctx.supabase.rpc('item_names_last_billed', {
      p_tenant: ctx.tenantId,
      p_customer: customerId,
    })
    for (const r of data || []) lastBilled[r.product_key] = r.name
  }

  return { names, lastBilled }
}

// ---------------------------------------------------------------------------
// Inventory → Item names screen
// ---------------------------------------------------------------------------

export async function getItemNameProducts({ search = '', companyId = null, onlyNamed = false, page = 1, pageSize = 50 } = {}) {
  const ctx = await context({ manage: true })
  if (ctx.error) return { error: ctx.error, products: [], total: 0 }
  const size = Math.min(Math.max(parseInt(pageSize, 10) || 50, 1), 2000)
  const safePage = Math.max(1, parseInt(page, 10) || 1)

  const { data, error } = await ctx.supabase.rpc('item_name_products', {
    p_tenant: ctx.tenantId,
    p_search: String(search || '').slice(0, 100) || null,
    p_company: companyId || null,
    p_only_named: !!onlyNamed,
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
      measurement: r.measurement,
      thickness: r.thickness,
      realName: r.real_name,
      names: r.names || [],
    })),
    total: Number(data?.[0]?.total || 0),
    page: safePage,
    pageSize: size,
  }
}

/** Companies (all product types) for the screen's filter and Bulk add. */
export async function getItemNameCompanies() {
  const ctx = await context({ manage: true })
  if (ctx.error) return []
  const { data } = await ctx.supabase
    .from('companies')
    .select('id, name, product_type')
    .eq('tenant_id', ctx.tenantId)
    .order('name')
  return data || []
}

async function inventoryRows(ctx, ids) {
  const { data, error } = await ctx.supabase
    .from('inventory')
    .select('id, product_type, company_id, grade, measurement, thickness, company:companies(name, show_name_on_items)')
    .eq('tenant_id', ctx.tenantId)
    .in('id', ids)
  if (error) throw new Error(error.message)
  return new Map((data || []).map(i => [i.id, i]))
}

export async function addItemName(inventoryId, text) {
  const ctx = await context({ manage: true })
  if (ctx.error) return { error: ctx.error }
  const { name, error: bad } = nameError(text)
  if (bad) return { error: bad }

  const inv = (await inventoryRows(ctx, [inventoryId])).get(inventoryId)
  if (!inv) return { error: 'Item not found' }
  if (sameName(name, realItemName(inv))) return { error: 'That is already the real item name' }

  const { data, error } = await ctx.supabase
    .from('item_names')
    .insert([itemNameRow(ctx.tenantId, inv, name)])
    .select('id, name')
    .single()
  if (error) {
    if (error.code === '23505') return { error: `"${name}" is already a name for this item` }
    return { error: error.message }
  }
  revalidate()
  return { success: true, data }
}

export async function renameItemName(id, text) {
  const ctx = await context({ manage: true })
  if (ctx.error) return { error: ctx.error }
  const { name, error: bad } = nameError(text)
  if (bad) return { error: bad }

  const { error } = await ctx.supabase
    .from('item_names')
    .update({ name })
    .eq('tenant_id', ctx.tenantId)
    .eq('id', id)
  if (error) {
    if (error.code === '23505') return { error: `"${name}" is already a name for this item` }
    return { error: error.message }
  }
  revalidate()
  return { success: true, name }
}

/** Removes a name from future suggestions; old challans keep what was printed. */
export async function deleteItemName(id) {
  const ctx = await context({ manage: true })
  if (ctx.error) return { error: ctx.error }
  const { error } = await ctx.supabase
    .from('item_names')
    .delete()
    .eq('tenant_id', ctx.tenantId)
    .eq('id', id)
  if (error) return { error: error.message }
  revalidate()
  return { success: true }
}

/**
 * Bulk add: entries [{ inventoryId, name }] (one per product, from the
 * preview). Names the product already has are skipped.
 */
export async function bulkAddItemNames(entries) {
  const ctx = await context({ manage: true })
  if (ctx.error) return { error: ctx.error }
  if (!Array.isArray(entries) || entries.length === 0) return { error: 'Nothing to add' }
  if (entries.length > 2000) return { error: 'Too many at once (max 2000)' }

  const ids = [...new Set(entries.map(e => e?.inventoryId).filter(Boolean))]
  let byId
  try {
    byId = new Map()
    for (let i = 0; i < ids.length; i += 200) {
      for (const [k, v] of await inventoryRows(ctx, ids.slice(i, i + 200))) byId.set(k, v)
    }
  } catch (e) {
    return { error: e.message }
  }

  const rows = []
  for (const e of entries) {
    const inv = byId.get(e?.inventoryId)
    const name = cleanItemName(e?.name)
    if (!inv || !name || sameName(name, realItemName(inv))) continue
    rows.push(itemNameRow(ctx.tenantId, inv, name))
  }
  if (rows.length === 0) return { error: 'No valid names to add' }

  const { data, error } = await ctx.supabase
    .from('item_names')
    .upsert(rows, { onConflict: 'tenant_id,product_key,name_key', ignoreDuplicates: true })
    .select('id')
  if (error) return { error: error.message }
  revalidate()
  const added = data?.length || 0
  return { success: true, added, skipped: rows.length - added }
}
