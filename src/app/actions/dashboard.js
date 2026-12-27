'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { can } from '@/lib/permission-guard'
import {
  istStartOfMonth,
  istStartOfPrevMonth,
  istEndOfPrevMonth,
  istKeyOffset,
  normalizeDateValue,
} from '@/lib/ist'

/**
 * Aggregate stats for the main dashboard overview.
 * Returns:
 *   - total_sales_month: sum of challan total_amount in current month
 *   - last_month_sales: same, previous month (for % comparison)
 *   - pending_payments: sum across customers of (billed - returned - paid). Only for manager/owner.
 *   - pending_invoice_count: number of customers with positive pending balance
 *   - inventory_total: sum of quantity across inventory rows
 *   - inventory_breakdown: short string like "PLY · MDF · LAM"
 *   - active_customers: count of customers
 *   - new_customers_month: customers added this month
 *   - sales_by_day: [{ day: 'Mon', date: 21, amount: 12345 }, ...] for last 9 days
 *   - recent_challans: 3 most recent
 */
export async function getDashboardStats() {
  const supabase = await createClient()
  const tenantId = await getTenantId()
  // Money owed is part of the customer ledger
  const isManager = await can('customers.ledger')

  if (!tenantId) return null
  if (!(await can('dashboard.view'))) return null

  const now = new Date()
  const startOfMonth = istStartOfMonth(now)
  const startOfPrevMonth = istStartOfPrevMonth(now)
  const endOfPrevMonth = istEndOfPrevMonth(now)

  // Build the 9-day window up-front so the dailySales query can run in the parallel batch
  const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const days = []
  for (let i = 8; i >= 0; i--) {
    const { iso, weekday } = istKeyOffset(i, now)
    days.push({ iso, day: dayLabels[weekday], amount: 0 })
  }
  const earliest = days[0].iso

  // Fire every query in parallel — none of them depend on each other's results.
  // Manager-only pending-payment queries resolve to null for non-managers.
  const noop = Promise.resolve({ data: null })
  const [
    monthChallansRes,
    prevChallansRes,
    balancesRes,
    invRowsRes,
    activeCustomersRes,
    newCustomersMonthRes,
    dailySalesRes,
    recentChallansRes,
  ] = await Promise.all([
    supabase.from('challans')
      .select('total_amount, date')
      .eq('tenant_id', tenantId)
      .gte('date', startOfMonth),
    supabase.from('challans')
      .select('total_amount')
      .eq('tenant_id', tenantId)
      .gte('date', startOfPrevMonth)
      .lte('date', endOfPrevMonth),
    isManager
      ? supabase.from('customers').select('total_billed, total_paid, total_returned').eq('tenant_id', tenantId).gt('total_billed', 0)
      : noop,
    supabase.from('inventory').select('quantity, product_type').eq('tenant_id', tenantId),
    supabase.from('customers').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId),
    supabase.from('customers').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId).gte('created_at', startOfMonth),
    supabase.from('challans').select('total_amount, date').eq('tenant_id', tenantId).gte('date', earliest),
    supabase.from('challans')
      .select('id, challan_number, customer_name, total_amount, date')
      .eq('tenant_id', tenantId)
      .order('created_at', { ascending: false })
      .limit(3),
  ])

  // --- Sales totals ---
  const total_sales_month = (monthChallansRes.data || []).reduce(
    (s, c) => s + (parseFloat(c.total_amount) || 0), 0)
  const last_month_sales = (prevChallansRes.data || []).reduce(
    (s, c) => s + (parseFloat(c.total_amount) || 0), 0)
  const month_change_pct = last_month_sales > 0
    ? ((total_sales_month - last_month_sales) / last_month_sales) * 100
    : null

  // --- Pending payments (manager only) ---
  let pending_payments = 0
  let pending_invoice_count = 0
  if (isManager) {
    // The balances the customer list shows: billed, less goods returned and paid
    for (const c of balancesRes.data || []) {
      const pending = (parseFloat(c.total_billed) || 0) - (parseFloat(c.total_returned) || 0) - (parseFloat(c.total_paid) || 0)
      if (pending > 0) {
        pending_payments += pending
        pending_invoice_count += 1
      }
    }
  }

  // --- Inventory ---
  const invRows = invRowsRes.data || []
  const inventory_total = invRows.reduce((s, r) => s + (parseInt(r.quantity, 10) || 0), 0)
  const typeShortMap = { Plywood: 'PLY', Board: 'BRD', MDF: 'MDF', Flexi: 'FLX' }
  const distinctTypes = Array.from(new Set(
    invRows.map(r => typeShortMap[r.product_type] || r.product_type).filter(Boolean)
  ))
  const inventory_breakdown = distinctTypes.slice(0, 3).join(' · ')

  // --- Sales by day (last 9 IST days) ---
  const dayMap = new Map(days.map(d => [d.iso, d]))
  for (const c of dailySalesRes.data || []) {
    const key = normalizeDateValue(c.date)
    const slot = dayMap.get(key)
    if (slot) slot.amount += parseFloat(c.total_amount) || 0
  }
  const sales_by_day = days.map(d => ({ day: d.day, date: Number(d.iso.slice(8)), amount: d.amount }))

  return {
    total_sales_month,
    last_month_sales,
    month_change_pct,
    pending_payments: isManager ? pending_payments : null,
    pending_invoice_count: isManager ? pending_invoice_count : null,
    inventory_total,
    inventory_breakdown,
    active_customers: activeCustomersRes.count || 0,
    new_customers_month: newCustomersMonthRes.count || 0,
    sales_by_day,
    recent_challans: recentChallansRes.data || [],
    is_manager: isManager,
  }
}

/**
 * Overview, Money: the customers who owe the most (same balance as the customer
 * list) and the total owed to creditors. Each part needs its ledger permission;
 * without it the part comes back empty (`owing: []`, `toPay: null`).
 */
export async function getMoneyOwed({ limit = 4 } = {}) {
  const tenantId = await getTenantId()
  if (!tenantId) return { owing: [], toPay: null }
  const [seeCustomers, seeCreditors, supabase] = await Promise.all([can('customers.ledger'), can('creditors.ledger'), createClient()])
  const none = Promise.resolve({ data: null })

  const [customers, purchases, payments] = await Promise.all([
    seeCustomers
      ? supabase.from('customers').select('id, name, area, total_billed, total_paid, total_returned').eq('tenant_id', tenantId).gt('total_billed', 0)
      : none,
    seeCreditors ? supabase.from('purchases').select('total_amount').eq('tenant_id', tenantId).not('creditor_id', 'is', null) : none,
    seeCreditors ? supabase.from('creditor_payments').select('amount').eq('tenant_id', tenantId) : none,
  ])

  const num = (v) => parseFloat(v) || 0
  const owing = (customers.data || [])
    .map(c => ({ id: c.id, name: c.name, area: c.area, due: num(c.total_billed) - num(c.total_returned) - num(c.total_paid) }))
    .filter(c => c.due >= 1)
    .sort((a, b) => b.due - a.due)
    .slice(0, limit)
  const toPay = purchases.data && payments.data
    ? purchases.data.reduce((s, p) => s + num(p.total_amount), 0) - payments.data.reduce((s, p) => s + num(p.amount), 0)
    : null
  return { owing, toPay }
}

/**
 * Phone Home: the customers with the most recent challans, newest first.
 * `pending` (owes if above 0, paid in advance if below) comes only with the
 * ledger permission.
 */
export async function getRecentCustomers({ limit = 4 } = {}) {
  const tenantId = await getTenantId()
  if (!tenantId) return []
  const [seeCustomers, seeLedger, supabase] = await Promise.all([can('customers.view'), can('customers.ledger'), createClient()])
  if (!seeCustomers) return []
  const { data, error } = await supabase
    .from('challans')
    .select('customer:customers(id, name, phone, area, city, station, total_billed, total_paid, total_returned)')
    .eq('tenant_id', tenantId)
    .not('customer_id', 'is', null)
    .not('is_walkin', 'is', true)
    .order('created_at', { ascending: false })
    .limit(60)
  if (error) {
    console.error('Error fetching recent customers:', error)
    return []
  }
  const seen = new Map()
  for (const { customer } of data || []) {
    if (!customer || seen.has(customer.id)) continue
    const { total_billed, total_paid, total_returned, ...rest } = customer
    const num = (v) => parseFloat(v) || 0
    seen.set(customer.id, seeLedger ? { ...rest, pending: num(total_billed) - num(total_returned) - num(total_paid) } : rest)
    if (seen.size === limit) break
  }
  return [...seen.values()]
}

/** How many challans still wait for their signed copy. */
export async function getUnsignedCount() {
  const tenantId = await getTenantId()
  if (!tenantId || !(await can('challans.view'))) return 0
  const supabase = await createClient()
  const { count } = await supabase
    .from('challans')
    .select('id', { count: 'exact', head: true })
    .eq('tenant_id', tenantId)
    .eq('signed_copy_received', false)
  return count || 0
}

/** Total customers owe, for members with the ledger but not the dashboard (same rule as getDashboardStats). */
export async function getToCollect() {
  const tenantId = await getTenantId()
  if (!tenantId || !(await can('customers.ledger'))) return 0
  const supabase = await createClient()
  const { data } = await supabase
    .from('customers')
    .select('total_billed, total_paid, total_returned')
    .eq('tenant_id', tenantId)
    .gt('total_billed', 0)
  return (data || []).reduce((sum, c) => sum + Math.max(0, (parseFloat(c.total_billed) || 0) - (parseFloat(c.total_returned) || 0) - (parseFloat(c.total_paid) || 0)), 0)
}
