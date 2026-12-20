'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenant, getTenantId } from '@/lib/tenant'
import { revalidatePath } from 'next/cache'
import { getUserRole } from './auth'
import { featureOffError } from '@/lib/feature-guard'
import { isFeatureEnabled, hasWholesaleFeature } from '@/lib/features'
import { parseStockLevel } from '@/lib/stock-levels'
import { cleanItemName } from '@/lib/item-name-key'
import { sheetAxis, normalizeCode, cleanCode, parseStock, SHEET_MAX_ROWS } from '@/lib/item-setup'
import { syncInventoryForProductType } from './inventory-generator'
import { bulkSetStockLevels } from './stock-levels'
import { bulkAddItemNames } from './item-names'
import { setItemSupplier } from './purchase-orders'

// Inventory → Set up items: one sheet per product type + company where a row
// is an item (its code) with its stock, low-stock level and other names.
// Saving writes to the same tables the separate screens use (product_config,
// inventory, stock_levels, item_names). Owner/manager only. For product types
// whose items vary by a single dimension.

async function context() {
  const off = await featureOffError('inventory')
  if (off) return { error: off }
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }
  const role = await getUserRole()
  if (role !== 'owner' && role !== 'manager') return { error: 'Only the owner or a manager can set up items' }
  const tenant = await getTenant()
  if (!hasWholesaleFeature(tenant)) return { error: 'Item setup is not enabled for your business' }
  return { supabase: await createClient(), tenantId, tenant }
}

/**
 * The stock rows the sheet shows: one product type of one company, every
 * warehouse. Only these, so a page load doesn't fetch the whole catalogue.
 */
export async function getSheetInventory(productType, companyId) {
  const ctx = await context()
  if (ctx.error || !productType || !companyId) return []
  const { data } = await ctx.supabase
    .from('inventory')
    .select('id, product_type, company_id, grade, measurement, thickness, quantity, warehouse_id')
    .eq('tenant_id', ctx.tenantId)
    .eq('product_type', productType)
    .eq('company_id', companyId)
    .order('created_at', { ascending: false })
  return data || []
}

/** Saved other names of a company's items: { [productKey]: [{ id, name }] }. */
export async function getSheetItemNames(companyId) {
  const ctx = await context()
  if (ctx.error || !companyId || !isFeatureEnabled(ctx.tenant, 'item_aliases')) return {}
  const { data } = await ctx.supabase
    .from('item_names')
    .select('id, product_key, name')
    .eq('tenant_id', ctx.tenantId)
    .eq('company_id', companyId)
    .order('name')
    .limit(10000)
  const out = {}
  for (const r of data || []) (out[r.product_key] ||= []).push({ id: r.id, name: r.name })
  return out
}

/**
 * Save the sheet. `rows`: only the rows that are new or changed —
 *   { code, stock?, level?, addNames?, supplierId? }   (a field left out is not touched)
 * New codes are added to the product type's settings (so they exist for every
 * company of the type) and their stock rows are created. `stock` is the
 * quantity in `warehouseId` (default warehouse when omitted).
 */
export async function saveItemSheet({ productType, companyId, warehouseId = null, rows } = {}) {
  const ctx = await context()
  if (ctx.error) return { error: ctx.error }
  if (!Array.isArray(rows) || rows.length === 0) return { error: 'Nothing to save' }
  if (rows.length > SHEET_MAX_ROWS) return { error: `Too many rows at once (max ${SHEET_MAX_ROWS})` }

  const [{ data: company }, { data: config }, { data: warehouses }] = await Promise.all([
    ctx.supabase.from('companies').select('id, product_type').eq('tenant_id', ctx.tenantId).eq('id', companyId).maybeSingle(),
    ctx.supabase.from('product_config').select('measurements, thicknesses, grades').eq('tenant_id', ctx.tenantId).eq('product_type', productType).maybeSingle(),
    ctx.supabase.from('warehouses').select('id, is_default, sort_order, created_at').eq('tenant_id', ctx.tenantId)
      .order('is_default', { ascending: false }).order('sort_order').order('created_at'),
  ])
  if (!company || company.product_type !== productType) return { error: 'Company not found' }
  if (!config) return { error: 'This product type has no settings yet — open it once in Settings' }
  const axis = sheetAxis(config)
  if (!axis) return { error: 'This product type uses more than one dimension — set it up on the stock grid' }
  const defaultWh = warehouses?.[0]?.id || null
  const targetWh = warehouseId || defaultWh

  // Validate every row before writing anything
  const clean = []
  const seen = new Set()
  for (const r of rows) {
    const code = cleanCode(r?.code)
    if (!code) return { error: 'Every row needs a code (one line, up to 80 characters)' }
    const norm = normalizeCode(code)
    if (seen.has(norm)) return { error: `"${code}" is on the sheet twice` }
    seen.add(norm)
    const row = { code, norm }
    if (r.stock !== undefined && String(r.stock).trim() !== '') {
      row.stock = parseStock(r.stock)
      if (row.stock === undefined) return { error: `${code}: stock must be a whole number` }
    }
    if (r.level !== undefined) {
      if (parseStockLevel(r.level) === undefined) return { error: `${code}: low level must be a number above 0, or empty` }
      row.level = String(r.level).trim()
    }
    row.addNames = (Array.isArray(r.addNames) ? r.addNames : []).map(cleanItemName).filter(Boolean).slice(0, 10)
    // Item's own supplier (a creditor id), so a new row needs no second save
    if (typeof r.supplierId === 'string' && r.supplierId.trim() && r.supplierId.length <= 64) row.supplierId = r.supplierId.trim()
    clean.push(row)
  }

  // 1. New codes → product settings, then create their stock rows
  const current = (config[axis.configKey] || []).filter(Boolean)
  const known = new Set(current.map(normalizeCode))
  const newCodes = clean.filter(r => !known.has(r.norm)).map(r => r.code)
  if (newCodes.length) {
    const { error } = await ctx.supabase
      .from('product_config')
      .update({ [axis.configKey]: [...current, ...newCodes] })
      .eq('tenant_id', ctx.tenantId)
      .eq('product_type', productType)
    if (error) return { error: error.message }
    const sync = await syncInventoryForProductType(productType, ctx.tenantId)
    if (sync.error) return { error: `Codes were added, but their stock rows could not be created: ${sync.error}` }
  }

  // 2. This company's stock rows, by code
  const { data: inv, error: invErr } = await ctx.supabase
    .from('inventory')
    .select(`id, warehouse_id, quantity, ${axis.field}`)
    .eq('tenant_id', ctx.tenantId)
    .eq('product_type', productType)
    .eq('company_id', companyId)
    .limit(20000)
  if (invErr) return { error: invErr.message }
  const rowFor = new Map() // norm → { target (row in the chosen warehouse), any }
  for (const r of inv || []) {
    const norm = normalizeCode(r[axis.field])
    if (!norm) continue
    const e = rowFor.get(norm) || {}
    if ((r.warehouse_id || defaultWh) === targetWh) e.target = r
    e.any ||= r
    rowFor.set(norm, e)
  }

  const warnings = []
  const stockUpdates = []
  const levelGroups = new Map() // level text → [inventoryId]
  const nameEntries = []
  const supplierSets = [] // { inventoryId, creditorId, code }
  for (const r of clean) {
    const found = rowFor.get(r.norm)
    if (!found?.any) { warnings.push(`${r.code}: no stock row was created`); continue }
    if (r.stock !== undefined) {
      if (!found.target) warnings.push(`${r.code}: not in this warehouse, stock not set`)
      else if (Number(found.target.quantity) !== r.stock) stockUpdates.push({ id: found.target.id, quantity: r.stock })
    }
    const anyId = (found.target || found.any).id
    if (r.level !== undefined) {
      if (!levelGroups.has(r.level)) levelGroups.set(r.level, [])
      levelGroups.get(r.level).push(anyId)
    }
    for (const name of r.addNames) nameEntries.push({ inventoryId: anyId, name })
    if (r.supplierId) supplierSets.push({ inventoryId: anyId, creditorId: r.supplierId, code: r.code })
  }

  // 3. Stock
  for (let i = 0; i < stockUpdates.length; i += 20) {
    const results = await Promise.all(stockUpdates.slice(i, i + 20).map(u =>
      ctx.supabase.from('inventory').update({ quantity: u.quantity }).eq('tenant_id', ctx.tenantId).eq('id', u.id)
    ))
    const failed = results.find(x => x.error)
    if (failed) return { error: `Stock could not be saved: ${failed.error.message}` }
  }

  // 4. Low-stock levels (Stock alerts) and other names (Item names)
  if (levelGroups.size) {
    if (!isFeatureEnabled(ctx.tenant, 'stock_alerts')) warnings.push('Low levels were not saved — Stock alerts is off')
    else {
      for (const [text, ids] of levelGroups) {
        const r = await bulkSetStockLevels(ids, text)
        if (r.error) warnings.push(`Low level ${text || '(clear)'}: ${r.error}`)
      }
    }
  }
  if (nameEntries.length) {
    if (!isFeatureEnabled(ctx.tenant, 'item_aliases')) warnings.push('Other names were not saved — Item names is off')
    else {
      const r = await bulkAddItemNames(nameEntries)
      if (r.error && r.error !== 'No valid names to add') warnings.push(`Other names: ${r.error}`)
    }
  }

  // 5. Suppliers chosen on the sheet (same rules as Purchase orders → Suppliers)
  if (supplierSets.length) {
    if (!isFeatureEnabled(ctx.tenant, 'purchase_orders')) warnings.push('Suppliers were not saved — Purchase orders is off')
    else {
      for (let i = 0; i < supplierSets.length; i += 10) {
        const results = await Promise.all(supplierSets.slice(i, i + 10).map(s => setItemSupplier(s.inventoryId, s.creditorId)))
        results.forEach((x, j) => { if (x?.error) warnings.push(`${supplierSets[i + j].code}: supplier not saved (${x.error})`) })
      }
    }
  }

  revalidatePath('/dashboard', 'layout')
  return { success: true, added: newCodes.length, stockChanged: stockUpdates.length, warnings }
}

/**
 * Correct a mistyped code. The item keeps its stock, low level, other names
 * and supplier; the code changes for every company of the product type and in
 * every warehouse (one database transaction — rename_item_code). Printed
 * challans/bills and sent purchase orders keep the text they had.
 */
export async function renameItemCode({ productType, oldCode, newCode } = {}) {
  const ctx = await context()
  if (ctx.error) return { error: ctx.error }
  const code = cleanCode(newCode)
  if (!code) return { error: 'Enter a code (one line, up to 80 characters)' }
  if (!oldCode) return { error: 'Item not found' }
  if (code === oldCode) return { success: true, code }

  const { data: config } = await ctx.supabase
    .from('product_config').select('measurements, thicknesses, grades')
    .eq('tenant_id', ctx.tenantId).eq('product_type', productType).maybeSingle()
  if (!config) return { error: 'Product type not found' }
  const axis = sheetAxis(config)
  if (!axis) return { error: 'This product type uses more than one dimension — change its values in Settings' }

  const { error } = await ctx.supabase.rpc('rename_item_code', {
    p_tenant: ctx.tenantId,
    p_type: productType,
    p_field: axis.field,
    p_old: oldCode,
    p_new: code,
  })
  if (error) return { error: error.message }

  revalidatePath('/dashboard', 'layout')
  return { success: true, code }
}
