import { requireModule } from '@/app/actions/modules'
import { MODULES } from '@/lib/modules'
import { getPermissions } from '@/lib/permission-guard'
import { getDebitNote } from '@/app/actions/debit-notes'
import { getTenant } from '@/lib/tenant'
import { DEBIT_REASONS } from '@/lib/debit-note'
import { billLabel } from '@/lib/supplier-ledger'
import { formatDate } from '@/lib/utils'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import InvoicePrint from '../../sales/[id]/invoice-print'
import CancelCreditNoteButton from '../../credit-notes/[id]/cancel-credit-note-button'
import SupplierNoteForm from './supplier-note-form'

export default async function DebitNotePage({ params }) {
  await requireModule(MODULES.ACCOUNTING)
  const { id } = await params
  const [note, tenant, perms] = await Promise.all([getDebitNote(id), getTenant(), getPermissions()])
  if (!note) notFound()
  const { bill } = note
  const s = bill.supplier_details || {}
  const cancelled = note.status === 'cancelled'

  return (
    <div>
      <div className="mb-6 print-hidden">
        <Link href="/dashboard/accounting/debit-notes"
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4">
          <ArrowLeft size={20} /> Back to Debit Notes
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">Debit Note {note.note_number}</h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1">
          {bill.supplier_firm_name || bill.supplier_name} · {DEBIT_REASONS[note.reason_code]} on bill{' '}
          <Link href={`/dashboard/accounting/purchase/${bill.id}`} className="font-mono font-medium text-brand hover:underline">{billLabel(bill)}</Link>
        </p>
        {note.returns?.length > 0 && (
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
            For{' '}
            {note.returns.map((r, i) => (
              <span key={r.id}>
                {i > 0 && ', '}
                <Link href={`/dashboard/purchases/${r.purchase_id}`} className="text-brand hover:underline">return {r.return_number}</Link>
              </span>
            ))}
          </p>
        )}

        {cancelled ? (
          <div className="mt-4 p-4 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-xl text-sm text-red-700 dark:text-red-300">
            <p className="font-semibold">Cancelled on {formatDate(note.cancelled_at)}</p>
            {note.cancel_reason && <p className="mt-0.5">{note.cancel_reason}</p>}
          </div>
        ) : (
          <>
            {perms['accounting.credit_notes'] && (
              <SupplierNoteForm id={note.id} number={note.supplier_note_no} date={note.supplier_note_date} min={bill.supplier_invoice_date} />
            )}
            {perms['accounting.credit_notes_cancel'] && (
              <div className="mt-4"><CancelCreditNoteButton debit id={note.id} number={note.note_number} /></div>
            )}
          </>
        )}
      </div>

      <InvoicePrint
        tenant={tenant}
        debitNote={note}
        invoice={{
          status: note.status,
          invoice_number: bill.supplier_invoice_no || bill.entry_number,
          invoice_date: bill.supplier_invoice_date,
          is_igst: bill.is_igst,
          place_of_supply_code: bill.place_of_supply_code,
          buyer_name: bill.supplier_name,
          buyer_firm_name: bill.supplier_firm_name,
          buyer_gstin: bill.supplier_gstin,
          buyer_pan: s.pan,
          buyer_address_line1: s.address_line1,
          buyer_address_line2: s.address_line2,
          buyer_city: s.city,
          buyer_pincode: s.pincode,
          buyer_state: s.state,
          buyer_state_code: s.state_code,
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
