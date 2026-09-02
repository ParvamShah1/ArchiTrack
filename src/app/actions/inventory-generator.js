'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { revalidatePath } from 'next/cache'
import {
  PLYWOOD_MEASUREMENTS,
  PLYWOOD_THICKNESS,
  BOARD_MEASUREMENTS,
  BOARD_THICKNESS,
  MDF_COLORS,
  MDF_THICKNESS,
  FLEXI_TYPES,
  FLEXI_THICKNESS
} from '@/lib/constants'

const DIM_FIELDS = [
  { field: 'measurement', configKey: 'measurements' },
  { field: 'grade', configKey: 'grades' },
  { field: 'thickness', configKey: 'thicknesses' },
]

// Inventory rows referenced by a challan or quotation line must be kept even
// at zero stock: the FK is ON DELETE SET NULL, and losing the link means a
// later challan edit/delete can no longer restore stock to that row.
async function referencedInventoryIds(supabase, tenantId, ids) {
  if (!ids.length) return new Set()
  const [c, q] = await Promise.all([
    supabase.from('challan_items').select('inventory_id').eq('tenant_id', tenantId).in('inventory_id', ids),
    supabase.from('quotation_items').select('inventory_id').eq('tenant_id', tenantId).in('inventory_id', ids),
  ])
  const out = new Set()
  for (const r of c.data || []) out.add(r.inventory_id)
  for (const r of q.data || []) out.add(r.inventory_id)
  return out
}

// Get product config for a tenant, falling back to hardcoded constants
async function getProductConfigForType(supabase, tenantId, productType) {
  const { data } = await supabase
    .from('product_config')
    .select('measurements, thicknesses, grades')
    .eq('tenant_id', tenantId)
    .eq('product_type', productType)
    .single()

  if (data) return data

  // Fallback to constants for default types
  switch (productType) {
    case 'Plywood':
      return { measurements: PLYWOOD_MEASUREMENTS, thicknesses: PLYWOOD_THICKNESS, grades: [] }
    case 'Board':
      return { measurements: BOARD_MEASUREMENTS, thicknesses: BOARD_THICKNESS, grades: [] }
    case 'MDF':
      return { measurements: [], thicknesses: MDF_THICKNESS, grades: MDF_COLORS }
    case 'Flexi':
      return { measurements: [], thicknesses: FLEXI_THICKNESS, grades: FLEXI_TYPES }
    default:
      return { measurements: [], thicknesses: [], grades: [] }
  }
}

/**
 * Bring one company's inventory rows in line with the tenant's product config.
 * Idempotent — safe to run on a brand-new company (creates every combo) or on
 * an existing one (only fills the gaps). Never deletes rows that hold stock.
 *
 * Matching is done on the *configured* dimensions only. A dimension with no
 * values in config is treated as a wildcard, so e.g. the 8×4 stored on MDF
 * rows for sqft rate calculation never causes extra rows to be created, and
 * emptying a dimension in settings never spawns null-valued duplicates.
 *
 * When a dimension goes from unconfigured to configured (rows have NULL where
 * config now has values), the NULL rows are migrated: zero-stock ones are
 * deleted and stocked ones are assigned to the first configured value so the
 * quantity stays visible on the grid instead of being orphaned.
 *
 * `opts.config` and `opts.existingRows` can be pre-fetched by callers that
 * already hold them (the inventory page self-heal) to avoid extra queries.
 */
export async function syncInventoryForCompany(companyId, productType, tenantId = null, opts = {}) {
  const supabase = await createClient()
  if (!tenantId) tenantId = await getTenantId()

  const config = opts.config || await getProductConfigForType(supabase, tenantId, productType)

  let existing = opts.existingRows
  if (!existing) {
    const { data, error } = await supabase
      .from('inventory')
      .select('id, measurement, grade, thickness, quantity')
      .eq('tenant_id', tenantId)
      .eq('product_type', productType)
      .eq('company_id', companyId)
    if (error) {
      console.error('Error fetching inventory for sync:', error)
      return { error: error.message }
    }
    existing = data || []
  }

  const configured = DIM_FIELDS
    .map(d => ({ ...d, values: (config[d.configKey] || []).filter(Boolean) }))
    .filter(d => d.values.length > 0)

  // The grid renders at most 2 axes and drops the one with the fewest values
  // (see getInventoryDims). Mirror that here so we never fan out rows on a
  // third dimension the grid can't show.
  while (configured.length > 2) {
    let minIdx = 0
    configured.forEach((d, i) => { if (d.values.length < configured[minIdx].values.length) minIdx = i })
    configured.splice(minIdx, 1)
  }

  // Nothing configured at all → nothing to generate
  if (configured.length === 0) return { success: true, added: 0, migrated: 0, removed: 0 }

  let migrated = 0
  let removed = 0

  // 1. Migrate rows that have NULL in a dimension that is now configured
  for (const dim of configured) {
    const nullRows = existing.filter(r => !r[dim.field])
    if (nullRows.length === 0) continue

    const zeroIds = nullRows.filter(r => !(r.quantity > 0)).map(r => r.id)
    const referenced = await referencedInventoryIds(supabase, tenantId, zeroIds)
    const toDelete = zeroIds.filter(id => !referenced.has(id))
    // Stocked rows, plus zero rows a challan still points at, get reassigned
    const toAssign = nullRows.filter(r => r.quantity > 0 || referenced.has(r.id))

    if (toDelete.length > 0) {
      const { error } = await supabase
        .from('inventory')
        .delete()
        .eq('tenant_id', tenantId)
        .in('id', toDelete)
      if (error) return { error: error.message }
      removed += toDelete.length
      existing = existing.filter(r => !toDelete.includes(r.id))
    }

    for (const row of toAssign) {
      const target = dim.values[0]
      // If a row already exists at the target slot, merge stock into it
      // rather than tripping the unique index.
      const clash = existing.find(r =>
        r.id !== row.id &&
        r[dim.field] === target &&
        DIM_FIELDS.every(d => d.field === dim.field || (r[d.field] || null) === (row[d.field] || null))
      )
      if (clash) {
        const merged = (clash.quantity || 0) + (row.quantity || 0)
        const { error: mergeError } = await supabase
          .from('inventory')
          .update({ quantity: merged })
          .eq('tenant_id', tenantId)
          .eq('id', clash.id)
        if (mergeError) return { error: mergeError.message }
        const { error: delError } = await supabase
          .from('inventory')
          .delete()
          .eq('tenant_id', tenantId)
          .eq('id', row.id)
        if (delError) return { error: delError.message }
        clash.quantity = merged
        existing = existing.filter(r => r.id !== row.id)
        migrated++
        continue
      }

      const { error } = await supabase
        .from('inventory')
        .update({ [dim.field]: target })
        .eq('tenant_id', tenantId)
        .eq('id', row.id)
      if (error) return { error: error.message }
      row[dim.field] = target
      migrated++
    }
  }

  // 2. Work out which configured combos have no row yet
  const keyOf = row => configured.map(d => row[d.field]).join('|')
  const present = new Set(existing.map(keyOf))

  // For unconfigured dims, carry over the value the company's rows already
  // share (if they all agree), so hidden per-row metadata stays consistent.
  const carryOver = {}
  for (const d of DIM_FIELDS) {
    if (configured.some(c => c.field === d.field)) continue
    const vals = new Set(existing.map(r => r[d.field]).filter(Boolean))
    carryOver[d.field] = vals.size === 1 ? [...vals][0] : null
  }

  const combos = []
  const walk = (idx, acc) => {
    if (idx === configured.length) {
      combos.push({ ...acc })
      return
    }
    const dim = configured[idx]
    for (const v of dim.values) {
      acc[dim.field] = v
      walk(idx + 1, acc)
    }
  }
  walk(0, {})

  const missing = combos
    .filter(c => !present.has(configured.map(d => c[d.field]).join('|')))
    .map(c => ({
      tenant_id: tenantId,
      product_type: productType,
      company_id: companyId,
      measurement: c.measurement ?? carryOver.measurement ?? null,
      grade: c.grade ?? carryOver.grade ?? null,
      thickness: c.thickness ?? carryOver.thickness ?? null,
      quantity: 0,
      notes: null,
    }))

  if (missing.length === 0) return { success: true, added: 0, migrated, removed }

  const { data, error } = await supabase
    .from('inventory')
    .insert(missing)
    .select('id')

  if (error) {
    console.error('Error syncing inventory for company:', error)
    return { error: error.message }
  }

  // No revalidatePath here — this is called from both server actions (which
  // revalidate themselves) and from a render-time self-heal in the inventory
  // page (which can't call revalidatePath during render). Callers handle it.
  return { success: true, added: data?.length || 0, migrated, removed }
}

/**
 * Sync every company of a product type. Used after a product_config change so
 * companies created earlier pick up the new sizes/thicknesses/grades.
 */
export async function syncInventoryForProductType(productType, tenantId = null) {
  const supabase = await createClient()
  if (!tenantId) tenantId = await getTenantId()

  const [{ data: companies, error: companiesError }, config] = await Promise.all([
    supabase
      .from('companies')
      .select('id, name')
      .eq('tenant_id', tenantId)
      .eq('product_type', productType),
    getProductConfigForType(supabase, tenantId, productType),
  ])

  if (companiesError) return { error: companiesError.message }
  if (!companies || companies.length === 0) {
    return { success: true, added: 0, migrated: 0, removed: 0, companies: 0 }
  }

  const { data: rows, error: rowsError } = await supabase
    .from('inventory')
    .select('id, company_id, measurement, grade, thickness, quantity')
    .eq('tenant_id', tenantId)
    .eq('product_type', productType)
  if (rowsError) return { error: rowsError.message }

  const byCompany = new Map()
  for (const r of rows || []) {
    if (!r.company_id) continue
    if (!byCompany.has(r.company_id)) byCompany.set(r.company_id, [])
    byCompany.get(r.company_id).push(r)
  }

  let added = 0, migrated = 0, removed = 0
  for (const company of companies) {
    const result = await syncInventoryForCompany(company.id, productType, tenantId, {
      config,
      existingRows: byCompany.get(company.id) || [],
    })
    if (result.error) return { error: `Failed for company ${company.name}: ${result.error}` }
    added += result.added
    migrated += result.migrated
    removed += result.removed
  }

  return { success: true, added, migrated, removed, companies: companies.length }
}

/**
 * After a value is removed from product_config, drop the now-unused inventory
 * rows for it — but only the ones with zero stock. Rows holding stock are
 * kept (challan items reference them by id and the grid still shows them),
 * and the count is returned so the UI can tell the user.
 */
export async function pruneInventoryValue(productType, field, value, tenantId = null) {
  const supabase = await createClient()
  if (!tenantId) tenantId = await getTenantId()

  const column = DIM_FIELDS.find(d => d.configKey === field)?.field
  if (!column) return { error: `Unknown config field "${field}"` }

  const { data: rows, error } = await supabase
    .from('inventory')
    .select('id, company_id, quantity')
    .eq('tenant_id', tenantId)
    .eq('product_type', productType)
    .eq(column, value)
  if (error) return { error: error.message }

  const zeroIds = (rows || []).filter(r => !(r.quantity > 0)).map(r => r.id)
  const referenced = await referencedInventoryIds(supabase, tenantId, zeroIds)
  const toDelete = zeroIds.filter(id => !referenced.has(id))
  const retainedRows = (rows || []).filter(r => r.quantity > 0 || referenced.has(r.id))

  if (toDelete.length > 0) {
    const { error: delError } = await supabase
      .from('inventory')
      .delete()
      .eq('tenant_id', tenantId)
      .in('id', toDelete)
    if (delError) return { error: delError.message }
  }

  return {
    success: true,
    deleted: toDelete.length,
    retained: retainedRows.length,
    retainedCompanies: new Set(retainedRows.map(r => r.company_id)).size,
  }
}

// Generate all inventory combinations for a newly created company.
// Kept as the historical entry point; it is now just an idempotent sync.
export async function generateInventoryForCompany(companyId, productType, tenantId = null) {
  const result = await syncInventoryForCompany(companyId, productType, tenantId)
  if (result.error) return result
  return { success: true, count: result.added }
}

// Initialize / repair inventory for every company of every product type.
export async function initializeInventory(tenantId = null) {
  const supabase = await createClient()
  if (!tenantId) tenantId = await getTenantId()

  const { data: companies, error: companiesError } = await supabase
    .from('companies')
    .select('id, name, product_type')
    .eq('tenant_id', tenantId)

  if (companiesError) {
    console.error('Error fetching companies:', companiesError)
    return { error: 'Failed to fetch companies: ' + companiesError.message }
  }

  let totalCreated = 0

  if (companies && companies.length > 0) {
    for (const company of companies) {
      const result = await syncInventoryForCompany(company.id, company.product_type, tenantId)
      if (result.error) {
        return { error: `Failed for company ${company.name}: ${result.error}` }
      }
      totalCreated += result.added || 0
    }
  }

  revalidatePath('/dashboard/inventory')
  return { success: true, totalCreated }
}
