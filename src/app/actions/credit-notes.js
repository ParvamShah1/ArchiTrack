'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { revalidatePath } from 'next/cache'
import { permissionError } from '@/lib/permission-guard'
import { hasModule } from './modules'
import { MODULES } from '@/lib/modules'
import { creditableLines, buildCreditNote, matchReturn, CREDIT_REASONS } from '@/lib/credit-note'
import { creditNotesOfReturns } from '@/lib/return-credit-notes'
import { money } from '@/lib/accounting-ledger'

// Credit notes against tax invoices (database/accounting_credit_notes.sql).
// They lower the accounting balance only: stock is moved by the goods return.

async function guard(permission = 'accounting.view') {
  if (!(await hasModule(MODULES.ACCOUNTING))) {
    return { error: 'The accounting module is not enabled for your business' }
  }
  const denied = await permissionError(permission)
  return denied ? { error: denied } : null
}

const PAGE_SIZE = 50
const text = (v, max = 500) => String(v ?? '').trim().slice(0, max) || null

function refresh(customerId) {
  revalidatePath('/dashboard/accounting', 'layout')
  revalidatePath('/dashboard/challans', 'layout')
  if (customerId) revalidatePath(`/dashboard/customers/${customerId}/payments`)
}

export async function getCreditNotes({ page = 1 } = {}) {
  if (await guard()) return { data: [], page: 1, hasMore: false }
  const supabase = await createClient()
  const tenantId = await getTenantId()
  const safePage = Math.max(1, parseInt(page, 10) || 1)
  const from = (safePage - 1) * PAGE_SIZE
  const { data, error } = await supabase
    .from('credit_notes')
    .select('id, note_number, note_date, kind, reason_code, total_amount, status, invoice:sales_invoices(invoice_number, buyer_name, buyer_firm_name)')
    .eq('tenant_id', tenantId)
    .order('note_date', { ascending: false })
    .order('created_at', { ascending: false })
    .range(from, from + PAGE_SIZE)
  if (error) {
    console.error('Error fetching credit notes:', error)
    return { data: [], page: safePage, hasMore: false, error: error.message }
  }
  return { data: data.slice(0, PAGE_SIZE), page: safePage, hasMore: data.length > PAGE_SIZE }
}

export async function getCreditNote(id) {
  if (await guard()) return null
  const supabase = await createClient()
  const tenantId = await getTenantId()
  const { data, error } = await supabase
    .from('credit_notes')
    .select('*, items:credit_note_items(*), invoice:sales_invoices(*)')
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .maybeSingle()
  if (error) console.error('Error fetching credit note:', error)
  if (!data) return null
  data.items.sort((a, b) => a.sl_no - b.sl_no)
  if (data.source_return_ids?.length) {
    const { data: returns } = await supabase
      .from('challan_returns')
      .select('id, return_number, challan_id, challan:challans(challan_number)')
      .eq('tenant_id', tenantId)
      .in('id', data.source_return_ids)
    data.returns = returns || []
  }
  return data
}

/** Credit notes of one invoice, oldest first. */
export async function getInvoiceCreditNotes(invoiceId) {
  if (await guard()) return []
  const supabase = await createClient()
  const tenantId = await getTenantId()
  const { data, error } = await supabase
    .from('credit_notes')
    .select('id, note_number, note_date, kind, reason_code, total_amount, status')
    .eq('tenant_id', tenantId)
    .eq('invoice_id', invoiceId)
    .order('note_date')
    .order('created_at')
  if (error) console.error('Error fetching credit notes of the invoice:', error)
  return data || []
}

// Goods returned after their challan was invoiced and not on a credit note yet.
// Returns made before the invoice are already left out of it.
async function waitingReturns(supabase, tenantId, invoiceId = null) {
  let query = supabase
    .from('challan_returns')
    .select(`
      id, return_number, return_date, reason, created_at,
      challan_return_items(inventory_id, description, quantity),
      challan:challans!inner(id, challan_number, customer_name, tax_invoice_id,
        challan_items(inventory_id, description, quantity, amount, rate, rate_unit, discount_type, discount_value),
        invoice:sales_invoices(id, invoice_number, created_at))
    `)
    .eq('tenant_id', tenantId)
    .not('challan.tax_invoice_id', 'is', null)
    .order('created_at')
    .limit(500)
  if (invoiceId) query = query.eq('challan.tax_invoice_id', invoiceId)
  const { data, error } = await query
  if (error) return { error: error.message }
  const later = data.filter(r => r.challan?.invoice && new Date(r.created_at) > new Date(r.challan.invoice.created_at))
  const credited = await creditNotesOfReturns(supabase, tenantId, later.map(r => r.id))
  return { data: later.filter(r => !credited[r.id]) }
}

/** The "Returns waiting for a credit note" list. */
export async function getWaitingReturns() {
  if (await guard('accounting.credit_notes')) return { data: [] }
  const supabase = await createClient()
  const tenantId = await getTenantId()
  const { data, error } = await waitingReturns(supabase, tenantId)
  if (error) return { data: [], error }
  return {
    data: data.map(r => ({
      id: r.id,
      number: r.return_number,
      date: r.return_date,
      customer: r.challan.customer_name,
      challan_number: r.challan.challan_number,
      invoice_id: r.challan.invoice.id,
      invoice_number: r.challan.invoice.invoice_number,
      goods: r.challan_return_items.map(i => `${Number(i.quantity)} × ${i.description}`),
    })),
  }
}

// An invoice, its lines with what is left to credit, and its waiting returns
async function loadInvoice(supabase, tenantId, invoiceId) {
  const [invoice, earlier, returns] = await Promise.all([
    supabase.from('sales_invoices').select('*, sales_invoice_items(*)').eq('id', invoiceId).eq('tenant_id', tenantId).maybeSingle(),
    supabase.from('credit_notes').select('total_amount, items:credit_note_items(invoice_item_id, quantity, taxable_value)')
      .eq('tenant_id', tenantId).eq('invoice_id', invoiceId).eq('status', 'active'),
    waitingReturns(supabase, tenantId, invoiceId),
  ])
  const error = invoice.error?.message || earlier.error?.message || returns.error
  if (error) return { error }
  if (!invoice.data) return { error: 'Invoice not found' }
  if (invoice.data.status === 'cancelled') return { error: 'This invoice is cancelled' }
  const items = invoice.data.sales_invoice_items.sort((a, b) => a.sl_no - b.sl_no)
  return {
    invoice: invoice.data,
    lines: creditableLines(items, earlier.data.flatMap(n => n.items)),
    leftTotal: money(Number(invoice.data.total_amount) - earlier.data.reduce((s, n) => s + Number(n.total_amount), 0)),
    returns: returns.data,
  }
}

/** Everything the credit note form needs for one invoice. */
export async function getCreditNoteForm(invoiceId) {
  const denied = await guard('accounting.credit_notes')
  if (denied) return denied
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }
  const loaded = await loadInvoice(supabase, tenantId, invoiceId)
  if (loaded.error) return loaded
  const { invoice, lines, leftTotal, returns } = loaded
  return {
    invoice: {
      id: invoice.id,
      number: invoice.invoice_number,
      date: invoice.invoice_date,
      buyer: invoice.buyer_firm_name || invoice.buyer_name,
      igst: invoice.is_igst,
      registered: !!invoice.buyer_gstin,
      total: Number(invoice.total_amount),
    },
    lines,
    leftTotal,
    returns: returns.map(r => ({
      id: r.id,
      number: r.return_number,
      date: r.return_date,
      reason: r.reason,
      challan_number: r.challan.challan_number,
      goods: r.challan_return_items.map(i => `${Number(i.quantity)} × ${i.description}`),
      ...matchReturn(lines, r.challan, r.challan_return_items),
    })),
  }
}

/** Active invoices to pick from, newest first. */
export async function getInvoicesToCredit() {
  if (await guard('accounting.credit_notes')) return []
  const supabase = await createClient()
  const tenantId = await getTenantId()
  const { data, error } = await supabase
    .from('sales_invoices')
    .select('id, invoice_number, invoice_date, buyer_name, buyer_firm_name, total_amount')
    .eq('tenant_id', tenantId)
    .eq('status', 'active')
    .order('invoice_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(500)
  if (error) console.error('Error fetching invoices to credit:', error)
  return data || []
}

/** Save a credit note. Amounts are worked out here again, never taken from the browser. */
export async function createCreditNote({ invoice_id, kind, reason_code, note_date, values, return_ids, buyer_debit_note_no, notes } = {}) {
  const denied = await guard('accounting.credit_notes')
  if (denied) return denied
  if (!['return', 'rate'].includes(kind)) return { error: 'Choose why the invoice goes down' }
  const reason = kind === 'return' ? '01' : reason_code
  if (!Object.hasOwn(CREDIT_REASONS, reason) || (kind === 'rate' && reason === '01')) return { error: 'Choose the reason' }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(note_date || ''))) return { error: 'Choose the credit note date' }

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }
  const loaded = await loadInvoice(supabase, tenantId, invoice_id)
  if (loaded.error) return { error: loaded.error }
  const { invoice, lines, leftTotal } = loaded

  const built = buildCreditNote({ lines, kind, values, igst: invoice.is_igst, leftTotal })
  if (built.error) return { error: built.error }
  if (!built.items.length || built.totals.total_amount <= 0) {
    return { error: kind === 'return' ? 'Enter the quantity returned on at least one item' : 'Enter the amount to reduce on at least one item' }
  }
  const returnIds = kind === 'return' && Array.isArray(return_ids) ? [...new Set(return_ids)] : []

  const { data, error } = await supabase.rpc('save_credit_note', {
    p_tenant_id: tenantId,
    p_header: {
      invoice_id, kind, reason_code: reason, note_date, notes: text(notes), ...built.totals,
      buyer_debit_note_no: text(buyer_debit_note_no, 40),
      source_return_ids: returnIds.length ? returnIds : null,
    },
    p_items: built.items,
  })
  if (error) return { error: error.message }
  refresh(invoice.customer_id)
  return { success: true, ...data }
}

/** Cancel a credit note. It keeps its number, and the invoice is due again. */
export async function cancelCreditNote(id, reason) {
  const denied = await guard('accounting.credit_notes_cancel')
  if (denied) return denied
  const why = text(reason, 200)
  if (!why) return { error: 'Enter why this credit note is cancelled' }
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }
  const now = new Date().toISOString()
  const { data, error } = await supabase
    .from('credit_notes')
    .update({ status: 'cancelled', cancelled_at: now, cancel_reason: why, updated_at: now })
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .eq('status', 'active')
    .select('customer_id')
  if (error) return { error: error.message }
  if (!data?.length) return { error: 'This credit note is already cancelled' }
  refresh(data[0].customer_id)
  return { success: true }
}

/** For a challan page: the credit note of each of its returns. */
export async function getReturnCreditNotes(returnIds) {
  if (!returnIds.length || (await guard())) return {}
  const supabase = await createClient()
  return creditNotesOfReturns(supabase, await getTenantId(), returnIds)
}
