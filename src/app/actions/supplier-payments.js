'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { revalidatePath } from 'next/cache'
import { permissionError } from '@/lib/permission-guard'
import { hasModule } from './modules'
import { MODULES } from '@/lib/modules'
import { money, paymentStatus } from '@/lib/accounting-ledger'
import { billLabel, buildSupplierLedger, supplierStatus } from '@/lib/supplier-ledger'

// Money paid to suppliers in accounting (database/accounting_supplier_payments.sql).
// A payment is in one ledger only: `creditor_payments` is Creditors,
// `supplier_payments` is accounting. The screens are shared with receipts, so
// what is returned here uses the receipt's field names.

async function guard(permission = 'accounting.ledger') {
  if (!(await hasModule(MODULES.ACCOUNTING))) {
    return { error: 'The accounting module is not enabled for your business' }
  }
  const denied = await permissionError(permission)
  return denied ? { error: denied } : null
}

const PAGE_SIZE = 50
const text = (v, max = 200) => String(v ?? '').trim().slice(0, max) || null
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''))
const bankLabel = (name, number) => `${name} ••${String(number).slice(-4)}`

function refresh() {
  revalidatePath('/dashboard/accounting', 'layout')
  revalidatePath('/dashboard/creditors', 'layout')
}

// Active debit notes of a supplier or of these bills
const debitNotes = (supabase, tenantId, column, ids) => supabase.from('debit_notes')
  .select('id, note_number, note_date, reason_code, total_amount, bill_id')
  .eq('tenant_id', tenantId).eq('status', 'active').in(column, ids).order('note_date')

async function loadBook(supabase, tenantId, creditorId) {
  const [supplier, bills, payments, notes] = await Promise.all([
    supabase.from('creditors')
      .select('id, name, firm_name, gstin, phone, is_accounting, accounting_ob_type, accounting_ob_amount, accounting_ob_date')
      .eq('id', creditorId).eq('tenant_id', tenantId).maybeSingle(),
    supabase.from('purchase_bills')
      .select('id, entry_number, supplier_invoice_no, supplier_invoice_date, entry_date, total_amount')
      .eq('tenant_id', tenantId).eq('creditor_id', creditorId).eq('status', 'active')
      .order('entry_date').order('entry_number'),
    supabase.from('supplier_payments')
      .select('id, voucher_number, payment_date, amount, payment_method, reference_no, notes, allocations:supplier_payment_allocations(bill_id, amount)')
      .eq('tenant_id', tenantId).eq('creditor_id', creditorId).eq('status', 'active')
      .order('payment_date'),
    debitNotes(supabase, tenantId, 'creditor_id', [creditorId]),
  ])
  const error = supplier.error || bills.error || payments.error || notes.error
  if (error) return { error: error.message }
  if (!supplier.data) return { error: 'Supplier not found' }
  return { supplier: supplier.data, bills: bills.data, payments: payments.data, debitNotes: notes.data }
}

/** The accounting ledger of a supplier: { supplier, ledger } or { error }. */
export async function getSupplierLedger(creditorId, filters = {}) {
  const denied = await guard()
  if (denied) return denied
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }
  const book = await loadBook(supabase, tenantId, creditorId)
  if (book.error) return book
  const { id, name, firm_name, gstin, phone, is_accounting } = book.supplier
  return { supplier: { id, name, firm_name, gstin, phone, is_accounting }, ledger: buildSupplierLedger(book, filters) }
}

/** What the payment form needs: { balance, invoices (unpaid bills), banks }. */
export async function getSupplierPaymentOptions(creditorId) {
  const denied = await guard('accounting.receipts')
  if (denied) return denied
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }
  const [book, banks] = await Promise.all([
    loadBook(supabase, tenantId, creditorId),
    supabase.from('tenant_bank_accounts').select('id, bank_name, account_number').eq('tenant_id', tenantId).order('created_at'),
  ])
  if (book.error) return book
  if (banks.error) return { error: banks.error.message }
  const ledger = buildSupplierLedger(book)
  const billDate = new Map(book.bills.map(b => [b.id, b.supplier_invoice_date]))
  return {
    balance: ledger.total_pending,
    invoices: ledger.invoices.filter(i => i.due > 0).reverse()
      .map(i => ({ id: i.id, number: i.challan_number, date: billDate.get(i.id), due: i.due })),
    banks: banks.data.map(b => ({ id: b.id, label: bankLabel(b.bank_name, b.account_number) })),
  }
}

const cleanAllocations = (rows) => (Array.isArray(rows) ? rows : [])
  .map(a => ({ bill_id: a.invoice_id, amount: money(a.amount) }))

/**
 * Record money paid to a supplier: a new payment ({ creditor_id, payment }), or
 * all or part of one moved out of Creditors ({ payment_id, amount }).
 */
export async function saveSupplierPayment({ creditor_id, payment, payment_id, amount, reference_no, instrument_date, bank_account_id, allocations } = {}) {
  const denied = await guard('accounting.receipts')
  if (denied) return denied
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  const paid = money(payment_id ? amount : payment?.amount)
  if (!(paid > 0)) return { error: 'Enter the amount paid' }
  if (instrument_date && !isDate(instrument_date)) return { error: 'Check the cheque date' }

  let row = { amount: paid }
  if (payment_id) {
    // It leaves the Creditors ledger
    const notAllowed = await permissionError('creditors.payments')
    if (notAllowed) return { error: notAllowed }
  } else {
    if (!isDate(payment?.date)) return { error: 'Choose the payment date' }
    if (!text(payment?.method)) return { error: 'Select the payment method' }
    row = { ...row, creditor_id, payment_date: payment.date, payment_method: text(payment.method), notes: text(payment.notes, 1000) }
  }

  if (bank_account_id) {
    const { data, error } = await supabase.from('tenant_bank_accounts')
      .select('id, bank_name, account_number').eq('id', bank_account_id).eq('tenant_id', tenantId).maybeSingle()
    if (error) return { error: error.message }
    if (!data) return { error: 'That bank account is no longer in Settings. Pick another one.' }
    row.bank_account_id = data.id
    row.bank_label = bankLabel(data.bank_name, data.account_number)
  }
  if (row.payment_method === 'Bank Transfer') {
    const { data, error } = await supabase.from('creditors')
      .select('bank_details').eq('id', creditor_id).eq('tenant_id', tenantId).maybeSingle()
    if (error) return { error: error.message }
    const b = data?.bank_details
    if (b?.bank_name && b?.account_number) row.party_bank = bankLabel(b.bank_name, b.account_number)
  }

  const { data, error } = await supabase.rpc('save_supplier_payment', {
    p_tenant_id: tenantId,
    p_payment: { ...row, reference_no: text(reference_no, 60), instrument_date: instrument_date || null },
    p_from: payment_id || null,
    p_allocations: cleanAllocations(allocations),
  })
  if (error) return { error: error.message }
  refresh()
  return { success: true, ...data }
}

/** Match a saved payment to bills, or put it back on account. */
export async function matchSupplierPayment(id, allocations) {
  const denied = await guard('accounting.receipts')
  if (denied) return denied
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }
  const { error } = await supabase.rpc('set_supplier_payment_allocations', {
    p_tenant_id: tenantId, p_payment_id: id, p_allocations: cleanAllocations(allocations),
  })
  if (error) return { error: error.message }
  refresh()
  return { success: true }
}

/** Cancel a payment. toCreditors: the money was paid, so move it to the Creditors ledger. */
export async function cancelSupplierPayment(id, reason, toCreditors = false) {
  const denied = await guard('accounting.receipts_cancel')
  if (denied) return denied
  if (toCreditors) {
    const notAllowed = await permissionError('creditors.payments')
    if (notAllowed) return { error: notAllowed }
  }
  const why = text(reason)
  if (!why) return { error: 'Enter why this payment is cancelled' }
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }
  const { error } = await supabase.rpc('cancel_supplier_payment', {
    p_tenant_id: tenantId, p_id: id, p_reason: why, p_to_creditors: !!toCreditors,
  })
  if (error) return { error: error.message }
  refresh()
  return { success: true }
}

// The date is the one on the supplier's bill, as printed next to its number
const BILL = 'id, entry_number, supplier_invoice_no, supplier_invoice_date, total_amount'
const asInvoice = (b) => b && ({ id: b.id, invoice_number: billLabel(b), invoice_date: b.supplier_invoice_date, total_amount: b.total_amount })
const asReceipt = ({ voucher_number, payment_date, allocations, ...p }) => ({
  ...p,
  receipt_number: voucher_number,
  receipt_date: payment_date,
  allocations: allocations.map(a => ({ invoice_id: a.bill_id, amount: a.amount, invoice: asInvoice(a.bill) })),
})

export async function getSupplierPayments({ page = 1 } = {}) {
  const denied = await guard()
  if (denied) return { data: [], page: 1, hasMore: false, error: denied.error }
  const supabase = await createClient()
  const tenantId = await getTenantId()
  const safePage = Math.max(1, parseInt(page, 10) || 1)
  const from = (safePage - 1) * PAGE_SIZE
  const { data, error } = await supabase.from('supplier_payments')
    .select(`id, voucher_number, payment_date, party_name, party_firm_name, amount, payment_method, status, allocations:supplier_payment_allocations(bill_id, amount, bill:purchase_bills(${BILL}))`)
    .eq('tenant_id', tenantId)
    .order('payment_date', { ascending: false })
    .order('created_at', { ascending: false })
    .range(from, from + PAGE_SIZE)
  if (error) {
    console.error('Error fetching supplier payments:', error)
    return { data: [], page: safePage, hasMore: false, error: 'The payments could not be loaded. Reload the page.' }
  }
  return { data: data.slice(0, PAGE_SIZE).map(asReceipt), page: safePage, hasMore: data.length > PAGE_SIZE }
}

export async function getSupplierPayment(id) {
  if (await guard()) return null
  const supabase = await createClient()
  const tenantId = await getTenantId()
  const { data, error } = await supabase.from('supplier_payments')
    .select(`*, allocations:supplier_payment_allocations(bill_id, amount, bill:purchase_bills(${BILL}))`)
    .eq('id', id).eq('tenant_id', tenantId).maybeSingle()
  if (error) console.error('Error fetching supplier payment:', error)
  return data ? asReceipt(data) : null
}

/** { [bill id]: { status, paid, due, payments } }, or null when this member may not see it. */
export async function getBillPayments(bills) {
  if (!bills.length || (await guard())) return null
  const supabase = await createClient()
  const tenantId = await getTenantId()
  const ids = bills.map(b => b.id)
  const [{ data, error: payError }, notes] = await Promise.all([
    supabase.from('supplier_payment_allocations')
      .select('bill_id, amount, payment:supplier_payments(id, voucher_number, payment_date, payment_method)')
      .eq('tenant_id', tenantId)
      .in('bill_id', ids),
    debitNotes(supabase, tenantId, 'bill_id', ids),
  ])
  const error = payError || notes.error
  if (error) {
    console.error('Error fetching bill payments:', error)
    return null
  }
  return Object.fromEntries(bills.map(b => {
    const rows = data.filter(a => a.bill_id === b.id)
    return [b.id, {
      ...supplierStatus(paymentStatus(
        b.total_amount,
        rows.reduce((s, a) => s + Number(a.amount), 0),
        notes.data.filter(n => n.bill_id === b.id).reduce((s, n) => s + Number(n.total_amount), 0),
      )),
      payments: rows.map(a => ({ ...a.payment, matched: Number(a.amount) })),
    }]
  }))
}

/** How many of a supplier's purchases are on GST bills, so not in Creditors. */
export async function getBilledPurchaseCount(creditorId) {
  if (await guard()) return 0
  const supabase = await createClient()
  const tenantId = await getTenantId()
  const { count, error } = await supabase.from('purchases')
    .select('id', { count: 'exact', head: true })
    .eq('tenant_id', tenantId).eq('creditor_id', creditorId).not('purchase_bill_id', 'is', null)
  if (error) console.error('Error counting billed purchases:', error)
  return count || 0
}

/** Accounting balance of every supplier in the books. */
export async function getSupplierBalances() {
  const denied = await guard()
  if (denied) return { ...denied, data: [] }
  const supabase = await createClient()
  const tenantId = await getTenantId()
  const rows = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .rpc('accounting_supplier_balances', { p_tenant_id: tenantId }).range(from, from + 999)
    if (error) return { error: error.message, data: [] }
    rows.push(...data)
    if (data.length < 1000) break
  }
  return { data: rows }
}
