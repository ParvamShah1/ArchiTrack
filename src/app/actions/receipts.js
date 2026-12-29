'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { revalidatePath } from 'next/cache'
import { permissionError } from '@/lib/permission-guard'
import { hasModule } from './modules'
import { MODULES } from '@/lib/modules'
import { buildAccountingLedger, paidByInvoice, creditedByInvoice, paymentStatus, money } from '@/lib/accounting-ledger'
import { activeCreditNotes } from '@/lib/return-credit-notes'

// Money received in accounting (database/accounting_separate_ledgers.sql). A
// payment is in one ledger only: `payments` is operations, receipts are accounting.

async function guard(permission = 'accounting.ledger') {
  if (!(await hasModule(MODULES.ACCOUNTING))) {
    return { error: 'The accounting module is not enabled for your business' }
  }
  const denied = await permissionError(permission)
  return denied ? { error: denied } : null
}

const PAGE_SIZE = 50
const text = (v, max = 200) => String(v ?? '').trim().slice(0, max) || null

function refresh(customerId) {
  revalidatePath('/dashboard/accounting', 'layout')
  revalidatePath('/dashboard/customers')
  if (customerId) revalidatePath(`/dashboard/customers/${customerId}/payments`)
}

// Everything in the books for one customer
async function loadBook(supabase, tenantId, customerId) {
  const [invoices, receipts, opening, challans, creditNotes] = await Promise.all([
    supabase.from('sales_invoices')
      .select('id, invoice_number, invoice_date, total_amount, source_challan_ids')
      .eq('tenant_id', tenantId).eq('customer_id', customerId).eq('status', 'active')
      .order('invoice_date').order('invoice_number'),
    supabase.from('accounting_receipts')
      .select('id, receipt_number, receipt_date, amount, payment_method, reference_no, notes, site_id, allocations:accounting_receipt_allocations(invoice_id, amount)')
      .eq('tenant_id', tenantId).eq('customer_id', customerId).eq('status', 'active')
      .order('receipt_date'),
    supabase.from('party_opening_balances')
      .select('balance_type, amount, as_on_date')
      .eq('tenant_id', tenantId).eq('customer_id', customerId).eq('ledger', 'accounting').maybeSingle(),
    supabase.from('challans')
      .select('id, site_id')
      .eq('tenant_id', tenantId).eq('customer_id', customerId).not('site_id', 'is', null),
    activeCreditNotes(supabase, tenantId, { customerId }),
  ])
  const error = invoices.error || receipts.error || opening.error || challans.error || creditNotes.error
  if (error) return { error: error.message }
  return {
    invoices: invoices.data,
    receipts: receipts.data,
    creditNotes: creditNotes.data,
    opening: opening.data,
    siteOfChallan: new Map(challans.data.map(c => [c.id, c.site_id])),
  }
}

/** The accounting ledger of a customer, with the same filters as the operations one. */
export async function getAccountingLedger(customerId, filters = {}) {
  const denied = await guard()
  if (denied) return denied
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }
  const book = await loadBook(supabase, tenantId, customerId)
  return book.error ? book : buildAccountingLedger(book, filters)
}

/** What the accounting payment form needs. */
export async function getReceiptOptions(customerId) {
  const denied = await guard('accounting.receipts')
  if (denied) return denied
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }
  const [book, banks] = await Promise.all([
    loadBook(supabase, tenantId, customerId),
    supabase.from('tenant_bank_accounts').select('id, bank_name, account_number').eq('tenant_id', tenantId).order('created_at'),
  ])
  if (book.error) return book
  if (banks.error) return { error: banks.error.message }
  const ledger = buildAccountingLedger(book)
  return {
    balance: ledger.total_pending,
    invoices: ledger.invoices.filter(i => i.due > 0).reverse()
      .map(i => ({ id: i.id, number: i.challan_number, date: i.date, due: i.due })),
    banks: banks.data.map(b => ({ id: b.id, label: bankLabel(b) })),
  }
}

const bankLabel = (b) => `${b.bank_name} ••${String(b.account_number).slice(-4)}`

const cleanAllocations = (rows) => (Array.isArray(rows) ? rows : [])
  .map(a => ({ invoice_id: a.invoice_id, amount: money(a.amount) }))

/**
 * Record money in accounting: a new payment ({ customer_id, payment }), or one
 * moved out of the operations ledger ({ payment_id }).
 */
export async function saveReceipt({ customer_id, payment, payment_id, reference_no, instrument_date, party_bank, bank_account_id, allocations } = {}) {
  const denied = await guard('accounting.receipts')
  if (denied) return denied

  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }

  let newPayment = null
  if (!payment_id) {
    const amount = money(payment?.amount)
    if (!(amount > 0)) return { error: 'Enter the amount received' }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(payment?.date || ''))) return { error: 'Choose the payment date' }
    if (!text(payment?.method)) return { error: 'Select the payment method' }
    newPayment = {
      customer_id,
      amount,
      payment_date: payment.date,
      payment_method: text(payment.method),
      notes: text(payment.notes, 1000),
      site_id: payment.site_id || null,
    }
  } else {
    // It leaves the operations ledger
    const notAllowed = await permissionError('customers.payments')
    if (notAllowed) return { error: notAllowed }
  }

  if (instrument_date && !/^\d{4}-\d{2}-\d{2}$/.test(String(instrument_date))) return { error: 'Check the cheque date' }

  let bank = null
  if (bank_account_id) {
    const { data, error } = await supabase.from('tenant_bank_accounts')
      .select('id, bank_name, account_number').eq('id', bank_account_id).eq('tenant_id', tenantId).maybeSingle()
    if (error) return { error: error.message }
    if (!data) return { error: 'That bank account is no longer in Settings. Pick another one.' }
    bank = data
  }

  const { data, error } = await supabase.rpc('save_receipt', {
    p_tenant_id: tenantId,
    p_receipt: {
      payment_id: payment_id || null,
      reference_no: text(reference_no, 60),
      instrument_date: instrument_date || null,
      party_bank: text(party_bank, 100),
      bank_account_id: bank?.id || null,
      bank_label: bank ? bankLabel(bank) : null,
    },
    p_payment: newPayment,
    p_allocations: cleanAllocations(allocations),
  })
  if (error) return { error: error.message }

  refresh(customer_id)
  return { success: true, ...data }
}

/** Match a saved receipt to invoices, or put it back on account. */
export async function matchReceipt(id, allocations) {
  const denied = await guard('accounting.receipts')
  if (denied) return denied
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }
  const { error } = await supabase.rpc('set_receipt_allocations', {
    p_tenant_id: tenantId, p_receipt_id: id, p_allocations: cleanAllocations(allocations),
  })
  if (error) return { error: error.message }
  refresh()
  return { success: true }
}

/** Cancel a receipt. toOperations: the money did come, so move it to the operations ledger. */
export async function cancelReceipt(id, reason, toOperations = false) {
  const denied = await guard('accounting.receipts_cancel')
  if (denied) return denied
  if (toOperations) {
    const notAllowed = await permissionError('customers.payments')
    if (notAllowed) return { error: notAllowed }
  }
  const why = text(reason)
  if (!why) return { error: 'Enter why this receipt is cancelled' }
  const supabase = await createClient()
  const tenantId = await getTenantId()
  if (!tenantId) return { error: 'No tenant selected' }
  const { error } = await supabase.rpc('cancel_receipt', {
    p_tenant_id: tenantId, p_id: id, p_reason: why, p_to_operations: !!toOperations,
  })
  if (error) return { error: error.message }
  refresh()
  return { success: true }
}

export async function getReceipts({ page = 1 } = {}) {
  if (await guard()) return { data: [], page: 1, hasMore: false }
  const supabase = await createClient()
  const tenantId = await getTenantId()
  const safePage = Math.max(1, parseInt(page, 10) || 1)
  const from = (safePage - 1) * PAGE_SIZE
  const { data, error } = await supabase.from('accounting_receipts')
    .select('id, receipt_number, receipt_date, party_name, party_firm_name, amount, payment_method, status, allocations:accounting_receipt_allocations(amount, invoice:sales_invoices(invoice_number))')
    .eq('tenant_id', tenantId)
    .order('receipt_date', { ascending: false })
    .order('created_at', { ascending: false })
    .range(from, from + PAGE_SIZE)
  if (error) {
    console.error('Error fetching receipts:', error)
    return { data: [], page: safePage, hasMore: false, error: error.message }
  }
  return { data: data.slice(0, PAGE_SIZE), page: safePage, hasMore: data.length > PAGE_SIZE }
}

export async function getReceipt(id) {
  if (await guard()) return null
  const supabase = await createClient()
  const tenantId = await getTenantId()
  const { data, error } = await supabase.from('accounting_receipts')
    .select('*, allocations:accounting_receipt_allocations(invoice_id, amount, invoice:sales_invoices(invoice_number, invoice_date, total_amount))')
    .eq('id', id).eq('tenant_id', tenantId).maybeSingle()
  if (error) console.error('Error fetching receipt:', error)
  return data || null
}

/**
 * Paid, due and receipts for these invoices: { [invoice id]: { status, paid, credited, due, receipts } }.
 * null when this member may not see it.
 */
export async function getInvoicePayments(invoices) {
  if (!invoices.length || (await guard())) return null
  const supabase = await createClient()
  const tenantId = await getTenantId()
  const invoiceIds = invoices.map(i => i.id)
  const [{ data, error: receiptError }, notes] = await Promise.all([
    supabase.from('accounting_receipt_allocations')
      .select('invoice_id, amount, receipt:accounting_receipts(id, receipt_number, receipt_date, payment_method)')
      .eq('tenant_id', tenantId)
      .in('invoice_id', invoiceIds),
    activeCreditNotes(supabase, tenantId, { invoiceIds }),
  ])
  const error = receiptError || notes.error
  if (error) {
    console.error('Error fetching invoice payments:', error)
    return null
  }
  const paid = paidByInvoice([{ allocations: data }])
  const credited = creditedByInvoice(notes.data)
  return Object.fromEntries(invoices.map(i => [i.id, {
    ...paymentStatus(i.total_amount, paid.get(i.id), credited.get(i.id)),
    receipts: data.filter(a => a.invoice_id === i.id).map(a => ({ ...a.receipt, matched: Number(a.amount) })),
  }]))
}

/** How many of a customer's challans are on tax invoices, so not in operations. */
export async function getInvoicedChallanCount(customerId) {
  if (await guard()) return 0
  const supabase = await createClient()
  const tenantId = await getTenantId()
  const { count, error } = await supabase.from('challans')
    .select('id', { count: 'exact', head: true })
    .eq('tenant_id', tenantId).eq('customer_id', customerId).not('tax_invoice_id', 'is', null)
  if (error) console.error('Error counting invoiced challans:', error)
  return count || 0
}

/** Accounting balance of every customer in the books. */
export async function getAccountingBalances() {
  const denied = await guard()
  if (denied) return { ...denied, data: [] }
  const supabase = await createClient()
  const tenantId = await getTenantId()
  const rows = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .rpc('accounting_customer_balances', { p_tenant_id: tenantId }).range(from, from + 999)
    if (error) return { error: error.message, data: [] }
    rows.push(...data)
    if (data.length < 1000) break
  }
  return { data: rows }
}
