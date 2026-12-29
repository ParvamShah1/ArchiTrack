import { requireModule } from '@/app/actions/modules'
import { MODULES } from '@/lib/modules'
import { getPermissions } from '@/lib/permission-guard'
import { getSalesInvoice } from '@/app/actions/sales-invoices'
import { getInvoicePayments } from '@/app/actions/receipts'
import { getInvoiceCreditNotes } from '@/app/actions/credit-notes'
import { CREDIT_REASONS } from '@/lib/credit-note'
import PaymentStatus from '../payment-status'
import { getTenant } from '@/lib/tenant'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { formatDate } from '@/lib/utils'
import { ArrowLeft, FileMinus, Pencil } from 'lucide-react'
import InvoicePrint from './invoice-print'
import CancelInvoiceButton from './cancel-invoice-button'

export default async function SalesInvoiceViewPage({ params }) {
  await requireModule(MODULES.ACCOUNTING)

  const { id } = await params
  const [invoice, tenant, perms] = await Promise.all([getSalesInvoice(id), getTenant(), getPermissions()])

  if (!invoice) notFound()
  const cancelled = invoice.status === 'cancelled'
  const [payments, creditNotes] = await Promise.all([cancelled ? null : getInvoicePayments([invoice]), getInvoiceCreditNotes(id)])
  const payment = payments?.[invoice.id]
  // Its credit notes are made from the invoice as it is, so it can't change under them
  const activeNote = creditNotes.find(n => n.status === 'active')

  return (
    <div>
      <div className="mb-6 print-hidden">
        <Link
          href="/dashboard/accounting/sales"
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4"
        >
          <ArrowLeft size={20} />
          Back to Sales
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">
          Invoice {invoice.invoice_number}
        </h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1">
          {invoice.buyer_firm_name || invoice.buyer_name}
          {invoice.is_igst ? ' · IGST' : ' · CGST + SGST'}
        </p>

        {cancelled ? (
          <div className="mt-4 p-4 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-xl text-sm text-red-700 dark:text-red-300">
            <p className="font-semibold">Cancelled on {formatDate(invoice.cancelled_at)}</p>
            {invoice.cancel_reason && <p className="mt-0.5">{invoice.cancel_reason}</p>}
          </div>
        ) : (perms['accounting.edit'] || perms['accounting.cancel'] || perms['accounting.credit_notes']) && (
          <div className="mt-4 flex flex-wrap gap-3">
            {perms['accounting.credit_notes'] && (
              <Link
                href={`/dashboard/accounting/credit-notes/create?invoice=${invoice.id}`}
                className="flex items-center gap-2 px-5 py-2.5 border border-neutral-300 dark:border-neutral-700 rounded-xl font-medium hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors"
              >
                <FileMinus size={18} /> Make credit note
              </Link>
            )}
            {perms['accounting.edit'] && !activeNote && (
              <Link
                href={`/dashboard/accounting/sales/${invoice.id}/edit`}
                className="flex items-center gap-2 px-5 py-2.5 border border-neutral-300 dark:border-neutral-700 rounded-xl font-medium hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors"
              >
                <Pencil size={18} /> Edit
              </Link>
            )}
            {perms['accounting.cancel'] && !activeNote && (
              <CancelInvoiceButton id={invoice.id} invoiceNumber={invoice.invoice_number} />
            )}
          </div>
        )}
      </div>

      {creditNotes.length > 0 && (
        <div className="mb-6 print-hidden border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 max-w-xl">
          <h2 className="font-semibold">Credit notes</h2>
          {creditNotes.map(n => (
            <Link key={n.id} href={`/dashboard/accounting/credit-notes/${n.id}`} className="flex items-center justify-between gap-3 mt-2 py-2 text-sm hover:text-brand">
              <span><span className="font-mono font-medium">{n.note_number}</span> · {formatDate(n.note_date)} · {n.status === 'cancelled' ? 'Cancelled' : CREDIT_REASONS[n.reason_code]}</span>
              <span className={`font-semibold tabular-nums ${n.status === 'cancelled' ? 'line-through text-neutral-400' : ''}`}>₹{Number(n.total_amount).toLocaleString('en-IN')}</span>
            </Link>
          ))}
          {activeNote && !cancelled && (perms['accounting.edit'] || perms['accounting.cancel']) && (
            <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">To edit or cancel this invoice, cancel its credit notes first.</p>
          )}
        </div>
      )}

      {payment && (
        <div className="mb-6 print-hidden border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 max-w-xl">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold">Payment</h2>
            <span className="text-right"><PaymentStatus payment={payment} /></span>
          </div>
          {payment.receipts.map(r => (
            <Link key={r.id} href={`/dashboard/accounting/receipts/${r.id}`} className="flex items-center justify-between gap-3 mt-2 py-2 text-sm hover:text-brand">
              <span><span className="font-mono font-medium">{r.receipt_number}</span> · {formatDate(r.receipt_date)} · {r.payment_method}</span>
              <span className="font-semibold tabular-nums">₹{r.matched.toLocaleString('en-IN')}</span>
            </Link>
          ))}
          {payment.due > 0 && invoice.customer_id && perms['accounting.receipts'] && (
            <Link href={`/dashboard/customers/${invoice.customer_id}/payments?book=accounting&record=1`} className="inline-block mt-2 py-2 text-sm font-medium text-brand hover:underline">
              Record payment
            </Link>
          )}
        </div>
      )}

      <InvoicePrint invoice={invoice} tenant={tenant} />
    </div>
  )
}
