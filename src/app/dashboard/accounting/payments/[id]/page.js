import { requireModule } from '@/app/actions/modules'
import { MODULES } from '@/lib/modules'
import { getPermissions, requirePermissionPage } from '@/lib/permission-guard'
import { getSupplierPayment, getSupplierPaymentOptions } from '@/app/actions/supplier-payments'
import { getTenant } from '@/lib/tenant'
import { formatDate } from '@/lib/utils'
import { money } from '@/lib/accounting-ledger'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import ReceiptPdfButtons from '../../receipts/[id]/receipt-pdf-buttons'
import MatchButton from '../../receipts/[id]/match-button'
import CancelReceiptButton from '../../receipts/[id]/cancel-receipt-button'

const rupees = (n) => `₹${Number(n).toLocaleString('en-IN')}`

export default async function SupplierPaymentPage({ params }) {
  await requireModule(MODULES.ACCOUNTING)
  await requirePermissionPage('accounting.ledger')
  const { id } = await params
  const [receipt, tenant, perms] = await Promise.all([getSupplierPayment(id), getTenant(), getPermissions()])
  if (!receipt) notFound()

  const cancelled = receipt.status === 'cancelled'
  const matched = money(receipt.allocations.reduce((s, a) => s + Number(a.amount), 0))
  const onAccount = money(Number(receipt.amount) - matched)
  const options = !cancelled && perms['accounting.receipts'] ? await getSupplierPaymentOptions(receipt.creditor_id) : null

  const rows = [
    ['Date', formatDate(receipt.receipt_date)],
    ['Method', receipt.payment_method],
    receipt.reference_no && [receipt.payment_method === 'Cheque' ? 'Cheque number' : 'Reference', receipt.reference_no],
    receipt.instrument_date && ['Cheque date', formatDate(receipt.instrument_date)],
    receipt.party_bank && ['Paid to', receipt.party_bank],
    receipt.bank_label && ['Paid from', receipt.bank_label],
    receipt.party_gstin && ['GSTIN', receipt.party_gstin],
    receipt.notes && ['Notes', receipt.notes],
  ].filter(Boolean)

  return (
    <div className="max-w-2xl">
      <Link href="/dashboard/accounting/payments"
        className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4">
        <ArrowLeft size={20} /> Back to Payments
      </Link>
      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">Payment {receipt.receipt_number}</h1>
      <p className="text-neutral-600 dark:text-neutral-400 mt-1">{receipt.party_firm_name || receipt.party_name}</p>

      {cancelled && (
        <div className="mt-4 p-4 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-xl text-sm text-red-700 dark:text-red-300">
          <p className="font-semibold">Cancelled on {formatDate(receipt.cancelled_at)}</p>
          {receipt.cancel_reason && <p className="mt-0.5">{receipt.cancel_reason}</p>}
        </div>
      )}

      <div className="flex flex-wrap gap-3 my-6">
        <ReceiptPdfButtons supplier receipt={receipt} tenant={tenant} />
        {!cancelled && perms['accounting.receipts_cancel'] && (
          <CancelReceiptButton supplier id={receipt.id} number={receipt.receipt_number}
            canMove={!!perms['creditors.payments']} />
        )}
      </div>

      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4 sm:p-6">
        <p className="text-sm text-neutral-600 dark:text-neutral-400">Amount paid</p>
        <p className={`text-3xl font-bold tabular-nums ${cancelled ? 'line-through text-neutral-400' : ''}`}>{rupees(receipt.amount)}</p>
        <dl className="mt-4 divide-y divide-neutral-200 dark:divide-neutral-800">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 py-2.5">
              <dt className="text-neutral-600 dark:text-neutral-400">{label}</dt>
              <dd className="text-right font-medium break-words min-w-0">{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      {!cancelled && (
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4 sm:p-6 mt-6">
          <div className="flex items-center justify-between gap-3 mb-2">
            <h2 className="text-lg font-semibold">Used for</h2>
            {options && !options.error && <MatchButton supplier receipt={receipt} openInvoices={options.invoices} />}
          </div>
          <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {receipt.allocations.map(a => (
              <li key={a.invoice_id}>
                <Link href={`/dashboard/accounting/purchase/${a.invoice_id}`} className="flex justify-between gap-3 py-3 hover:text-brand">
                  <span>Bill <span className="font-mono font-medium">{a.invoice?.invoice_number}</span></span>
                  <span className="font-semibold tabular-nums">{rupees(a.amount)}</span>
                </Link>
              </li>
            ))}
            {onAccount > 0 && (
              <li className="flex justify-between gap-3 py-3"><span>On account</span><span className="font-semibold tabular-nums">{rupees(onAccount)}</span></li>
            )}
          </ul>
        </div>
      )}
    </div>
  )
}
