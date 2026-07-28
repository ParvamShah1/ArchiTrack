'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { normalizeRateUnit } from '@/lib/units'

// Normalize a description for matching: trim, lowercase, collapse spaces.
// Keeps hand-typed variations of the same item ("Merino 5401 " vs "merino 5401")
// pointing at the same remembered rate.
function normalize(text) {
  return String(text || '').trim().toLowerCase().replace(/\s+/g, ' ')
}

// Self-recalling rates: mine past challan + quotation items for the last rate
// used per item — per customer and globally — plus a suggestion list of past
// custom item descriptions. No extra tables; it's all derived from history.
//
// Returns:
//   {
//     customer: { 'inv:<id>' | 'desc:<normalized>': { rate, rate_unit, date } },
//     global:   { same shape },
//     suggestions: [{ description, rate, rate_unit, date } ]  // custom items, most recent first
//   }
export async function getRateHistory(customerId = null) {
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { customer: {}, global: {}, suggestions: [] }

  const [challanRes, quotationRes] = await Promise.all([
    supabase
      .from('challan_items')
      .select('description, rate, rate_unit, inventory_id, created_at, challan:challans(customer_id, date)')
      .eq('tenant_id', tenantId)
      .gt('rate', 0)
      .order('created_at', { ascending: false })
      .limit(600),
    supabase
      .from('quotation_items')
      .select('description, rate, rate_unit, inventory_id, created_at, quotation:quotations(customer_id, date)')
      .eq('tenant_id', tenantId)
      .gt('rate', 0)
      .order('created_at', { ascending: false })
      .limit(400),
  ])

  const rows = []
  for (const r of challanRes.data || []) {
    rows.push({ ...r, customer_id: r.challan?.customer_id || null, date: r.challan?.date || r.created_at })
  }
  for (const r of quotationRes.data || []) {
    rows.push({ ...r, customer_id: r.quotation?.customer_id || null, date: r.quotation?.date || r.created_at })
  }
  // Newest first across both sources (created_at is comparable ISO text)
  rows.sort((a, b) => (a.created_at < b.created_at ? 1 : -1))

  const customer = {}
  const global = {}
  const suggestions = []
  const seenSuggestions = new Set()

  for (const row of rows) {
    const entry = { rate: Number(row.rate), rate_unit: normalizeRateUnit(row.rate_unit), date: row.date }
    const keys = []
    if (row.inventory_id) keys.push(`inv:${row.inventory_id}`)
    const desc = normalize(row.description)
    if (desc) keys.push(`desc:${desc}`)

    for (const key of keys) {
      // rows are newest-first, so first write wins (= most recent rate)
      if (!(key in global)) global[key] = entry
      if (customerId && row.customer_id === customerId && !(key in customer)) customer[key] = entry
    }

    // Custom-item suggestion list (most recent distinct descriptions)
    if (!row.inventory_id && desc && !seenSuggestions.has(desc) && suggestions.length < 100) {
      seenSuggestions.add(desc)
      suggestions.push({ description: String(row.description).trim(), rate: entry.rate, rate_unit: entry.rate_unit, date: row.date })
    }
  }

  return { customer, global, suggestions }
}
