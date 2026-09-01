'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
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

export async function getPanelsPage({ page = 1, search = '', pageSize = PANELS_PAGE_SIZE } = {}) {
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

  const { data, count, error } = await query.order('panel_no').range(from, to)
  if (error) {
    console.error('Error fetching panels page:', error)
    return { data: [], count: 0, page: safePage, pageSize }
  }
  return { data: data || [], count: count || 0, page: safePage, pageSize }
}

export async function createPanel(formData) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { error } = await supabase
    .from('panels')
    .insert([{
      tenant_id: tenantId,
      panel_no: formData.get('panel_no'),
      design_code: formData.get('design_code'),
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
  const supabase = await createClient()
  const tenantId = await getTenantId()

  if (!tenantId) return { error: 'No tenant selected' }

  const { error } = await supabase
    .from('panels')
    .update({
      panel_no: formData.get('panel_no'),
      design_code: formData.get('design_code'),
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
