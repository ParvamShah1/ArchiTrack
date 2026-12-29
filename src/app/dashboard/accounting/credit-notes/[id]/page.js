import { requireModule } from '@/app/actions/modules'
import { MODULES } from '@/lib/modules'
import { getPermissions } from '@/lib/permission-guard'
import { getCreditNote } from '@/app/actions/credit-notes'
import { getTenant } from '@/lib/tenant'
import { CREDIT_REASONS } from '@/lib/credit-note'
import { formatDate } from '@/lib/utils'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import InvoicePrint from '../../sales/[id]/invoice-print'
import CancelCreditNoteButton from './cancel-credit-note-button'

export default async function CreditNotePage({ params }) {
  await requireModule(MODULES.ACCOUNTING)
  const { id } = await params
  const [note, tenant, perms] = await Promise.all([getCreditNote(id), getTenant(), getPermissions()])
  if (!note) notFound()
  const { invoice } = note

  return (
    <div>
      <div className="mb-6 print-hidden">
        <Link href="/dashboard/accounting/credit-notes"
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4">
          <ArrowLeft size={20} /> Back to Credit Notes
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">Credit Note {note.note_number}</h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1">
          {invoice.buyer_firm_name || invoice.buyer_name} · {CREDIT_REASONS[note.reason_code]} on invoice{' '}
          <Link href={`/dashboard/accounting/sales/${invoice.id}`} className="font-mono font-medium text-brand hover:underline">{invoice.invoice_number}</Link>
        </p>
        {note.returns?.length > 0 && (
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
            For{' '}
            {note.returns.map((r, i) => (
              <span key={r.id}>
                {i > 0 && ', '}
                <Link href={`/dashboard/challans/${r.challan_id}`} className="text-brand hover:underline">return {r.return_number} on challan #{r.challan?.challan_number}</Link>
              </span>
            ))}
          </p>
        )}

        {note.status === 'cancelled' ? (
          <div className="mt-4 p-4 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-xl text-sm text-red-700 dark:text-red-300">
            <p className="font-semibold">Cancelled on {formatDate(note.cancelled_at)}</p>
            {note.cancel_reason && <p className="mt-0.5">{note.cancel_reason}</p>}
          </div>
        ) : perms['accounting.credit_notes_cancel'] && (
          <div className="mt-4"><CancelCreditNoteButton id={note.id} number={note.note_number} /></div>
        )}
      </div>

      <InvoicePrint
        tenant={tenant}
        creditNote={note}
        invoice={{
          ...invoice,
          status: note.status,
          bank_details: null,
          terms_of_delivery: null,
          sales_invoice_items: note.items,
          taxable_value: note.taxable_value,
          cgst_amount: note.cgst_amount,
          sgst_amount: note.sgst_amount,
          igst_amount: note.igst_amount,
          round_off: note.round_off,
          total_amount: note.total_amount,
        }}
      />
    </div>
  )
}
