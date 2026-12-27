'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { featureOffError } from '@/lib/feature-guard'
import { permissionError } from '@/lib/permission-guard'
import { revalidatePath } from 'next/cache'

const REVALIDATE_PATH = '/dashboard/code-to-code'

// Prices are optional — an empty input stays NULL rather than becoming 0.
function parsePrice(value) {
  const trimmed = value?.toString().trim()
  if (!trimmed) return null
  const num = Number(trimmed)
  return Number.isFinite(num) && num >= 0 ? num : null
}

// ── Panels ──

export async function getPanels() {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('panels')
    .select('*, creditor:creditors(id, name), category:panel_categories(id, name)')
    .eq('tenant_id', tenantId)
    .order('panel_no')

  if (error) {
    console.error('Error fetching panels:', error)
    return []
  }

  return data
}

const PANELS_PAGE_SIZE = 50

export async function getPanelsPage({ page = 1, search = '', category = '', pageSize = PANELS_PAGE_SIZE } = {}) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const safePage = Math.max(1, parseInt(page, 10) || 1)
  const from = (safePage - 1) * pageSize
  const to = from + pageSize - 1

  let query = supabase
    .from('panels')
    .select('*, creditor:creditors(id, name), category:panel_categories(id, name)', { count: 'estimated' })
    .eq('tenant_id', tenantId)

  if (search) {
    const cleaned = search.replace(/[%_,()]/g, '').trim()
    if (cleaned) query = query.or(`panel_no.ilike.%${cleaned}%,design_code.ilike.%${cleaned}%`)
  }
  if (/^[0-9a-f-]{36}$/i.test(category)) query = query.eq('category_id', category)

  const { data, count, error } = await query.order('panel_no').range(from, to)
  if (error) {
    console.error('Error fetching panels page:', error)
    return { data: [], count: 0, page: safePage, pageSize }
  }
  return { data: data || [], count: count || 0, page: safePage, pageSize }
}

export async function createPanel(formData) {
  const featureOff = await featureOffError('code_to_code')
  if (featureOff) return { error: featureOff }
  const denied = await permissionError('code_to_code.create')
  if (denied) return { error: denied }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  // Stray spaces break the panel_no sort (a leading space sorts above every digit).
  const panelNo = cleanText(formData.get('panel_no'))
  const designCode = cleanText(formData.get('design_code'))
  if (!panelNo || !designCode) return { error: 'Panel No and Design Code are required' }

  const { error } = await supabase
    .from('panels')
    .insert([{
      tenant_id: tenantId,
      panel_no: panelNo,
      design_code: designCode,
      creditor_id: formData.get('creditor_id'),
      category_id: formData.get('category_id') || null,
      sales_price: parsePrice(formData.get('sales_price')),
      purchase_price: parsePrice(formData.get('purchase_price'))
    }])

  if (error) {
    if (error.code === '23505') {
      return { error: 'A panel with this number already exists' }
    }
    return { error: error.message }
  }

  revalidatePath(REVALIDATE_PATH)
  return { success: true }
}

export async function updatePanel(id, formData) {
  const featureOff = await featureOffError('code_to_code')
  if (featureOff) return { error: featureOff }
  const denied = await permissionError('code_to_code.edit')
  if (denied) return { error: denied }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  if (!tenantId) return { error: 'No tenant selected' }

  const panelNo = cleanText(formData.get('panel_no'))
  const designCode = cleanText(formData.get('design_code'))
  if (!panelNo || !designCode) return { error: 'Panel No and Design Code are required' }

  const { error } = await supabase
    .from('panels')
    .update({
      panel_no: panelNo,
      design_code: designCode,
      creditor_id: formData.get('creditor_id'),
      category_id: formData.get('category_id') || null,
      sales_price: parsePrice(formData.get('sales_price')),
      purchase_price: parsePrice(formData.get('purchase_price')),
      updated_at: new Date().toISOString()
    })
    .eq('id', id)
    .eq('tenant_id', tenantId)

  if (error) {
    if (error.code === '23505') {
      return { error: 'A panel with this number already exists' }
    }
    return { error: error.message }
  }

  revalidatePath(REVALIDATE_PATH)
  return { success: true }
}

export async function deletePanel(id) {
  const featureOff = await featureOffError('code_to_code')
  if (featureOff) return { error: featureOff }
  const denied = await permissionError('code_to_code.delete')
  if (denied) return { error: denied }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  if (!tenantId) return { error: 'No tenant selected' }

  const { error } = await supabase
    .from('panels')
    .delete()
    .eq('id', id)
    .eq('tenant_id', tenantId)

  if (error) return { error: error.message }

  revalidatePath(REVALIDATE_PATH)
  return { success: true }
}

// ── Orders ──

export async function getCodeOrders() {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('code_orders')
    .select('*')
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: false })

  if (error) {
    console.error('Error fetching code orders:', error)
    return []
  }

  return data
}

export async function createCodeOrder({ creditorId, creditorName, items }) {
  const featureOff = await featureOffError('code_to_code')
  if (featureOff) return { error: featureOff }
  const denied = await permissionError('code_to_code.create')
  if (denied) return { error: denied }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  if (!items?.length) return { error: 'Order has no items' }

  const { error } = await supabase
    .from('code_orders')
    .insert([{
      tenant_id: tenantId,
      creditor_id: creditorId,
      creditor_name: creditorName,
      items,
      total_items: items.length,
      total_quantity: items.reduce((sum, item) => sum + item.quantity, 0)
    }])

  if (error) return { error: error.message }

  revalidatePath(REVALIDATE_PATH)
  return { success: true }
}

export async function deleteCodeOrder(id) {
  const featureOff = await featureOffError('code_to_code')
  if (featureOff) return { error: featureOff }
  const denied = await permissionError('code_to_code.delete')
  if (denied) return { error: denied }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { error } = await supabase
    .from('code_orders')
    .delete()
    .eq('id', id)
    .eq('tenant_id', tenantId)

  if (error) return { error: error.message }

  revalidatePath(REVALIDATE_PATH)
  return { success: true }
}

export async function searchPanels(query) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  if (!query || query.length < 1) return []

  const { data, error } = await supabase
    .from('panels')
    .select('*, creditor:creditors(id, name), category:panel_categories(id, name)')
    .eq('tenant_id', tenantId)
    .or(`panel_no.ilike.%${query}%,design_code.ilike.%${query}%`)
    .order('panel_no')
    .limit(20)

  if (error) {
    console.error('Error searching panels:', error)
    return []
  }

  return data
}

// ── Insights ──

// Order history stores its items as a JSONB snapshot so it survives panel edits
// and deletions. Older snapshots predate categories and carry only panel_no /
// design_code / quantity, so the category is resolved by looking the panel back
// up; newer orders embed category_name and are read straight from the snapshot.
// Matching is done on a normalized panel_no because live data contains numbers
// that differ only by case or padding.
function panelKey(text) {
  return String(text || '').trim().toLowerCase()
}

const UNCATEGORISED = 'Uncategorised'

export async function getCodeToCodeInsights({ topPanelLimit = 10 } = {}) {
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return null

  const [ordersRes, panelsRes] = await Promise.all([
    supabase
      .from('code_orders')
      .select('id, items, created_at')
      .eq('tenant_id', tenantId),
    supabase
      .from('panels')
      .select('panel_no, design_code, category:panel_categories(name)')
      .eq('tenant_id', tenantId),
  ])

  if (ordersRes.error) {
    console.error('Error fetching code orders for insights:', ordersRes.error)
    return null
  }

  const panelByKey = new Map()
  for (const p of panelsRes.data || []) {
    panelByKey.set(panelKey(p.panel_no), p)
  }

  const orders = ordersRes.data || []
  const byCategory = new Map()
  const byPanel = new Map()

  let totalQuantity = 0
  let totalLineItems = 0
  let unresolvedLineItems = 0

  for (const order of orders) {
    const items = Array.isArray(order.items) ? order.items : []
    for (const item of items) {
      const quantity = Number(item.quantity) || 0
      if (quantity <= 0) continue

      const key = panelKey(item.panel_no)
      const panel = panelByKey.get(key)
      // Prefer the snapshot's own category (newer orders), fall back to the panel.
      const categoryName = item.category_name || panel?.category?.name || UNCATEGORISED
      if (!panel && !item.category_name) unresolvedLineItems++

      totalLineItems++
      totalQuantity += quantity

      byCategory.set(categoryName, (byCategory.get(categoryName) || 0) + quantity)

      const existing = byPanel.get(key)
      if (existing) {
        existing.quantity += quantity
        existing.orderCount++
      } else {
        byPanel.set(key, {
          panel_no: item.panel_no,
          design_code: item.design_code || panel?.design_code || '—',
          category: categoryName,
          quantity,
          orderCount: 1,
          missing: !panel,
        })
      }
    }
  }

  const categories = [...byCategory.entries()]
    .map(([name, quantity]) => ({
      name,
      quantity,
      share: totalQuantity > 0 ? quantity / totalQuantity : 0,
      isUncategorised: name === UNCATEGORISED,
    }))
    .sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name))

  const topPanels = [...byPanel.values()]
    .sort((a, b) => b.quantity - a.quantity || a.design_code.localeCompare(b.design_code))
    .slice(0, topPanelLimit)

  // The headline category ignores the Uncategorised bucket — it isn't a category
  // the business chose, just panels that haven't been tagged yet.
  const topCategory = categories.find(c => !c.isUncategorised) || null

  return {
    orderCount: orders.length,
    totalQuantity,
    totalLineItems,
    unresolvedLineItems,
    categories,
    topCategory,
    topPanels,
  }
}

// ── Excel import ──

// Rows come from a spreadsheet parsed in the browser. Each row is validated
// against the tenant's creditors and categories (matched by name), and either
// creates a new panel or updates the one that already has that panel_no.
// `dryRun` returns the per-row verdicts without writing so the UI can preview.

const IMPORT_MAX_ROWS = 2000
const IMPORT_CHUNK_SIZE = 200

function nameKey(text) {
  return String(text ?? '').trim().toLowerCase()
}

function cleanText(value) {
  return String(value ?? '').trim()
}

// Blank means "no value". Anything else must be a non-negative number.
// Returns { ok, value } so the caller can distinguish blank from invalid.
function parseImportPrice(value) {
  const trimmed = cleanText(value).replace(/[₹,\s]/g, '')
  if (!trimmed) return { ok: true, value: null }
  const num = Number(trimmed)
  if (!Number.isFinite(num) || num < 0) return { ok: false, value: null }
  return { ok: true, value: num }
}

export async function importPanels(rows, { dryRun = false } = {}) {
  const featureOff = await featureOffError('code_to_code')
  if (featureOff) return { error: featureOff }
  const denied = await permissionError('code_to_code.create')
  if (denied) return { error: denied }
  const supabase = await createClient()
  const tenantId = await getTenantId()

  if (!tenantId) return { error: 'No tenant selected' }
  if (!Array.isArray(rows) || rows.length === 0) return { error: 'The file has no data rows' }
  if (rows.length > IMPORT_MAX_ROWS) return { error: `Too many rows — the limit is ${IMPORT_MAX_ROWS} per import` }

  const [creditorsRes, categoriesRes, panelsRes] = await Promise.all([
    supabase.from('creditors').select('id, name').eq('tenant_id', tenantId),
    supabase.from('panel_categories').select('id, name').eq('tenant_id', tenantId),
    supabase.from('panels').select('id, panel_no, sales_price, purchase_price').eq('tenant_id', tenantId),
  ])
  const failed = creditorsRes.error || categoriesRes.error || panelsRes.error
  if (failed) return { error: failed.message }

  const creditorByName = new Map((creditorsRes.data || []).map(c => [nameKey(c.name), c]))
  const categoryByName = new Map((categoriesRes.data || []).map(c => [nameKey(c.name), c]))
  // The unique constraint is exact-case, so existing panels are matched exactly.
  const existingByPanelNo = new Map((panelsRes.data || []).map(p => [p.panel_no, p]))

  const seenInFile = new Set()
  const results = []
  const toWrite = []

  rows.forEach((row, index) => {
    const rowNumber = Number(row.rowNumber) || index + 2 // +2: header row and 1-based
    const panelNo = cleanText(row.panel_no)
    const designCode = cleanText(row.design_code)
    const categoryName = cleanText(row.category)
    const creditorName = cleanText(row.creditor)
    const salesPrice = parseImportPrice(row.sales_price)
    const purchasePrice = parseImportPrice(row.purchase_price)

    const problems = []
    if (!panelNo) problems.push('Panel No is required')
    if (!designCode) problems.push('Design Code is required')

    let category = null
    if (!categoryName) problems.push('Category is required')
    else {
      category = categoryByName.get(nameKey(categoryName))
      if (!category) problems.push(`Category "${categoryName}" not found`)
    }

    let creditor = null
    if (!creditorName) problems.push('Creditor is required')
    else {
      creditor = creditorByName.get(nameKey(creditorName))
      if (!creditor) problems.push(`Creditor "${creditorName}" not found`)
    }

    if (!salesPrice.ok) problems.push('Sales Price must be a number')
    if (!purchasePrice.ok) problems.push('Purchase Price must be a number')

    if (panelNo) {
      if (seenInFile.has(panelNo)) problems.push(`Panel No "${panelNo}" appears more than once in the file`)
      seenInFile.add(panelNo)
    }

    const existing = panelNo ? existingByPanelNo.get(panelNo) : null
    const summary = {
      rowNumber,
      panel_no: panelNo,
      design_code: designCode,
      category: category?.name || categoryName,
      creditor: creditor?.name || creditorName,
      sales_price: salesPrice.value,
      purchase_price: purchasePrice.value,
    }

    if (problems.length) {
      results.push({ ...summary, status: 'error', errors: problems })
      return
    }

    results.push({ ...summary, status: existing ? 'update' : 'new', errors: [] })

    // No id in the payload: the upsert matches existing rows on (tenant_id, panel_no)
    // and only the listed columns are updated, so created_at and id are untouched.
    toWrite.push({
      tenant_id: tenantId,
      panel_no: panelNo,
      design_code: designCode,
      creditor_id: creditor.id,
      category_id: category.id,
      // A blank price cell keeps the existing value on update instead of wiping it.
      sales_price: salesPrice.value ?? existing?.sales_price ?? null,
      purchase_price: purchasePrice.value ?? existing?.purchase_price ?? null,
      updated_at: new Date().toISOString(),
    })
  })

  const counts = {
    total: results.length,
    new: results.filter(r => r.status === 'new').length,
    update: results.filter(r => r.status === 'update').length,
    error: results.filter(r => r.status === 'error').length,
  }

  if (dryRun) return { success: true, dryRun: true, counts, results }

  if (toWrite.length === 0) return { error: 'No valid rows to import', counts, results }

  for (let i = 0; i < toWrite.length; i += IMPORT_CHUNK_SIZE) {
    const chunk = toWrite.slice(i, i + IMPORT_CHUNK_SIZE)
    const { error } = await supabase
      .from('panels')
      .upsert(chunk, { onConflict: 'tenant_id,panel_no' })
    if (error) {
      return {
        error: `Import stopped after ${i} rows: ${error.message}`,
        counts,
        results,
      }
    }
  }

  revalidatePath(REVALIDATE_PATH)
  return { success: true, dryRun: false, counts, results, imported: toWrite.length }
}
