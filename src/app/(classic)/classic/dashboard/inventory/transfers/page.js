import Link from 'next/link'
import { ArrowLeft, ArrowRight, ArrowLeftRight } from 'lucide-react'
import { getStockTransfers } from '@/app/actions/warehouses'
import { formatDate } from '@/lib/utils'

function productLabel(t) {
  return [t.company_name, t.product_type, t.grade, t.measurement, t.thickness].filter(Boolean).join(' ')
}

function whoLabel(t) {
  if (!t.created_by_email) return ''
  return t.created_by_email.split('@')[0]
}

export default async function StockTransfersPage() {
  const transfers = await getStockTransfers()

  return (
    <div>
      <div className="mb-8">
        <Link
          href="/dashboard/inventory"
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4"
        >
          <ArrowLeft size={20} />
          Back to Inventory
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">Stock Transfers</h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1">
          Stock moved between warehouses, newest first
        </p>
      </div>

      {transfers.length === 0 ? (
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-12 text-center">
          <ArrowLeftRight size={32} className="mx-auto mb-3 text-neutral-400" />
          <p className="text-neutral-600 dark:text-neutral-400 text-lg">
            No transfers yet. Use Transfer Stock on a product&apos;s inventory page to move stock.
          </p>
        </div>
      ) : (
        <>
          {/* Mobile cards */}
          <div className="md:hidden space-y-3">
            {transfers.map(t => (
              <div key={t.id} className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="font-medium text-neutral-900 dark:text-neutral-100">{productLabel(t)}</div>
                  <div className="text-lg font-bold text-brand whitespace-nowrap">{t.quantity}</div>
                </div>
                <div className="mt-2 flex items-center gap-2 text-sm text-neutral-700 dark:text-neutral-300">
                  <span>{t.from_warehouse?.name || 'Deleted warehouse'}</span>
                  <ArrowRight size={14} className="text-neutral-400" />
                  <span>{t.to_warehouse?.name || 'Deleted warehouse'}</span>
                </div>
                <div className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                  {formatDate(t.created_at)}{whoLabel(t) ? ` · ${whoLabel(t)}` : ''}
                </div>
                {t.notes && (
                  <div className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">{t.notes}</div>
                )}
              </div>
            ))}
          </div>

          {/* Desktop table */}
          <div className="hidden md:block bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-x-auto">
            <table className="w-full">
              <thead className="bg-neutral-50 dark:bg-neutral-800 border-b border-neutral-200 dark:border-neutral-800">
                <tr>
                  <th className="text-left px-5 py-3 text-sm font-semibold">Date</th>
                  <th className="text-left px-5 py-3 text-sm font-semibold">Product</th>
                  <th className="text-left px-5 py-3 text-sm font-semibold">From</th>
                  <th className="text-left px-5 py-3 text-sm font-semibold">To</th>
                  <th className="text-right px-5 py-3 text-sm font-semibold">Qty</th>
                  <th className="text-left px-5 py-3 text-sm font-semibold">By</th>
                  <th className="text-left px-5 py-3 text-sm font-semibold">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {transfers.map(t => (
                  <tr key={t.id}>
                    <td className="px-5 py-3 text-sm whitespace-nowrap">{formatDate(t.created_at)}</td>
                    <td className="px-5 py-3 text-sm font-medium">{productLabel(t)}</td>
                    <td className="px-5 py-3 text-sm">{t.from_warehouse?.name || 'Deleted warehouse'}</td>
                    <td className="px-5 py-3 text-sm">{t.to_warehouse?.name || 'Deleted warehouse'}</td>
                    <td className="px-5 py-3 text-sm text-right font-semibold">{t.quantity}</td>
                    <td className="px-5 py-3 text-sm text-neutral-600 dark:text-neutral-400">{whoLabel(t)}</td>
                    <td className="px-5 py-3 text-sm text-neutral-600 dark:text-neutral-400">{t.notes || ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
