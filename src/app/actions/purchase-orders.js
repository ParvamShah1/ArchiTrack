'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenant, getTenantId } from '@/lib/tenant'
import { revalidatePath } from 'next/cache'
import { getUserRole } from './auth'
import { featureOffError } from '@/lib/feature-guard'
import { isFeatureEnabled } from '@/lib/features'
import { productKey, realItemName } from '@/lib/item-name-key'
import { parsePOQuantity, OPEN_STATUSES, PO_NOTES_MAX } from '@/lib/purchase-orders'

// Purchase orders (feature 'purchase_orders', switched on per business by the
// super admin). A PO goes to a factory (the items' company) and is sent as a
// WhatsApp message like a code-to-code order; goods received against it are
// added to stock (database function po_receive). Owner/manager only.
//
// With "Create POs automatically" on (tenants.po_auto_create, needs Stock
// alerts), out-of-stock / low-stock items are put into each factory's draft
// whenever the dashboard, Inventory, Stock alerts or Purchase orders pages
// load. With it off, "Make PO from low stock" does the same on demand.

async function context() {
  const off = (await featureOffError('inventory')) || (await featureOffError('purchase_orders'))
  if (off) return { error: off }
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }
  const role = await getUserRole()
  if (role !== 'owner' && role !== 'manager') return { error: 'Only the owner or a manager can manage purchase orders' }
  return { supabase: await createClient(), tenantId, role }
}

function revalidate(id) {
  revalidatePath('/dashboard', 'layout')
  if (id) revalidatePath(`/dashboard/inventory/purchase-orders/${id}`)
}

async function loadPO(ctx, id) {
  const { data, error } = await ctx.supabase
    .from('purchase_orders')
    .select('*')
    .eq('tenant_id', ctx.tenantId)
    .eq('id', id)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return data
}

function touch(ctx, id) {
  return ctx.supabase.from('purchase_orders').update({ updated_at: new Date().toISOString() }).eq('tenant_id', ctx.tenantId).eq('id', id)
}

// ---------------------------------------------------------------------------
// Automatic drafts
// ---------------------------------------------------------------------------

/**
 * Runs the automatic fill when this business has "Create POs automatically" on
 * (and Stock alerts on). Called by pages on load; never throws.
 */
export async function autoFillPurchaseOrders() {
  try {
    const tenant = await getTenant()
    if (!tenant?.po_auto_create) return 0
    if (!isFeatureEnabled(tenant, 'purchase_orders') || !isFeatureEnabled(tenant, 'stock_alerts') || !isFeatureEnabled(tenant, 'inventory')) return 0
    const ctx = await context()
    if (ctx.error) return 0
    const { data } = await ctx.supabase.rpc('po_auto_fill', { p_tenant: ctx.tenantId, p_auto: true })
    return Number(data) || 0
  } catch {
    return 0
  }
}

/** "Make PO from low stock": every alert item not on an open PO goes into its factory's draft. */
export async function makePOsFromLowStock() {
  const ctx = await context()
  if (ctx.error) return { error: ctx.error }
  const tenant = await getTenant()
  if (!isFeatureEnabled(tenant, 'stock_alerts')) return { error: 'Turn on Stock alerts to make POs from low stock' }
  const { data, error } = await ctx.supabase.rpc('po_auto_fill', { p_tenant: ctx.tenantId, p_auto: false })
  if (error) return { error: error.message }
  revalidate()
  return { success: true, added: Number(data) || 0 }
}

/** Owner: switch automatic drafts on/off. */
export async function setPOAutoCreate(enabled) {
  const ctx = await context()
  if (ctx.error) return { error: ctx.error }
  if (ctx.role !== 'owner') return { error: 'Only the owner can change this' }
  const { error } = await ctx.supabase
    .from('tenants')
    .update({ po_auto_create: !!enabled })
    .eq('id', ctx.tenantId)
  if (error) return { error: error.message }
  if (enabled) await ctx.supabase.rpc('po_auto_fill', { p_tenant: ctx.tenantId, p_auto: true })
  revalidate()
  return { success: true }
}

// ---------------------------------------------------------------------------
// Lists and details
// ---------------------------------------------------------------------------

const TABS = {
  drafts: ['draft'],
  sent: ['sent', 'partly_received'],
  done: ['received', 'closed', 'cancelled'],
}

/** POs for a tab (drafts | sent | done) with line counts and totals, plus tab counts. */
export async function getPurchaseOrders(tab = 'drafts') {
  const ctx = await context()
  if (ctx.error) return { error: ctx.error, orders: [], counts: {} }
  const statuses = TABS[tab] || TABS.drafts

  const { data, error } = await ctx.supabase
    .from('purchase_orders')
    .select('id, po_number, company_id, company_name, status, auto_created, sent_at, closed_at, created_at, updated_at, purchase_order_items(quantity, received, selected)')
    .eq('tenant_id', ctx.tenantId)
    .in('status', statuses)
    .order(tab === 'done' ? 'updated_at' : 'created_at', { ascending: false })
    .limit(tab === 'done' ? 100 : 500)
  if (error) return { error: error.message, orders: [], counts: {} }

  const { data: all } = await ctx.supabase
    .from('purchase_orders')
    .select('status')
    .eq('tenant_id', ctx.tenantId)
    .in('status', [...TABS.drafts, ...TABS.sent])
  const counts = { drafts: 0, sent: 0 }
  for (const r of all || []) counts[r.status === 'draft' ? 'drafts' : 'sent']++

  const orders = (data || []).map(po => {
    const lines = (po.purchase_order_items || []).filter(l => l.selected)
    const ordered = lines.reduce((s, l) => s + Number(l.quantity), 0)
    const received = lines.reduce((s, l) => s + Math.min(Number(l.received), Number(l.quantity)), 0)
    return {
      id: po.id,
      poNumber: po.po_number,
      companyName: po.company_name || 'No company',
      status: po.status,
      autoCreated: po.auto_created,
      sentAt: po.sent_at,
      closedAt: po.closed_at,
      createdAt: po.created_at,
      lineCount: lines.length,
      allLines: (po.purchase_order_items || []).length,
      ordered,
      received,
    }
  })
  return { orders, counts }
}

/** One PO with its lines (current stock and level on each) and delivery log. */
export async function getPurchaseOrder(id) {
  const ctx = await context()
  if (ctx.error) return { error: ctx.error }
  let po
  try {
    po = await loadPO(ctx, id)
  } catch (e) {
    return { error: e.message }
  }
  if (!po) return { error: 'Purchase order not found' }

  const [{ data: items }, { data: receipts }] = await Promise.all([
    ctx.supabase.from('purchase_order_items').select('*').eq('tenant_id', ctx.tenantId).eq('po_id', id).order('description'),
    ctx.supabase.from('purchase_order_receipts').select('id, item_id, quantity, received_at, warehouse:warehouses(name)').eq('tenant_id', ctx.tenantId).eq('po_id', id).order('received_at', { ascending: false }),
  ])

  // Current total stock (all warehouses) and level for each line's product
  const keys = [...new Set((items || []).map(i => i.product_key))]
  const stock = {}
  const levels = {}
  if (keys.length && po.company_id !== undefined) {
    let q = ctx.supabase
      .from('inventory')
      .select('product_type, company_id, grade, measurement, thickness, quantity')
      .eq('tenant_id', ctx.tenantId)
    q = po.company_id ? q.eq('company_id', po.company_id) : q.is('company_id', null)
    const { data: inv } = await q.limit(5000)
    for (const r of inv || []) {
      const k = productKey(r)
      if (keys.includes(k)) stock[k] = (stock[k] || 0) + (Number(r.quantity) || 0)
    }
    const { data: lv } = await ctx.supabase
      .from('stock_levels')
      .select('product_key, low_level')
      .eq('tenant_id', ctx.tenantId)
      .in('product_key', keys)
    for (const r of lv || []) levels[r.product_key] = Number(r.low_level)
  }

  return {
    po,
    items: (items || []).map(i => ({
      id: i.id,
      key: i.product_key,
      inventoryId: i.inventory_id,
      description: i.description,
      quantity: Number(i.quantity),
      received: Number(i.received),
      selected: i.selected,
      stock: stock[i.product_key] ?? null,
      lowLevel: levels[i.product_key] ?? null,
    })),
    receipts: (receipts || []).map(r => ({
      id: r.id,
      itemId: r.item_id,
      quantity: Number(r.quantity),
      receivedAt: r.received_at,
      warehouseName: r.warehouse?.name || null,
    })),
  }
}

/** Companies for "New PO". */
export async function getPOCompanies() {
  const ctx = await context()
  if (ctx.error) return []
  const { data } = await ctx.supabase
    .from('companies')
    .select('id, name, product_type')
    .eq('tenant_id', ctx.tenantId)
    .order('name')
  return data || []
}

/** One option per product of a company, for adding lines to its PO. */
export async function getPOCompanyItems(companyId) {
  const ctx = await context()
  if (ctx.error) return []
  let q = ctx.supabase
    .from('inventory')
    .select('id, product_type, company_id, grade, measurement, thickness, quantity, created_at, company:companies(name)')
    .eq('tenant_id', ctx.tenantId)
    .order('created_at')
  q = companyId ? q.eq('company_id', companyId) : q.is('company_id', null)
  const { data } = await q.limit(5000)
  const byKey = new Map()
  for (const r of data || []) {
    const k = productKey(r)
    const cur = byKey.get(k)
    if (cur) cur.stock += Number(r.quantity) || 0
    else byKey.set(k, { inventoryId: r.id, key: k, name: realItemName(r), stock: Number(r.quantity) || 0 })
  }
  return [...byKey.values()].sort((a, b) => a.name.localeCompare(b.name))
}

// ---------------------------------------------------------------------------
// Drafts
// ---------------------------------------------------------------------------

/** "New PO" for a factory: its open draft (created if there is none). */
export async function createPurchaseOrder(companyId) {
  const ctx = await context()
  if (ctx.error) return { error: ctx.error }
  if (companyId) {
    const { data: co } = await ctx.supabase.from('companies').select('id').eq('tenant_id', ctx.tenantId).eq('id', companyId).maybeSingle()
    if (!co) return { error: 'Company not found' }
  }
  const { data, error } = await ctx.supabase.rpc('po_draft_for', { p_tenant: ctx.tenantId, p_company: companyId || null, p_auto: false })
  if (error) return { error: error.message }
  revalidate()
  return { success: true, id: data }
}

/** Add an inventory item to its factory's draft (Stock alerts "Add to PO", or the PO page). */
export async function addPOItem(inventoryId, quantityText) {
  const ctx = await context()
  if (ctx.error) return { error: ctx.error }
  const quantity = parsePOQuantity(quantityText)
  if (quantity === undefined) return { error: 'Enter a quantity above 0' }
  const { data, error } = await ctx.supabase.rpc('po_add_item', { p_tenant: ctx.tenantId, p_inventory: inventoryId, p_quantity: quantity })
  if (error) return { error: error.message }
  revalidate(data)
  return { success: true, poId: data }
}

async function draftLine(ctx, itemId) {
  const { data: it } = await ctx.supabase
    .from('purchase_order_items')
    .select('id, po_id, product_key, po:purchase_orders(status)')
    .eq('tenant_id', ctx.tenantId)
    .eq('id', itemId)
    .maybeSingle()
  if (!it) return { error: 'Line not found' }
  if (it.po?.status !== 'draft') return { error: 'Only a draft PO can be changed' }
  return { it }
}

/** Draft line: change the quantity and/or the tick. */
export async function updatePOItem(itemId, { quantity, selected } = {}) {
  const ctx = await context()
  if (ctx.error) return { error: ctx.error }
  const { it, error: bad } = await draftLine(ctx, itemId)
  if (bad) return { error: bad }
  const patch = {}
  if (quantity !== undefined) {
    const q = parsePOQuantity(quantity)
    if (q === undefined) return { error: 'Enter a quantity above 0' }
    patch.quantity = q
  }
  if (selected !== undefined) patch.selected = !!selected
  if (!Object.keys(patch).length) return { success: true }
  const { error } = await ctx.supabase.from('purchase_order_items').update(patch).eq('tenant_id', ctx.tenantId).eq('id', itemId)
  if (error) return { error: error.message }
  await touch(ctx, it.po_id)
  return { success: true, quantity: patch.quantity }
}

/** Draft line: remove it. It isn't added back automatically until restocked. */
export async function removePOItem(itemId) {
  const ctx = await context()
  if (ctx.error) return { error: ctx.error }
  const { it, error: bad } = await draftLine(ctx, itemId)
  if (bad) return { error: bad }
  await ctx.supabase.from('po_skipped').upsert([{ tenant_id: ctx.tenantId, product_key: it.product_key }], { onConflict: 'tenant_id,product_key', ignoreDuplicates: true })
  const { error } = await ctx.supabase.from('purchase_order_items').delete().eq('tenant_id', ctx.tenantId).eq('id', itemId)
  if (error) return { error: error.message }
  await touch(ctx, it.po_id)
  revalidate(it.po_id)
  return { success: true }
}

export async function updatePONotes(poId, notes) {
  const ctx = await context()
  if (ctx.error) return { error: ctx.error }
  const text = String(notes ?? '').trim()
  if (text.length > PO_NOTES_MAX) return { error: `Notes can be at most ${PO_NOTES_MAX} characters` }
  const { error } = await ctx.supabase
    .from('purchase_orders')
    .update({ notes: text || null, updated_at: new Date().toISOString() })
    .eq('tenant_id', ctx.tenantId)
    .eq('id', poId)
    .in('status', OPEN_STATUSES)
  if (error) return { error: error.message }
  return { success: true }
}

/**
 * Draft → Sent. Unticked lines are dropped (and not added back automatically
 * until restocked). The caller has already opened the WhatsApp message.
 */
export async function sendPurchaseOrder(poId) {
  const ctx = await context()
  if (ctx.error) return { error: ctx.error }
  const po = await loadPO(ctx, poId).catch(() => null)
  if (!po) return { error: 'Purchase order not found' }
  if (po.status !== 'draft') return { error: 'This PO was already sent' }

  const { data: items, error } = await ctx.supabase
    .from('purchase_order_items')
    .select('id, product_key, selected')
    .eq('tenant_id', ctx.tenantId)
    .eq('po_id', poId)
  if (error) return { error: error.message }
  const ticked = (items || []).filter(i => i.selected)
  if (ticked.length === 0) return { error: 'Tick at least one item to order' }

  const unticked = (items || []).filter(i => !i.selected)
  if (unticked.length) {
    await ctx.supabase.from('po_skipped').upsert(
      unticked.map(i => ({ tenant_id: ctx.tenantId, product_key: i.product_key })),
      { onConflict: 'tenant_id,product_key', ignoreDuplicates: true }
    )
    const { error: delErr } = await ctx.supabase.from('purchase_order_items').delete().eq('tenant_id', ctx.tenantId).in('id', unticked.map(i => i.id))
    if (delErr) return { error: delErr.message }
  }

  const now = new Date().toISOString()
  const { error: upErr } = await ctx.supabase
    .from('purchase_orders')
    .update({ status: 'sent', sent_at: now, updated_at: now })
    .eq('tenant_id', ctx.tenantId)
    .eq('id', poId)
    .eq('status', 'draft')
  if (upErr) return { error: upErr.message }
  revalidate(poId)
  return { success: true }
}

// ---------------------------------------------------------------------------
// Sent POs
// ---------------------------------------------------------------------------

/** Goods arrived: lines [{ itemId, quantity }] go into stock in the chosen warehouse. */
export async function receiveGoods(poId, lines, warehouseId = null) {
  const ctx = await context()
  if (ctx.error) return { error: ctx.error }
  if (!Array.isArray(lines)) return { error: 'Nothing to receive' }
  const payload = []
  for (const l of lines) {
    const text = String(l?.quantity ?? '').trim()
    if (!text || Number(text) === 0) continue
    const q = parsePOQuantity(text)
    if (q === undefined) return { error: 'Quantities must be numbers above 0' }
    payload.push({ item_id: l.itemId, quantity: q })
  }
  if (payload.length === 0) return { error: 'Enter the quantity received on at least one item' }

  const { data, error } = await ctx.supabase.rpc('po_receive', {
    p_tenant: ctx.tenantId,
    p_po: poId,
    p_lines: payload,
    p_warehouse: warehouseId || null,
  })
  if (error) return { error: error.message }
  revalidate(poId)
  revalidatePath('/dashboard/inventory', 'layout')
  return { success: true, status: data }
}

/** The rest isn't coming: close the PO so those items can be ordered again. */
export async function closePurchaseOrder(poId) {
  const ctx = await context()
  if (ctx.error) return { error: ctx.error }
  const now = new Date().toISOString()
  const { data, error } = await ctx.supabase
    .from('purchase_orders')
    .update({ status: 'closed', closed_at: now, updated_at: now })
    .eq('tenant_id', ctx.tenantId)
    .eq('id', poId)
    .in('status', ['sent', 'partly_received'])
    .select('id')
  if (error) return { error: error.message }
  if (!data?.length) return { error: 'Only a sent PO can be closed' }
  revalidate(poId)
  return { success: true }
}

/**
 * Cancel a draft or a sent PO nothing was received on. A cancelled draft's
 * items aren't added back automatically until restocked.
 */
export async function cancelPurchaseOrder(poId) {
  const ctx = await context()
  if (ctx.error) return { error: ctx.error }
  const po = await loadPO(ctx, poId).catch(() => null)
  if (!po) return { error: 'Purchase order not found' }
  if (!['draft', 'sent'].includes(po.status)) return { error: 'This PO can no longer be cancelled' }

  const { data: items } = await ctx.supabase
    .from('purchase_order_items')
    .select('product_key, received')
    .eq('tenant_id', ctx.tenantId)
    .eq('po_id', poId)
  if ((items || []).some(i => Number(i.received) > 0)) return { error: 'Goods were received on this PO — close it instead' }
  if (po.status === 'draft' && items?.length) {
    await ctx.supabase.from('po_skipped').upsert(
      items.map(i => ({ tenant_id: ctx.tenantId, product_key: i.product_key })),
      { onConflict: 'tenant_id,product_key', ignoreDuplicates: true }
    )
  }
  const now = new Date().toISOString()
  const { error } = await ctx.supabase
    .from('purchase_orders')
    .update({ status: 'cancelled', closed_at: now, updated_at: now })
    .eq('tenant_id', ctx.tenantId)
    .eq('id', poId)
    .eq('status', po.status)
  if (error) return { error: error.message }
  revalidate(poId)
  return { success: true }
}

// ---------------------------------------------------------------------------
// For Stock alerts and the dashboard
// ---------------------------------------------------------------------------

/**
 * Open-PO status per product key: { [key]: { poId, poNumber, status, sentAt, quantity, received } }.
 * A sent PO wins over a draft. {} when the feature is off.
 */
export async function getOpenPOStatus(keys) {
  if (!Array.isArray(keys) || keys.length === 0) return {}
  const ctx = await context()
  if (ctx.error) return {}
  const out = {}
  const rank = { sent: 2, partly_received: 2, draft: 1 }
  for (let i = 0; i < keys.length; i += 200) {
    const { data } = await ctx.supabase
      .from('purchase_order_items')
      .select('product_key, quantity, received, selected, po:purchase_orders!inner(id, po_number, status, sent_at)')
      .eq('tenant_id', ctx.tenantId)
      .in('product_key', keys.slice(i, i + 200))
      .in('po.status', OPEN_STATUSES)
    for (const r of data || []) {
      if (r.po.status !== 'draft' && Number(r.received) >= Number(r.quantity)) continue
      const cur = out[r.product_key]
      if (cur && rank[cur.status] >= rank[r.po.status]) continue
      out[r.product_key] = {
        poId: r.po.id,
        poNumber: r.po.po_number,
        status: r.po.status,
        sentAt: r.po.sent_at,
        quantity: Number(r.quantity),
        received: Number(r.received),
      }
    }
  }
  return out
}

/** Sent POs still waiting for goods, for the dashboard: [{ id, poNumber, companyName, sentAt, pending, ordered }]. */
export async function getPendingDeliveries() {
  const ctx = await context()
  if (ctx.error) return null
  const { data, error } = await ctx.supabase
    .from('purchase_orders')
    .select('id, po_number, company_name, status, sent_at, purchase_order_items(quantity, received, selected)')
    .eq('tenant_id', ctx.tenantId)
    .in('status', ['sent', 'partly_received'])
    .order('sent_at', { ascending: true })
    .limit(200)
  if (error) return []
  return (data || []).map(po => {
    const lines = (po.purchase_order_items || []).filter(l => l.selected)
    const ordered = lines.reduce((s, l) => s + Number(l.quantity), 0)
    const pending = lines.reduce((s, l) => s + Math.max(0, Number(l.quantity) - Number(l.received)), 0)
    return { id: po.id, poNumber: po.po_number, companyName: po.company_name || 'No company', status: po.status, sentAt: po.sent_at, ordered, pending }
  })
}
