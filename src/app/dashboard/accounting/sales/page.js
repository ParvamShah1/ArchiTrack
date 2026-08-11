import { requireModule } from '@/app/actions/modules'
import { MODULES } from '@/lib/modules'
import { getSalesInvoices } from '@/app/actions/sales-invoices'
import { formatDate } from '@/lib/utils'
import Link from 'next/link'
import { ArrowLeft, Plus, FileText } from 'lucide-react'

export default async function SalesInvoicesPage({ searchParams }) {
  await requireModule(MODULES.ACCOUNTING)

  const params = await searchParams
  const { data: invoices } = await getSalesInvoices({ page: params?.page })

  return (
    <div>
      <div className="mb-8">
        <Link
          href="/dashboard/accounting"
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4"
        >
          <ArrowLeft size={20} />
          Back to Accounting
        </Link>

        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">Sales</h1>
            <p className="text-neutral-600 dark:text-neutral-400 mt-1">GST tax invoices</p>
          </div>
          <Link
            href="/dashboard/accounting/sales/create"
            className="flex items-center justify-center gap-2 w-full sm:w-auto px-5 py-2.5 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium transition-colors"
          >
            <Plus size={20} />
            New Invoice
          </Link>
        </div>
      </div>

      {invoices.length === 0 ? (
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-12 text-center">
          <FileText size={48} className="mx-auto text-neutral-400 dark:text-neutral-500 mb-4" />
          <p className="text-neutral-600 dark:text-neutral-400 text-lg mb-4">No tax invoices yet</p>
          <Link
            href="/dashboard/accounting/sales/create"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium transition-colors"
          >
            <Plus size={20} />
            Create First Invoice
          </Link>
        </div>
      ) : (
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-hidden">
          {/* Mobile: cards */}
          <div className="md:hidden divide-y divide-neutral-200 dark:divide-neutral-800">
            {invoices.map(inv => (
              <Link key={inv.id} href={`/dashboard/accounting/sales/${inv.id}`} className="block p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-mono font-semibold">{inv.invoice_number}</p>
                    <p className="text-neutral-900 dark:text-neutral-100 truncate">
                      {inv.buyer_firm_name || inv.buyer_name}
                    </p>
                    <p className="text-sm text-neutral-600 dark:text-neutral-400">
                      {formatDate(inv.invoice_date)}
                      {inv.is_igst && <span className="ml-2 text-xs">IGST</span>}
                    </p>
                  </div>
                  <p className="flex-shrink-0 font-semibold tabular-nums">
                    ₹{Number(inv.total_amount).toLocaleString('en-IN')}
                  </p>
                </div>
              </Link>
            ))}
          </div>

          {/* Desktop: table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full">
              <thead className="bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800">
                <tr>
                  <th className="text-left px-6 py-4 text-sm font-semibold whitespace-nowrap">Invoice No.</th>
                  <th className="text-left px-6 py-4 text-sm font-semibold whitespace-nowrap">Date</th>
                  <th className="text-left px-6 py-4 text-sm font-semibold">Buyer</th>
                  <th className="text-left px-6 py-4 text-sm font-semibold whitespace-nowrap">GSTIN</th>
                  <th className="text-right px-6 py-4 text-sm font-semibold whitespace-nowrap">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {invoices.map(inv => (
                  <tr key={inv.id} className="hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors">
                    <td className="px-6 py-4 font-mono font-semibold whitespace-nowrap">
                      <Link href={`/dashboard/accounting/sales/${inv.id}`} className="hover:text-brand">
                        {inv.invoice_number}
                      </Link>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">{formatDate(inv.invoice_date)}</td>
                    <td className="px-6 py-4">{inv.buyer_firm_name || inv.buyer_name}</td>
                    <td className="px-6 py-4 font-mono text-sm whitespace-nowrap">
                      {inv.buyer_gstin || '—'}
                      {inv.is_igst && <span className="ml-2 text-xs text-neutral-500">IGST</span>}
                    </td>
                    <td className="px-6 py-4 text-right font-semibold tabular-nums whitespace-nowrap">
                      ₹{Number(inv.total_amount).toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
