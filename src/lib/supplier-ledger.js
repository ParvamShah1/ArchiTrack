import { buildAccountingLedger } from './accounting-ledger'

/** The name of a GST bill in lists: the supplier's number, with ours. */
export const billLabel = (b) => b.supplier_invoice_no ? `${b.supplier_invoice_no} (${b.entry_number})` : b.entry_number

/** A bill settled by debit notes alone is "Debited", not "Credited". */
export const supplierStatus = (row) => (row.status === 'Credited' ? { ...row, status: 'Debited' } : row)

/**
 * A supplier's accounting ledger: opening balance + GST bills −
 * debit notes − payments. Above
 * zero = we owe them. It is the customer ledger with the sides turned round.
 * bills: active purchase_bills; debitNotes: active debit_notes; payments: active supplier_payments with
 * allocations [{ bill_id, amount }]; supplier: a creditors row.
 */
export function buildSupplierLedger({ bills, payments, debitNotes = [], supplier }, filters = {}, today) {
  const ledger = buildAccountingLedger({
    invoices: bills.map(b => ({
      id: b.id, invoice_number: billLabel(b), invoice_date: b.entry_date, total_amount: b.total_amount,
    })),
    receipts: payments.map(p => ({
      ...p,
      receipt_number: p.voucher_number,
      receipt_date: p.payment_date,
      allocations: (p.allocations || []).map(a => ({ invoice_id: a.bill_id, amount: a.amount })),
    })),
    creditNotes: debitNotes.map(n => ({ ...n, invoice_id: n.bill_id })),
    opening: supplier.accounting_ob_type ? {
      balance_type: supplier.accounting_ob_type === 'credit' ? 'debit' : 'credit',
      amount: supplier.accounting_ob_amount,
      as_on_date: supplier.accounting_ob_date,
    } : null,
  }, { ...filters, siteId: null }, today)
  return { ...ledger, invoices: ledger.invoices.map(supplierStatus) }
}
