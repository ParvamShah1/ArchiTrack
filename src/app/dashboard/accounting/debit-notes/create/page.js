import { requireModule } from '@/app/actions/modules'
import { MODULES } from '@/lib/modules'
import { requirePermissionPage } from '@/lib/permission-guard'
import { getDebitNoteForm, getBillsToDebit } from '@/app/actions/debit-notes'
import { formatDate } from '@/lib/utils'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import CreditNoteForm from '../../credit-notes/create/credit-note-form'
import InvoicePicker from '../../credit-notes/create/invoice-picker'

export default async function NewDebitNotePage({ searchParams }) {
  await requireModule(MODULES.ACCOUNTING)
  await requirePermissionPage('accounting.credit_notes')
  const { bill: billId, return: returnId } = await searchParams
  const [form, bills] = await Promise.all([
    billId ? getDebitNoteForm(billId) : null,
    billId ? null : getBillsToDebit(),
  ])

  return (
    <div className="max-w-3xl">
      <Link href="/dashboard/accounting/debit-notes"
        className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4">
        <ArrowLeft size={20} /> Back to Debit Notes
      </Link>
      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">New Debit Note</h1>
      {!form ? (
        <>
          <p className="text-neutral-600 dark:text-neutral-400 mt-1 mb-6">Which bill is it for?</p>
          <InvoicePicker invoices={bills} supplier />
        </>
      ) : form.error ? (
        <p className="mt-6 text-red-600 dark:text-red-400">{form.error}</p>
      ) : (
        <>
          <p className="text-neutral-600 dark:text-neutral-400 mt-1 mb-6">
            {form.invoice.buyer} · Bill <span className="font-mono">{form.invoice.number}</span> of {formatDate(form.invoice.date)}, ₹{form.invoice.total.toLocaleString('en-IN')}
            {form.leftTotal < form.invoice.total && ` (₹${form.leftTotal.toLocaleString('en-IN')} left)`}
          </p>
          {form.leftTotal > 0
            ? <CreditNoteForm supplier key={form.invoice.id} {...form} startReturn={returnId || null} />
            : <p>Debit notes already cover this whole bill.</p>}
        </>
      )}
    </div>
  )
}
