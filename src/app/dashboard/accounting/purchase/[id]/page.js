import { requireModule } from '@/app/actions/modules'
import { MODULES } from '@/lib/modules'
import { getPermissions } from '@/lib/permission-guard'
import { getPurchaseBill } from '@/app/actions/purchase-bills'
import { getBillPayments } from '@/app/actions/supplier-payments'
import { getCreditorBalance } from '@/app/actions/creditor-payments'
import PaymentStatus from '../../sales/payment-status'
import { getTenant } from '@/lib/tenant'
import { stateCodeFromGstin } from '@/lib/gst'
import { formatDate } from '@/lib/utils'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, FileMinus, Pencil } from 'lucide-react'
import InvoicePrint from '../../sales/[id]/invoice-print'
import { getBillDebitNotes } from '@/app/actions/debit-notes'
import { DEBIT_REASONS } from '@/lib/debit-note'
import CancelBillButton from './cancel-bill-button'

export default async function PurchaseBillPage({ params }) {
  await requireModule(MODULES.ACCOUNTING)
  const { id } = await params
  const [bill, tenant, perms] = await Promise.all([getPurchaseBill(id), getTenant(), getPermissions()])
  if (!bill) notFound()
  const cancelled = bill.status === 'cancelled'
  const [payments, debitNotes] = await Promise.all([cancelled ? null : getBillPayments([bill]), getBillDebitNotes(id)])
  const payment = payments?.[bill.id]
  // A debit note is made from the bill as it is, so it can't change under it
  const activeNote = debitNotes.some(n => n.status === 'active')
  const ledger = `/dashboard/creditors/${bill.creditor_id}/payments`
  const canPay = payment?.due > 0 && perms['accounting.receipts']
  // Money already paid in Creditors, more than its purchases there: likely for this bill
  const creditors = canPay && perms['creditors.ledger'] && perms['creditors.payments'] ? await getCreditorBalance(bill.creditor_id) : null
  const paidBefore = creditors?.total_pending < 0 ? -creditors.total_pending : 0
  const hasTax = Number(bill.cgst_amount) + Number(bill.sgst_amount) + Number(bill.igst_amount) > 0
  const s = bill.supplier_details || {}
  const ownState = stateCodeFromGstin(tenant?.gstin)

  // The print layout is the tax invoice's, with the supplier as the seller
  const seller = {
    name: bill.supplier_firm_name || bill.supplier_name,
    address: [s.address_line1, s.address_line2, [s.city, s.pincode].filter(Boolean).join(' - ')].filter(Boolean).join('\n'),
    gstin: bill.supplier_gstin, phone: s.phone, state_code: s.state_code,
  }
  const asInvoice = {
    ...bill,
    sales_invoice_items: bill.purchase_bill_items,
    buyer_name: tenant?.business_name || tenant?.name,
    buyer_address_line1: tenant?.address,
    buyer_gstin: tenant?.gstin,
    buyer_state_code: ownState,
  }

  return (
    <div>
      <div className="mb-6 print-hidden">
        <Link href="/dashboard/accounting/purchase"
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4">
          <ArrowLeft size={20} /> Back to GST bills
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">Bill {bill.entry_number}</h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1">
          {seller.name}{bill.supplier_invoice_no ? ` · their invoice ${bill.supplier_invoice_no}` : ''}
        </p>
        <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
          {[
            bill.due_date && `Due ${formatDate(bill.due_date)}`,
            hasTax && (bill.itc_eligible ? 'ITC eligible' : 'ITC not eligible'),
          ].filter(Boolean).join(' · ')}
        </p>

        {cancelled ? (
          <div className="mt-4 p-4 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-xl text-sm text-red-700 dark:text-red-300">
            <p className="font-semibold">Cancelled on {formatDate(bill.cancelled_at)}</p>
            {bill.cancel_reason && <p className="mt-0.5">{bill.cancel_reason}</p>}
          </div>
        ) : (perms['accounting.edit'] || perms['accounting.cancel'] || perms['accounting.credit_notes']) && (
          <div className="mt-4 flex flex-wrap gap-3">
            {perms['accounting.credit_notes'] && (
              <Link href={`/dashboard/accounting/debit-notes/create?bill=${bill.id}`}
                className="flex items-center gap-2 px-5 py-2.5 border border-neutral-300 dark:border-neutral-700 rounded-xl font-medium hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors">
                <FileMinus size={18} /> Make debit note
              </Link>
            )}
            {!activeNote && perms['accounting.edit'] && (
              <Link href={`/dashboard/accounting/purchase/${bill.id}/edit`}
                className="flex items-center gap-2 px-5 py-2.5 border border-neutral-300 dark:border-neutral-700 rounded-xl font-medium hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors">
                <Pencil size={18} /> Edit
              </Link>
            )}
            {!activeNote && perms['accounting.cancel'] && <CancelBillButton id={bill.id} number={bill.entry_number} hasPurchases={bill.purchases.length > 0} hasPayments={payment?.paid > 0} />}
          </div>
        )}
      </div>

      {bill.purchases.length > 0 && (
        <div className="mb-6 print-hidden border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 max-w-xl">
          <h2 className="font-semibold">Purchases on this bill</h2>
          {bill.purchases.map(p => (
            <Link key={p.id} href={`/dashboard/purchases/${p.id}`} className="flex items-center justify-between gap-3 mt-2 py-2 text-sm hover:text-brand">
              <span>{p.purchase_number ? `#${p.purchase_number}` : 'No number'} · {formatDate(p.date)}</span>
              <span className="tabular-nums">₹{Number(p.total_amount).toLocaleString('en-IN')}</span>
            </Link>
          ))}
        </div>
      )}

      {debitNotes.length > 0 && (
        <div className="mb-6 print-hidden border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 max-w-xl">
          <h2 className="font-semibold">Debit notes</h2>
          {debitNotes.map(n => (
            <Link key={n.id} href={`/dashboard/accounting/debit-notes/${n.id}`} className="flex items-center justify-between gap-3 mt-2 py-2 text-sm hover:text-brand">
              <span><span className="font-mono font-medium">{n.note_number}</span> · {formatDate(n.note_date)} · {n.status === 'cancelled' ? 'Cancelled' : DEBIT_REASONS[n.reason_code]}</span>
              <span className={`font-semibold tabular-nums ${n.status === 'cancelled' ? 'line-through text-neutral-400' : ''}`}>₹{Number(n.total_amount).toLocaleString('en-IN')}</span>
            </Link>
          ))}
          {activeNote && <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">To edit or cancel this bill, cancel its debit notes first.</p>}
        </div>
      )}

      {payment && (
        <div className="mb-6 print-hidden border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 max-w-xl">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold">Payment</h2>
            <span className="text-right"><PaymentStatus payment={payment} /></span>
          </div>
          {payment.payments.map(p => (
            <Link key={p.id} href={`/dashboard/accounting/payments/${p.id}`} className="flex items-center justify-between gap-3 mt-2 py-2 text-sm hover:text-brand">
              <span><span className="font-mono font-medium">{p.voucher_number}</span> · {formatDate(p.payment_date)} · {p.payment_method}</span>
              <span className="font-semibold tabular-nums">₹{p.matched.toLocaleString('en-IN')}</span>
            </Link>
          ))}
          {paidBefore > 0 && (
            <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
              ₹{paidBefore.toLocaleString('en-IN')} already paid to this supplier is still in Creditors. If it was for this bill,{' '}
              <Link href={ledger} className="font-medium text-brand hover:underline">move it to accounting</Link>.
            </p>
          )}
          {canPay && (
            <Link href={`${ledger}?book=accounting&record=1`} className="inline-block mt-2 py-2 text-sm font-medium text-brand hover:underline">
              Record payment
            </Link>
          )}
        </div>
      )}

      <InvoicePrint invoice={asInvoice} tenant={seller} bill={bill} />
    </div>
  )
}
