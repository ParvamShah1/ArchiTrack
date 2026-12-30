'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenant, getTenantId } from '@/lib/tenant'
import { revalidatePath } from 'next/cache'
import { getUserRole } from './auth'
import { permissionError } from '@/lib/permission-guard'
import { featureOffError } from '@/lib/feature-guard'
import { isFeatureEnabled } from '@/lib/features'
import { productKey, realItemName } from '@/lib/item-name-key'
import { loadStockOptions } from '@/lib/stock-options'
import { getItemNameData } from './item-names'
import { parsePOQuantity, OPEN_STATUSES, PO_NOTES_MAX, poSupplierName, poLineStatus } from '@/lib/purchase-orders'

// Purchase orders (feature 'purchase_orders', switched on per business by the
// super admin), part of Purchases. A PO goes to a SUPPLIER (a creditor) and
// holds all their items across brands; it's sent as one WhatsApp message.
// Goods are received by recording a purchase bill from the PO — the bill's
// stock-linked lines add to stock and to the PO's received quantities
// (database trigger purchase_items_stock). Owner/manager only.
//
// Supplier of an item: its company's supplier, else its product type's
// (Purchase orders → Suppliers). Items with neither go to a "Supplier not
// set" draft, which needs a supplier before it can be sent.
//
// With "Create POs automatically" on (tenants.po_auto_create, needs Stock
// alerts), low / out-of-stock items are put into their supplier's draft
// whenever the dashboard, Inventory, Stock alerts or Purchase orders pages load.

const BASE = '/dashboard/purchases/orders'

async function context() {
  const off = (await featureOffError('inventory')) || (await featureOffError('purchase_orders'))
  if (off) return { error: off }
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }
  const denied = await permissionError('purchases.orders')
  if (denied) return { error: denied }
  return { supabase: await createClient(), tenantId, role: await getUserRole() }
}

function revalidate(id) {
  revalidatePath('/dashboard', 'layout')
  if (id) revalidatePath(`${BASE}/${id}`)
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

function skip(ctx, keys) {
  if (!keys.length) return null
  return ctx.supabase.from('po_skipped').upsert(
    keys.map(k => ({ tenant_id: ctx.tenantId, product_key: k })),
    { onConflict: 'tenant_id,product_key', ignoreDuplicates: true }
  )
}

// ---------------------------------------------------------------------------
// Automatic drafts
// ---------------------------------------------------------------------------

/** Runs the automatic fill when "Create POs automatically" is on. Called by pages on load; never throws. */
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

/** "Make PO from low stock": every alert item not on an open PO goes into its supplier's draft. */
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
  const { error } = await ctx.supabase.from('tenants').update({ po_auto_create: !!enabled }).eq('id', ctx.tenantId)
  if (error) return { error: error.message }
  if (enabled) await ctx.supabase.rpc('po_auto_fill', { p_tenant: ctx.tenantId, p_auto: true })
  revalidate()
  return { success: true }
}

// ---------------------------------------------------------------------------
// Suppliers (which creditor supplies which product type / company)
// ---------------------------------------------------------------------------

export async function getPOCreditors() {
  const ctx = await context()
  if (ctx.error) return []
  const { data } = await ctx.supabase.from('creditors').select('id, name, phone').eq('tenant_id', ctx.tenantId).order('name')
  return data || []
}

/** { productTypes: [{ id, name, supplierId }], companies: [{ id, name, productType, supplierId }], creditors } */
export async function getSupplierSetup() {
  const ctx = await context()
  if (ctx.error) return { error: ctx.error, productTypes: [], companies: [], creditors: [] }
  const [{ data: types }, { data: cos }, { data: creditors }] = await Promise.all([
    ctx.supabase.from('product_types').select('id, name, supplier_id, sort_order').eq('tenant_id', ctx.tenantId).order('sort_order').order('name'),
    ctx.supabase.from('companies').select('id, name, product_type, supplier_id').eq('tenant_id', ctx.tenantId).order('name'),
    ctx.supabase.from('creditors').select('id, name').eq('tenant_id', ctx.tenantId).order('name'),
  ])
  return {
    productTypes: (types || []).map(t => ({ id: t.id, name: t.name, supplierId: t.supplier_id })),
    companies: (cos || []).map(c => ({ id: c.id, name: c.name, productType: c.product_type, supplierId: c.supplier_id })),
    creditors: creditors || [],
  }
}

async function checkCreditor(ctx, creditorId) {
  if (!creditorId) return true
  const { data } = await ctx.supabase.from('creditors').select('id').eq('tenant_id', ctx.tenantId).eq('id', creditorId).maybeSingle()
  return !!data
}

// `{ refresh: false }`: Set up items shows the choice itself, so the action
// skips revalidatePath — that would make Next re-render the whole page (about
// 15 database requests) just to show what the user already picked. Pages
// that list suppliers are dynamic and read fresh data when opened anyway.
export async function setProductTypeSupplier(productTypeId, creditorId, { refresh = true } = {}) {
  const ctx = await context()
  if (ctx.error) return { error: ctx.error }
  if (!(await checkCreditor(ctx, creditorId))) return { error: 'Supplier not found' }
  const { error } = await ctx.supabase.from('product_types').update({ supplier_id: creditorId || null }).eq('tenant_id', ctx.tenantId).eq('id', productTypeId)
  if (error) return { error: error.message }
  if (refresh !== false) revalidatePath(`${BASE}/suppliers`)
  return { success: true }
}

/** A company's own supplier (overrides its product type's); null = use the product type's. */
export async function setCompanySupplier(companyId, creditorId, { refresh = true } = {}) {
  const ctx = await context()
  if (ctx.error) return { error: ctx.error }
  if (!(await checkCreditor(ctx, creditorId))) return { error: 'Supplier not found' }
  const { error } = await ctx.supabase.from('companies').update({ supplier_id: creditorId || null }).eq('tenant_id', ctx.tenantId).eq('id', companyId)
  if (error) return { error: error.message }
  if (refresh !== false) revalidatePath(`${BASE}/suppliers`)
  return { success: true }
}

/** { [productKey]: creditorId } — items with their own supplier. */
export async function getItemSupplierMap() {
  const ctx = await context()
  if (ctx.error) return {}
  const { data } = await ctx.supabase.from('item_suppliers').select('product_key, creditor_id').eq('tenant_id', ctx.tenantId)
  return Object.fromEntries((data || []).map(r => [r.product_key, r.creditor_id]))
}

/**
 * One item's own supplier (before its company's and product type's), for the
 * item that `inventoryId` is a row of; it covers every warehouse. null = use
 * the company's / product type's supplier again.
 */
export async function setItemSupplier(inventoryId, creditorId, { refresh = true } = {}) {
  const ctx = await context()
  if (ctx.error) return { error: ctx.error }
  if (!(await checkCreditor(ctx, creditorId))) return { error: 'Supplier not found' }
  const { data: inv } = await ctx.supabase
    .from('inventory')
    .select('product_type, company_id, grade, measurement, thickness')
    .eq('tenant_id', ctx.tenantId).eq('id', inventoryId).maybeSingle()
  if (!inv) return { error: 'Item not found' }
  const key = productKey(inv)
  const { error } = creditorId
    ? await ctx.supabase.from('item_suppliers').upsert({
        tenant_id: ctx.tenantId,
        product_type: inv.product_type,
        company_id: inv.company_id,
        grade: inv.grade,
        measurement: inv.measurement,
        thickness: inv.thickness,
        creditor_id: creditorId,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'tenant_id,product_key' })
    : await ctx.supabase.from('item_suppliers').delete().eq('tenant_id', ctx.tenantId).eq('product_key', key)
  if (error) return { error: error.message }
  if (refresh !== false) {
    revalidatePath(`${BASE}/suppliers`)
    revalidatePath('/dashboard/inventory/setup')
  }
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
    .select('id, po_number, creditor_id, creditor_name, company_name, status, auto_created, sent_at, closed_at, created_at, updated_at, purchase_order_items(quantity, received, selected)')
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
    return {
      id: po.id,
      poNumber: po.po_number,
      supplierName: poSupplierName(po),
      noSupplier: !po.creditor_id,
      status: po.status,
      autoCreated: po.auto_created,
      sentAt: po.sent_at,
      createdAt: po.created_at,
      lineCount: lines.length,
      allLines: (po.purchase_order_items || []).length,
      ordered: lines.reduce((s, l) => s + Number(l.quantity), 0),
      received: lines.reduce((s, l) => s + Math.min(Number(l.received), Number(l.quantity)), 0),
    }
  })
  return { orders, counts }
}

/** Current total stock (all warehouses) and level per product key. */
async function stockAndLevels(ctx, items) {
  const keys = [...new Set(items.map(i => i.product_key))]
  const stock = {}
  const levels = {}
  if (!keys.length) return { stock, levels }
  const companyIds = [...new Set(items.map(i => i.company_id).filter(Boolean))]
  const queries = []
  if (companyIds.length) {
    queries.push(ctx.supabase.from('inventory').select('product_type, company_id, grade, measurement, thickness, quantity')
      .eq('tenant_id', ctx.tenantId).in('company_id', companyIds).limit(10000))
  }
  if (items.some(i => !i.company_id)) {
    queries.push(ctx.supabase.from('inventory').select('product_type, company_id, grade, measurement, thickness, quantity')
      .eq('tenant_id', ctx.tenantId).is('company_id', null).limit(5000))
  }
  for (const { data } of await Promise.all(queries)) {
    for (const r of data || []) {
      const k = productKey(r)
      if (keys.includes(k)) stock[k] = (stock[k] || 0) + (Number(r.quantity) || 0)
    }
  }
  const { data: lv } = await ctx.supabase.from('stock_levels').select('product_key, low_level').eq('tenant_id', ctx.tenantId).in('product_key', keys)
  for (const r of lv || []) levels[r.product_key] = Number(r.low_level)
  return { stock, levels }
}

/**
 * A PO line's name as shown on screen and in the PDF. The name is saved when the
 * line is added, so lines added before a company's "show name on items" switch
 * was turned off still start with the company name: drop it here.
 */
function poLineDisplayName(item) {
  const desc = String(item.description || '').trim()
  const company = String(item.company?.name || '').trim()
  if (item.company?.show_name_on_items !== false || !company) return desc || 'Item'
  if (desc.toLowerCase().startsWith(company.toLowerCase() + ' ')) return desc.slice(company.length).trim() || 'Item'
  if (desc.toLowerCase() === company.toLowerCase()) return 'Item'
  return desc || 'Item'
}

/** One PO with its lines (current stock and level on each), its purchase bills and older receipts. */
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

  const [{ data: items }, { data: bills }, { data: receipts }] = await Promise.all([
    ctx.supabase.from('purchase_order_items').select('*, company:companies(name, show_name_on_items)').eq('tenant_id', ctx.tenantId).eq('po_id', id).order('product_type').order('description'),
    ctx.supabase.from('purchases').select('id, purchase_number, date, total_amount, rates_pending, created_at').eq('tenant_id', ctx.tenantId).eq('po_id', id).order('created_at', { ascending: false }),
    ctx.supabase.from('purchase_order_receipts').select('id, item_id, quantity, received_at').eq('tenant_id', ctx.tenantId).eq('po_id', id).order('received_at', { ascending: false }),
  ])
  const { stock, levels } = await stockAndLevels(ctx, items || [])

  return {
    po,
    items: (items || []).map(i => ({
      id: i.id,
      key: i.product_key,
      inventoryId: i.inventory_id,
      productType: i.product_type,
      description: poLineDisplayName(i),
      quantity: Number(i.quantity),
      received: Number(i.received),
      selected: i.selected,
      stock: stock[i.product_key] ?? null,
      lowLevel: levels[i.product_key] ?? null,
    })),
    bills: (bills || []).map(b => ({
      id: b.id,
      number: b.purchase_number,
      date: b.date,
      total: Number(b.total_amount),
      ratesPending: b.rates_pending,
    })),
    receipts: (receipts || []).map(r => ({ id: r.id, itemId: r.item_id, quantity: Number(r.quantity), receivedAt: r.received_at })),
  }
}

/**
 * (productKey, companyId, productType) → the supplier (creditor id) set for
 * that item, or null. Same rule as the database's po_item_supplier: the
 * item's own supplier, else its company's, else its product type's.
 */
async function supplierLookup(ctx) {
  const [{ data: items }, { data: cos }, { data: types }] = await Promise.all([
    ctx.supabase.from('item_suppliers').select('product_key, creditor_id').eq('tenant_id', ctx.tenantId),
    ctx.supabase.from('companies').select('id, supplier_id').eq('tenant_id', ctx.tenantId).not('supplier_id', 'is', null),
    ctx.supabase.from('product_types').select('name, supplier_id').eq('tenant_id', ctx.tenantId).not('supplier_id', 'is', null),
  ])
  const byItem = new Map((items || []).map(i => [i.product_key, i.creditor_id]))
  const byCompany = new Map((cos || []).map(c => [c.id, c.supplier_id]))
  const byType = new Map((types || []).map(t => [String(t.name || '').trim().toLowerCase(), t.supplier_id]))
  return (key, companyId, productType) =>
    (key && byItem.get(key)) || (companyId && byCompany.get(companyId)) || byType.get(String(productType || '').trim().toLowerCase()) || null
}

/**
 * Stock products that can be added to a PO: only the PO's supplier's items
 * (Purchase orders → Suppliers). A draft with no supplier yet gets everything.
 */
export async function getPOItemOptions(poId) {
  const ctx = await context()
  if (ctx.error) return []
  const options = await loadStockOptions(ctx.supabase, ctx.tenantId)
  const po = poId ? await loadPO(ctx, poId).catch(() => null) : null
  if (!po?.creditor_id) return options
  const supplierOf = await supplierLookup(ctx)
  return options.filter(o => supplierOf(o.key, o.companyId, o.productType) === po.creditor_id)
}

// ---------------------------------------------------------------------------
// Drafts
// ---------------------------------------------------------------------------

/** "New PO" for a supplier: its open draft (created if there is none). */
export async function createPurchaseOrder(creditorId) {
  const ctx = await context()
  if (ctx.error) return { error: ctx.error }
  if (!creditorId || !(await checkCreditor(ctx, creditorId))) return { error: 'Choose a supplier' }
  const { data, error } = await ctx.supabase.rpc('po_supplier_draft', { p_tenant: ctx.tenantId, p_creditor: creditorId, p_auto: false })
  if (error) return { error: error.message }
  revalidate()
  return { success: true, id: data }
}

/** Give a draft its supplier (merges into that supplier's draft if one is open). */
export async function setPOSupplier(poId, creditorId) {
  const ctx = await context()
  if (ctx.error) return { error: ctx.error }
  if (!creditorId) return { error: 'Choose a supplier' }
  const { data, error } = await ctx.supabase.rpc('po_set_supplier', { p_tenant: ctx.tenantId, p_po: poId, p_creditor: creditorId })
  if (error) return { error: error.message }
  revalidate(data)
  return { success: true, id: data, merged: data !== poId }
}

/**
 * Add a stock item to a draft: to `poId` if given (the PO page), else to the
 * item's supplier's draft (Stock alerts "Add to PO").
 */
export async function addPOItem(inventoryId, quantityText, poId = null) {
  const ctx = await context()
  if (ctx.error) return { error: ctx.error }
  const quantity = parsePOQuantity(quantityText)
  if (quantity === undefined) return { error: 'Enter a quantity above 0' }
  if (poId) {
    // Only this PO's supplier's items go on it
    const [po, { data: inv }] = await Promise.all([
      loadPO(ctx, poId).catch(() => null),
      ctx.supabase.from('inventory').select('product_type, company_id, grade, measurement, thickness').eq('tenant_id', ctx.tenantId).eq('id', inventoryId).maybeSingle(),
    ])
    if (po?.creditor_id && inv) {
      const s = (await supplierLookup(ctx))(productKey(inv), inv.company_id, inv.product_type)
      if (s !== po.creditor_id) {
        return { error: s ? 'This item comes from a different supplier — add it to that supplier\'s PO' : 'This item has no supplier set — set it in Purchase orders → Suppliers or on the item in Inventory → Set up items first' }
      }
    }
  }
  const { data, error } = await ctx.supabase.rpc('po_add_line', {
    p_tenant: ctx.tenantId,
    p_inventory: inventoryId,
    p_quantity: quantity,
    p_po: poId || null,
  })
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
  await skip(ctx, [it.product_key])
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

/** Draft → Sent. Unticked lines are dropped (and not added back automatically until restocked). */
export async function sendPurchaseOrder(poId) {
  const ctx = await context()
  if (ctx.error) return { error: ctx.error }
  const po = await loadPO(ctx, poId).catch(() => null)
  if (!po) return { error: 'Purchase order not found' }
  if (po.status !== 'draft') return { error: 'This PO was already sent' }
  if (!po.creditor_id) return { error: 'Choose the supplier first' }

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
    await skip(ctx, unticked.map(i => i.product_key))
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

/**
 * What "Receive goods" pre-fills on the purchase bill: the supplier and every
 * line still pending, with the quantity pending and the last rate paid to this
 * supplier for the item (blank if never bought).
 */
export async function getPOReceivePrefill(poId) {
  const ctx = await context()
  if (ctx.error) return { error: ctx.error }
  const po = await loadPO(ctx, poId).catch(() => null)
  if (!po) return { error: 'Purchase order not found' }
  if (!['sent', 'partly_received'].includes(po.status)) return { error: 'Goods can only be received on a sent PO' }
  if (!po.creditor_id) return { error: 'This PO has no supplier' }

  const { data: items } = await ctx.supabase
    .from('purchase_order_items')
    .select('id, product_key, product_type, company_id, grade, measurement, thickness, quantity, received, selected')
    .eq('tenant_id', ctx.tenantId)
    .eq('po_id', poId)
    .eq('selected', true)
  const pending = (items || []).filter(i => Number(i.received) < Number(i.quantity))
  if (!pending.length) return { error: 'Everything on this PO has been received' }

  // Stock row each line goes into (default warehouse) and its name
  const options = await loadStockOptions(ctx.supabase, ctx.tenantId)
  const byKey = new Map(options.map(o => [o.key, o]))

  // Last rate paid to this supplier per stock row
  const invIds = pending.map(i => byKey.get(i.product_key)?.inventoryId).filter(Boolean)
  const lastRate = {}
  if (invIds.length) {
    const { data: past } = await ctx.supabase
      .from('purchase_items')
      .select('inventory_id, rate, created_at, purchase:purchases!inner(creditor_id)')
      .eq('tenant_id', ctx.tenantId)
      .eq('purchase.creditor_id', po.creditor_id)
      .in('inventory_id', invIds)
      .gt('rate', 0)
      .order('created_at', { ascending: false })
      .limit(1000)
    for (const r of past || []) if (!(r.inventory_id in lastRate)) lastRate[r.inventory_id] = Number(r.rate)
  }

  const lines = []
  for (const i of pending) {
    const opt = byKey.get(i.product_key)
    if (!opt) continue
    lines.push({
      inventory_id: opt.inventoryId,
      po_item_id: i.id,
      description: opt.name || realItemName(i),
      quantity: Number(i.quantity) - Number(i.received),
      rate: lastRate[opt.inventoryId] ?? '',
    })
  }
  return { po: { id: po.id, po_number: po.po_number, creditor_id: po.creditor_id, creditor_name: po.creditor_name }, lines }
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

/** Cancel a draft or a sent PO nothing was received on. A cancelled draft's items aren't re-added automatically until restocked. */
export async function cancelPurchaseOrder(poId) {
  const ctx = await context()
  if (ctx.error) return { error: ctx.error }
  const po = await loadPO(ctx, poId).catch(() => null)
  if (!po) return { error: 'Purchase order not found' }
  if (!['draft', 'sent'].includes(po.status)) return { error: 'This PO can no longer be cancelled' }

  const { data: items } = await ctx.supabase.from('purchase_order_items').select('product_key, received').eq('tenant_id', ctx.tenantId).eq('po_id', poId)
  if ((items || []).some(i => Number(i.received) > 0)) return { error: 'Goods were received on this PO — close it instead' }
  if (po.status === 'draft') await skip(ctx, (items || []).map(i => i.product_key))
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
// Item search on the Purchase orders page
// ---------------------------------------------------------------------------

/**
 * Every item with the POs it's on, newest first; an item on no PO has an empty
 * `pos`. The page loads this once, when the search box is first used.
 * { items: [{ key, name, aliases, pos: [{ id, poNumber, supplierName, status, ticked, quantity, received, date, sent }] }] }
 */
export async function getPOSearchItems() {
  const ctx = await context()
  if (ctx.error) return { error: ctx.error, items: [] }

  async function loadLines() {
    const rows = []
    const PAGE = 1000
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await ctx.supabase
        .from('purchase_order_items')
        .select('id, product_key, description, quantity, received, selected, po:purchase_orders!inner(id, po_number, creditor_name, company_name, status, sent_at, created_at)')
        .eq('tenant_id', ctx.tenantId)
        .order('id')
        .range(from, from + PAGE - 1)
      if (error) throw new Error(error.message)
      rows.push(...(data || []))
      if (!data || data.length < PAGE) return rows
    }
  }

  let lines, options, names
  try {
    [lines, options, { names }] = await Promise.all([
      loadLines(),
      loadStockOptions(ctx.supabase, ctx.tenantId),
      getItemNameData(),
    ])
  } catch (e) {
    return { error: e.message, items: [] }
  }

  const byKey = new Map(options.map(o => [o.key, { key: o.key, name: o.name, aliases: names[o.key] || [], pos: [] }]))
  for (const l of lines) {
    // Lines left unticked when the PO was sent were never ordered
    if (!l.selected && l.po.status !== 'draft') continue
    // The item may since have been removed from stock: keep its PO name
    if (!byKey.has(l.product_key)) {
      byKey.set(l.product_key, { key: l.product_key, name: l.description, aliases: names[l.product_key] || [], pos: [] })
    }
    byKey.get(l.product_key).pos.push({
      id: l.po.id,
      poNumber: l.po.po_number,
      supplierName: poSupplierName(l.po),
      status: poLineStatus(l.po.status, l.quantity, l.received),
      ticked: l.selected,
      quantity: Number(l.quantity),
      received: Number(l.received),
      date: l.po.sent_at || l.po.created_at,
      sent: !!l.po.sent_at,
    })
  }
  for (const i of byKey.values()) i.pos.sort((a, b) => new Date(b.date) - new Date(a.date))
  return { items: [...byKey.values()] }
}

// ---------------------------------------------------------------------------
// For Stock alerts and the dashboard
// ---------------------------------------------------------------------------

/** Open-PO status per product key: { [key]: { poId, poNumber, status, sentAt, quantity, received } }. A sent PO wins over a draft. */
export async function getOpenPOStatus(keys) {
  if (!Array.isArray(keys) || keys.length === 0) return {}
  const ctx = await context()
  if (ctx.error) return {}
  const out = {}
  const rank = { sent: 2, partly_received: 2, draft: 1 }
  for (let i = 0; i < keys.length; i += 200) {
    const { data } = await ctx.supabase
      .from('purchase_order_items')
      .select('product_key, quantity, received, po:purchase_orders!inner(id, po_number, status, sent_at)')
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

/** Sent POs still waiting for goods: [{ id, poNumber, supplierName, sentAt, pending, ordered }]. */
export async function getPendingDeliveries() {
  const ctx = await context()
  if (ctx.error) return null
  const { data, error } = await ctx.supabase
    .from('purchase_orders')
    .select('id, po_number, creditor_name, company_name, status, sent_at, purchase_order_items(quantity, received, selected)')
    .eq('tenant_id', ctx.tenantId)
    .in('status', ['sent', 'partly_received'])
    .order('sent_at', { ascending: true })
    .limit(200)
  if (error) return []
  return (data || []).map(po => {
    const lines = (po.purchase_order_items || []).filter(l => l.selected)
    return {
      id: po.id,
      poNumber: po.po_number,
      supplierName: poSupplierName(po),
      status: po.status,
      sentAt: po.sent_at,
      ordered: lines.reduce((s, l) => s + Number(l.quantity), 0),
      pending: lines.reduce((s, l) => s + Math.max(0, Number(l.quantity) - Number(l.received)), 0),
    }
  })
}
