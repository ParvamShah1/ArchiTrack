'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { getUserRole } from './auth'
import { can } from '@/lib/permission-guard'
import { productKey, realItemName } from '@/lib/item-name-key'

// All product types, in the business's own order. Read from product_types:
// a distinct over inventory stops at 1,000 rows and missed types for large
// catalogues.
export async function getProductTypes() {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('product_types')
    .select('name')
    .eq('tenant_id', tenantId)
    .order('sort_order')
    .order('name')

  if (error) {
    return { data: [], error: error.message }
  }

  return { data: [...new Set((data || []).map(t => t.name).filter(Boolean))], error: null }
}

// Get companies with their product type (the report filters them by the chosen type)
export async function getCompanies() {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('companies')
    .select('id, name, product_type')
    .eq('tenant_id', tenantId)
    .order('name')

  if (error) {
    return { data: [], error: error.message }
  }

  return { data, error: null }
}

// Get all grades (for MDF, Flexi products)
export async function getBoardGrades() {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('inventory')
    .select('grade, product_type')
    .eq('tenant_id', tenantId)
    .in('product_type', ['MDF', 'Flexi'])
    .not('grade', 'is', null)

  if (error) {
    return { data: [], error: error.message }
  }

  const uniqueGrades = [...new Set(data.map(item => item.grade))]
  return { data: uniqueGrades, error: null }
}

// Get Board companies (for reports)
export async function getBoardCompanies() {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('companies')
    .select('id, name')
    .eq('tenant_id', tenantId)
    .eq('product_type', 'Board')
    .order('name')

  if (error) {
    return { data: [], error: error.message }
  }

  return { data, error: null }
}

// Get grades for a specific product type
export async function getGradesByType(productType) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('inventory')
    .select('grade')
    .eq('tenant_id', tenantId)
    .eq('product_type', productType)
    .not('grade', 'is', null)

  if (error) {
    return { data: [], error: error.message }
  }

  const uniqueGrades = [...new Set(data.map(item => item.grade))]
  return { data: uniqueGrades, error: null }
}

// Get products by company (every product type except the grade-based MDF/Flexi)
export async function getProductsByCompany(companyId) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('inventory')
    .select('id, grade, measurement, thickness')
    .eq('tenant_id', tenantId)
    .eq('company_id', companyId)
    .order('grade')
    .order('measurement')
    .order('thickness')

  if (error) {
    return { data: [], error: error.message }
  }

  return { data, error: null }
}

// Get products by grade (for Board, MDF, Flexi)
export async function getProductsByGrade(grade) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('inventory')
    .select('id, measurement, thickness, product_type')
    .eq('tenant_id', tenantId)
    .eq('grade', grade)
    .order('measurement')

  if (error) {
    return { data: [], error: error.message }
  }

  return { data, error: null }
}

// The project's Data API "Max rows" is 1,000,000 (Supabase → Data API
// settings), so one request returns every line. Each request also asks for
// the exact count: if the database ever sends back fewer rows (the setting
// was lowered), the report says so instead of showing totals that are short.
const INCOMPLETE = 'The report is incomplete: the database returned fewer lines than exist. Check "Max rows" in Supabase → Data API settings.'

/** Every challan line in the dates matching the filters, with its challan date and stock item. */
async function readSalesLines(supabase, tenantId, { productType = null, companyId = null, grade = null, inventoryId = null, startDate = null, endDate = null } = {}) {
  const byStock = !!(productType || companyId || grade || inventoryId)
  const select = [
    'quantity, amount, description, inventory_id, challan_id',
    'challan:challans!inner(date)',
    `inventory:inventory${byStock ? '!inner' : ''}(product_type, company_id, grade, measurement, thickness, company:companies(name, show_name_on_items))`,
  ].join(', ')
  let q = supabase.from('challan_items').select(select, { count: 'exact' }).eq('tenant_id', tenantId)
  if (startDate) q = q.gte('challan.date', startDate)
  if (endDate) q = q.lte('challan.date', endDate)
  if (inventoryId) q = q.eq('inventory_id', inventoryId)
  if (productType) q = q.eq('inventory.product_type', productType)
  if (companyId) q = q.eq('inventory.company_id', companyId)
  if (grade) q = q.eq('inventory.grade', grade)
  const { data, error, count } = await q
  if (error) return { lines: [], error: error.message }
  if (count != null && (data || []).length < count) return { lines: [], error: INCOMPLETE }
  return { lines: data || [], error: null }
}

// Shared shape — server-side RPC `sales_report` returns flat rows; we shape them
// into the { challan: {...} } structure the existing UI expects.
function shapeReportRows(rows) {
  return (rows || []).map(r => ({
    id: r.id,
    description: r.description,
    quantity: r.quantity,
    rate: r.rate,
    amount: r.amount,
    challan: {
      challan_number: r.challan_number,
      date: r.challan_date,
      customer_name: r.customer_name,
    },
  }))
}

// Every challan line in the dates, newest first, with the totals. The totals
// come from challan_items itself: `sales_report` returns quantity as a whole
// number, which rounds fractional quantities (0.5 sheet) on the list.
async function callSalesReport(params) {
  const supabase = await createClient()
  const tenantId = await getTenantId()
  const [{ data, error, count }, all] = await Promise.all([
    supabase.rpc('sales_report', {
      p_tenant: tenantId,
      p_inventory_id: params.inventoryId || null,
      p_product_type: params.productType || null,
      p_company_id: params.companyId || null,
      p_grade: params.grade || null,
      p_start_date: params.startDate || null,
      p_end_date: params.endDate || null,
    }, { count: 'exact' }),
    readSalesLines(supabase, tenantId, params),
  ])

  const fail = (message) => ({ data: [], totalQuantity: 0, totalRevenue: 0, error: message })
  if (error) return fail(error.message)
  if (all.error) return fail(all.error)
  if (count != null && (data || []).length < count) return fail(INCOMPLETE)

  const totalQuantity = all.lines.reduce((sum, row) => sum + (Number(row.quantity) || 0), 0)
  const totalRevenue = all.lines.reduce((sum, row) => sum + (parseFloat(row.amount) || 0), 0)
  return { data: shapeReportRows(data), totalQuantity, totalRevenue, error: null }
}

// Get sales for a specific product
export async function getProductSales(inventoryId, startDate = null, endDate = null) {
  if (!inventoryId) {
    return { data: null, totalQuantity: 0, totalRevenue: 0, error: null }
  }
  return callSalesReport({ inventoryId, startDate, endDate })
}

// Get aggregated sales by product type
export async function getSalesByType(productType, startDate = null, endDate = null) {
  return callSalesReport({ productType, startDate, endDate })
}

// Get aggregated sales by company
export async function getSalesByCompany(companyId, startDate = null, endDate = null) {
  return callSalesReport({ companyId, startDate, endDate })
}

// Get aggregated sales by grade (for Board, MDF, Flexi)
export async function getSalesByBoardGrade(grade, startDate = null, endDate = null) {
  return callSalesReport({ grade, startDate, endDate })
}

// ---------------------------------------------------------------------------
// Sales by item: one row per item with the quantity sold (Dashboard → Sales
// Reports → "By item"). Same lines as the challan list (every challan line in
// the dates, filtered by type / company / grade / item), added up per item.
// An item in several warehouses is one row (grouped by product, not by stock
// row); a line typed on the challan instead of picked from stock is grouped
// by its description. Owner/manager only.
// ---------------------------------------------------------------------------


export async function getSalesByItem({ productType = null, companyId = null, grade = null, inventoryId = null, startDate = null, endDate = null } = {}) {
  const empty = { items: [], totalQuantity: 0, totalRevenue: 0 }
  const tenantId = await getTenantId()
  if (!tenantId) return { ...empty, error: 'No tenant selected' }
  const role = await getUserRole()
  // Owner and manager as before, plus anyone the owner gave the dashboard to
  if (role !== 'owner' && role !== 'manager' && !(await can('dashboard.view'))) {
    return { ...empty, error: 'Only the owner or a manager can see sales reports' }
  }
  const supabase = await createClient()

  const { lines, error } = await readSalesLines(supabase, tenantId, { productType, companyId, grade, inventoryId, startDate, endDate })
  if (error) return { ...empty, error }

  const items = new Map()
  for (const l of lines) {
    const inv = l.inventory
    const key = inv ? productKey(inv) : `custom|${String(l.description || '').trim().replace(/\s+/g, ' ').toLowerCase()}`
    const row = items.get(key) || {
      key,
      name: inv ? realItemName(inv) : (String(l.description || '').trim() || 'Item'),
      productType: inv?.product_type || 'Not from stock',
      quantity: 0,
      amount: 0,
      challans: new Set(),
    }
    row.quantity += Number(l.quantity) || 0
    row.amount += Number(l.amount) || 0
    row.challans.add(l.challan_id)
    items.set(key, row)
  }

  const round2 = (n) => Math.round(n * 100) / 100
  const out = [...items.values()]
    .map(r => ({ key: r.key, name: r.name, productType: r.productType, quantity: round2(r.quantity), amount: round2(r.amount), challans: r.challans.size }))
    .sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name))

  return {
    items: out,
    totalQuantity: round2(out.reduce((s, r) => s + r.quantity, 0)),
    totalRevenue: round2(out.reduce((s, r) => s + r.amount, 0)),
    error: null,
  }
}
