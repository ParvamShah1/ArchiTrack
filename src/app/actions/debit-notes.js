'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { revalidatePath } from 'next/cache'
import { permissionError } from '@/lib/permission-guard'
import { hasModule } from './modules'
import { MODULES } from '@/lib/modules'
import { DEBIT_REASONS, debitableLines, buildDebitNote, matchPurchaseReturn, leftOutOfBill } from '@/lib/debit-note'
import { debitNotesOfReturns } from '@/lib/purchase-returns'
import { billLabel } from '@/lib/supplier-ledger'
import { money } from '@/lib/accounting-ledger'

// Debit notes against GST purchase bills (database/accounting_debit_notes.sql).
// They lower the accounting balance only: stock is moved by the return itself.

async function guard(permission = 'accounting.view') {
  if (!(await hasModule(MODULES.ACCOUNTING))) {
    return { error: 'The accounting module is not enabled for your business' }
  }
  const denied = await permissionError(permission)
  return denied ? { error: denied } : null
}

const PAGE_SIZE = 50
const text = (v, max = 500) => String(v ?? '').trim().slice(0, max) || null
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''))
const BILL = 'id, entry_number, supplier_invoice_no, supplier_invoice_date, supplier_name, supplier_firm_name'

function refresh() {
  revalidatePath('/dashboard/accounting', 'layout')
  revalidatePath('/dashboard/purchases', 'layout')
  revalidatePath('/dashboard/creditors', 'layout')
}

// The supplier's own credit note: both parts or neither
function supplierNote(no, date) {
  const number = text(no, 40)
  if (!number && !date) return { supplier_note_no: null, supplier_note_date: null }
  if (!number) return { error: "Enter the number of the supplier's credit note" }
  if (!isDate(date)) return { error: "Enter the date on the supplier's credit note" }
  return { supplier_note_no: number, supplier_note_date: date }
}

export async function getDebitNotes({ page = 1 } = {}) {
  const denied = await guard()
  if (denied) return { data: [], page: 1, hasMore: false, error: denied.error }
  const supabase = await createClient()
  const tenantId = await getTenantId()
  const safePage = Math.max(1, parseInt(page, 10) || 1)
  const from = (safePage - 1) * PAGE_SIZE
  const { data, error } = await supabase
    .from('debit_notes')
    .select(`id, note_number, note_date, reason_code, supplier_note_no, total_amount, status, bill:purchase_bills(${BILL})`)
    .eq('tenant_id', tenantId)
    .order('note_date', { ascending: false })
    .order('created_at', { ascending: false })
    .range(from, from + PAGE_SIZE)
  if (error) {
    console.error('Error fetching debit notes:', error)
    return { data: [], page: safePage, hasMore: false, error: 'The debit notes could not be loaded. Reload the page.' }
  }
  return { data: data.slice(0, PAGE_SIZE), page: safePage, hasMore: data.length > PAGE_SIZE }
}

export async function getDebitNote(id) {
  if (await guard()) return null
  const supabase = await createClient()
  const tenantId = await getTenantId()
  const { data, error } = await supabase
    .from('debit_notes')
    .select('*, items:debit_note_items(*), bill:purchase_bills(*)')
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .maybeSingle()
  if (error) console.error('Error fetching debit note:', error)
  if (!data) return null
  data.items.sort((a, b) => a.sl_no - b.sl_no)
  if (data.source_return_ids?.length) {
    const { data: returns } = await supabase
      .from('purchase_returns')
      .select('id, return_number, purchase_id')
      .eq('tenant_id', tenantId)
      .in('id', data.source_return_ids)
    data.returns = returns || []
  }
  return data
}

/** Debit notes of one bill, oldest first. */
export async function getBillDebitNotes(billId) {
  if (await guard()) return []
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('debit_notes')
    .select('id, note_number, note_date, reason_code, total_amount, status')
    .eq('tenant_id', await getTenantId())
    .eq('bill_id', billId)
    .order('note_date')
    .order('created_at')
  if (error) console.error('Error fetching debit notes of the bill:', error)
  return data || []
}

// Goods sent back from billed purchases that are not on a debit note yet
async function waitingReturns(supabase, tenantId, billId = null) {
  let query = supabase
    .from('purchase_returns')
    .select(`id, return_number, return_date, reason, created_at, items:purchase_return_items(description, quantity, rate),
      purchase:purchases!inner(id, purchase_number, purchase_bill_id)`)
    .eq('tenant_id', tenantId)
    .not('purchase.purchase_bill_id', 'is', null)
    .order('created_at')
    .limit(500)
  if (billId) query = query.eq('purchase.purchase_bill_id', billId)
  const { data, error } = await query
  if (error) return { error: error.message }
  if (!data.length) return { data: [] }

  const billIds = [...new Set(data.map(r => r.purchase.purchase_bill_id))]
  const [noted, bills] = await Promise.all([
    debitNotesOfReturns(supabase, tenantId, data.map(r => r.id)),
    supabase.from('purchase_bills')
      .select(`${BILL}, created_at, items:purchase_bill_items(description, quantity), purchases(purchase_items(description, quantity))`)
      .eq('tenant_id', tenantId).in('id', billIds),
  ])
  if (bills.error) return { error: bills.error.message }
  const billById = new Map(bills.data.map(b => [b.id, b]))
  const early = (r) => new Date(r.created_at) <= new Date(billById.get(r.purchase.purchase_bill_id).created_at)
  return {
    data: data
      .map(r => ({ ...r, bill: billById.get(r.purchase.purchase_bill_id) }))
      .filter(r => !noted[r.id] && !(early(r) && leftOutOfBill(r, {
        billItems: r.bill.items,
        purchaseItems: r.bill.purchases.flatMap(p => p.purchase_items),
        earlyReturns: data.filter(o => o.purchase.purchase_bill_id === r.bill.id && early(o)),
      }))),
  }
}

const goodsOf = (r) => r.items.map(i => `${Number(i.quantity)} × ${i.description}`)

/** The "Returns waiting for a debit note" list. */
export async function getWaitingPurchaseReturns() {
  if (await guard('accounting.credit_notes')) return { data: [] }
  const supabase = await createClient()
  const { data, error } = await waitingReturns(supabase, await getTenantId())
  if (error) return { data: [], error }
  return {
    data: data.map(r => ({
      id: r.id, number: r.return_number, date: r.return_date, goods: goodsOf(r),
      supplier: r.bill.supplier_firm_name || r.bill.supplier_name,
      bill_id: r.bill.id, bill: billLabel(r.bill),
    })),
  }
}

// A bill, its lines with what is left to take off, and its waiting returns
async function loadBill(supabase, tenantId, billId) {
  const [bill, earlier, returns] = await Promise.all([
    supabase.from('purchase_bills').select('*, purchase_bill_items(*)').eq('id', billId).eq('tenant_id', tenantId).maybeSingle(),
    supabase.from('debit_notes').select('total_amount, items:debit_note_items(bill_item_id, quantity, taxable_value)')
      .eq('tenant_id', tenantId).eq('bill_id', billId).eq('status', 'active'),
    waitingReturns(supabase, tenantId, billId),
  ])
  const error = bill.error?.message || earlier.error?.message || returns.error
  if (error) return { error }
  if (!bill.data) return { error: 'Bill not found' }
  if (bill.data.status === 'cancelled') return { error: 'This bill is cancelled' }
  const items = bill.data.purchase_bill_items.sort((a, b) => a.sl_no - b.sl_no)
  return {
    bill: bill.data,
    lines: debitableLines(items, earlier.data.flatMap(n => n.items)),
    leftTotal: money(Number(bill.data.total_amount) - earlier.data.reduce((s, n) => s + Number(n.total_amount), 0)),
    returns: returns.data,
  }
}

/** Everything the form needs for one bill, in the credit note form's field names. */
export async function getDebitNoteForm(billId) {
  const denied = await guard('accounting.credit_notes')
  if (denied) return denied
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }
  const loaded = await loadBill(supabase, tenantId, billId)
  if (loaded.error) return loaded
  const { bill, lines, leftTotal, returns } = loaded
  return {
    invoice: {
      id: bill.id,
      number: billLabel(bill),
      date: bill.supplier_invoice_date,
      buyer: bill.supplier_firm_name || bill.supplier_name,
      igst: bill.is_igst,
      registered: !!bill.supplier_gstin,
      claimed: bill.itc_eligible && Number(bill.cgst_amount) + Number(bill.sgst_amount) + Number(bill.igst_amount) > 0,
      total: Number(bill.total_amount),
    },
    lines,
    leftTotal,
    returns: returns.map(r => ({
      id: r.id, number: r.return_number, date: r.return_date, reason: r.reason, goods: goodsOf(r),
      ...matchPurchaseReturn(lines, r.items),
    })),
  }
}

/** Active bills to pick from, newest first, in the invoice picker's field names. */
export async function getBillsToDebit() {
  if (await guard('accounting.credit_notes')) return []
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('purchase_bills')
    .select(`${BILL}, total_amount`)
    .eq('tenant_id', await getTenantId())
    .eq('status', 'active')
    .order('entry_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(500)
  if (error) console.error('Error fetching bills to debit:', error)
  return (data || []).map(b => ({
    id: b.id, invoice_number: billLabel(b), invoice_date: b.supplier_invoice_date,
    buyer_name: b.supplier_name, buyer_firm_name: b.supplier_firm_name, total_amount: b.total_amount,
  }))
}

/** Save a debit note. Amounts are worked out here again, never taken from the browser. */
export async function createDebitNote({ invoice_id, kind, reason_code, note_date, values, return_ids, supplier_note_no, supplier_note_date, notes } = {}) {
  const denied = await guard('accounting.credit_notes')
  if (denied) return denied
  if (!['return', 'rate'].includes(kind)) return { error: 'Choose why the bill goes down' }
  const reason = kind === 'return' ? '01' : reason_code
  if (!Object.hasOwn(DEBIT_REASONS, reason) || (kind === 'rate' && reason === '01')) return { error: 'Choose the reason' }
  if (!isDate(note_date)) return { error: 'Choose the debit note date' }
  const theirs = supplierNote(supplier_note_no, supplier_note_date)
  if (theirs.error) return theirs

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }
  const loaded = await loadBill(supabase, tenantId, invoice_id)
  if (loaded.error) return { error: loaded.error }
  const { bill, lines, leftTotal } = loaded

  const built = buildDebitNote({ lines, kind, values, igst: bill.is_igst, leftTotal })
  if (built.error) return { error: built.error }
  if (!built.items.length || built.totals.total_amount <= 0) {
    return { error: kind === 'return' ? 'Enter the quantity returned on at least one item' : 'Enter the amount to reduce on at least one item' }
  }
  const returnIds = kind === 'return' && Array.isArray(return_ids) ? [...new Set(return_ids)] : []

  const { data, error } = await supabase.rpc('save_debit_note', {
    p_tenant_id: tenantId,
    p_header: {
      bill_id: bill.id, kind, reason_code: reason, note_date, notes: text(notes), ...built.totals, ...theirs,
      source_return_ids: returnIds.length ? returnIds : null,
    },
    p_items: built.items,
  })
  if (error) return { error: error.message }
  refresh()
  return { success: true, ...data }
}

async function updateActive(id, change) {
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }
  const { data, error } = await supabase
    .from('debit_notes')
    .update({ ...change, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .eq('status', 'active')
    .select('id')
  if (error) return { error: error.message }
  if (!data?.length) return { error: 'This debit note is already cancelled' }
  refresh()
  return { success: true }
}

/** Add or correct the supplier's credit note number, which often comes later. */
export async function setSupplierNote(id, number, date) {
  const denied = await guard('accounting.credit_notes')
  if (denied) return denied
  const theirs = supplierNote(number, date)
  return theirs.error ? theirs : updateActive(id, theirs)
}

/** Cancel a debit note. It keeps its number, and the bill is due again. */
export async function cancelDebitNote(id, reason) {
  const denied = await guard('accounting.credit_notes_cancel')
  if (denied) return denied
  const why = text(reason, 200)
  if (!why) return { error: 'Enter why this debit note is cancelled' }
  return updateActive(id, { status: 'cancelled', cancelled_at: new Date().toISOString(), cancel_reason: why })
}

/** For a purchase page: the debit note of each of its returns. */
export async function getReturnDebitNotes(returnIds) {
  if (!returnIds.length || (await guard())) return {}
  return debitNotesOfReturns(await createClient(), await getTenantId(), returnIds)
}
