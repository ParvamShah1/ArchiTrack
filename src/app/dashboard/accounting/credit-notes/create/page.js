import { requireModule } from '@/app/actions/modules'
import { MODULES } from '@/lib/modules'
import { requirePermissionPage } from '@/lib/permission-guard'
import { getCreditNoteForm, getInvoicesToCredit } from '@/app/actions/credit-notes'
import { formatDate } from '@/lib/utils'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import CreditNoteForm from './credit-note-form'
import InvoicePicker from './invoice-picker'

export default async function NewCreditNotePage({ searchParams }) {
  await requireModule(MODULES.ACCOUNTING)
  await requirePermissionPage('accounting.credit_notes')
  const { invoice: invoiceId, return: returnId } = await searchParams
  const [form, invoices] = await Promise.all([
    invoiceId ? getCreditNoteForm(invoiceId) : null,
    invoiceId ? null : getInvoicesToCredit(),
  ])

  return (
    <div className="max-w-3xl">
      <Link href="/dashboard/accounting/credit-notes"
        className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4">
        <ArrowLeft size={20} /> Back to Credit Notes
      </Link>
      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">New Credit Note</h1>
      {!form ? (
        <>
          <p className="text-neutral-600 dark:text-neutral-400 mt-1 mb-6">Which invoice is it for?</p>
          <InvoicePicker invoices={invoices} />
        </>
      ) : form.error ? (
        <p className="mt-6 text-red-600 dark:text-red-400">{form.error}</p>
      ) : (
        <>
          <p className="text-neutral-600 dark:text-neutral-400 mt-1 mb-6">
            {form.invoice.buyer} · Invoice <span className="font-mono">{form.invoice.number}</span> of {formatDate(form.invoice.date)}, ₹{form.invoice.total.toLocaleString('en-IN')}
            {form.leftTotal < form.invoice.total && ` (₹${form.leftTotal.toLocaleString('en-IN')} left to credit)`}
          </p>
          {form.leftTotal > 0
            ? <CreditNoteForm key={form.invoice.id} {...form} startReturn={returnId || null} />
            : <p>This invoice is already credited in full.</p>}
        </>
      )}
    </div>
  )
}
