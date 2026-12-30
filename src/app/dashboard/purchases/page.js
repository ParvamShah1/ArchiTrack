import Link from 'next/link'
import { Plus, ShoppingBag, Eye, Edit } from 'lucide-react'
import { getPurchasesPage } from '@/app/actions/purchases'
import { getPermissions } from '@/lib/permission-guard'
import { formatDate } from '@/lib/utils'
import Pagination from '@/app/components/pagination'
import DeletePurchaseButton from './delete-purchase-button'
import PurchasesTabs from './purchases-tabs'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled } from '@/lib/features'

export default async function PurchasesPage({ searchParams }) {
  const resolvedSearchParams = await searchParams
  const page = parseInt(resolvedSearchParams?.page, 10) || 1

  const [purchasesPage, perms, tenant] = await Promise.all([
    getPurchasesPage({ page }),
    getPermissions(),
    getTenant(),
  ])
  const showOrders = isFeatureEnabled(tenant, 'purchase_orders') && isFeatureEnabled(tenant, 'inventory') && perms['purchases.orders']
  const canCreate = perms['purchases.create']
  const canEdit = perms['purchases.edit']
  const canDelete = perms['purchases.delete']

  return (
    <div>
      <div className={`flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 ${showOrders ? 'mb-4' : 'mb-8'}`}>
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-brand">Purchases</h1>
          <p className="text-neutral-600 dark:text-neutral-400 mt-1">Record what you bought from creditors</p>
        </div>
        {canCreate && (
          <Link
            href="/dashboard/purchases/create"
            className="flex items-center justify-center gap-2 w-full sm:w-auto bg-brand text-brand-contrast px-5 py-2.5 rounded-xl font-medium hover:bg-brand-dark transition-colors"
          >
            <Plus size={18} />
            Record Purchase
          </Link>
        )}
      </div>
      {showOrders && <PurchasesTabs active="bills" />}

      {purchasesPage.data.length === 0 ? (
        <div className="text-center py-16 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-2xl">
          <ShoppingBag size={48} className="mx-auto text-neutral-400 dark:text-neutral-500 mb-3" />
          <p className="text-neutral-600 dark:text-neutral-400">No purchases recorded yet.</p>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">Click &ldquo;Record Purchase&rdquo; to add the first one.</p>
        </div>
      ) : (
        <>
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-hidden">
            {/* Mobile: stacked cards */}
            <div className="md:hidden divide-y divide-neutral-200 dark:divide-neutral-800">
              {purchasesPage.data.map(p => (
                <div key={p.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono font-semibold text-neutral-900 dark:text-neutral-100">
                        {p.purchase_number || '—'}
                      </p>
                      <p className="font-medium text-neutral-900 dark:text-neutral-100 truncate">{p.creditor?.name || '—'}{p.rates_pending && !p.purchase_bill && <RatesPending />}{p.purchase_bill && <OnBill number={p.purchase_bill.entry_number} />}</p>
                      <p className="text-sm text-neutral-600 dark:text-neutral-400">{formatDate(p.date)}</p>
                    </div>
                    <div className="flex-shrink-0 text-right">
                      <p className="font-semibold tabular-nums text-neutral-900 dark:text-neutral-100">₹ {Number(p.total_amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">Subtotal ₹ {Number(p.subtotal).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <Link
                      href={`/dashboard/purchases/${p.id}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-lg transition-colors"
                    >
                      <Eye size={15} />
                      View
                    </Link>
                    {canEdit && !p.purchase_bill && (
                      <Link
                        href={`/dashboard/purchases/${p.id}/edit`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-lg transition-colors"
                      >
                        <Edit size={15} />
                        Edit
                      </Link>
                    )}
                    {canDelete && !p.purchase_bill && (
                      <DeletePurchaseButton
                        purchaseId={p.id}
                        purchaseNumber={p.purchase_number}
                        creditorName={p.creditor?.name}
                        date={formatDate(p.date)}
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop: table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full">
                <thead className="bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800">
                  <tr>
                    <th className="text-left px-6 py-3 text-sm font-semibold text-neutral-700 dark:text-neutral-300">No.</th>
                    <th className="text-left px-6 py-3 text-sm font-semibold text-neutral-700 dark:text-neutral-300">Date</th>
                    <th className="text-left px-6 py-3 text-sm font-semibold text-neutral-700 dark:text-neutral-300">Creditor</th>
                    <th className="text-right px-6 py-3 text-sm font-semibold text-neutral-700 dark:text-neutral-300">Subtotal</th>
                    <th className="text-right px-6 py-3 text-sm font-semibold text-neutral-700 dark:text-neutral-300">Total</th>
                    <th className="text-right px-6 py-3 text-sm font-semibold text-neutral-700 dark:text-neutral-300">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {purchasesPage.data.map(p => (
                    <tr key={p.id} className="hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors">
                      <td className="px-6 py-4 font-mono font-semibold whitespace-nowrap text-neutral-900 dark:text-neutral-100">
                        {p.purchase_number ? p.purchase_number : <span className="text-neutral-400 dark:text-neutral-500">—</span>}
                      </td>
                      <td className="px-6 py-4 text-neutral-700 dark:text-neutral-300 whitespace-nowrap">{formatDate(p.date)}</td>
                      <td className="px-6 py-4 font-medium text-neutral-900 dark:text-neutral-100">{p.creditor?.name || '—'}{p.rates_pending && !p.purchase_bill && <RatesPending />}{p.purchase_bill && <OnBill number={p.purchase_bill.entry_number} />}</td>
                      <td className="px-6 py-4 text-right tabular-nums text-neutral-700 dark:text-neutral-300">₹ {Number(p.subtotal).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td className="px-6 py-4 text-right font-semibold tabular-nums text-neutral-900 dark:text-neutral-100">₹ {Number(p.total_amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td className="px-6 py-4">
                        <div className="flex justify-end gap-2">
                          <Link
                            href={`/dashboard/purchases/${p.id}`}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg transition-colors"
                          >
                            <Eye size={15} />
                            View
                          </Link>
                          {canEdit && !p.purchase_bill && (
                            <Link
                              href={`/dashboard/purchases/${p.id}/edit`}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg transition-colors"
                            >
                              <Edit size={15} />
                              Edit
                            </Link>
                          )}
                          {canDelete && !p.purchase_bill && (
                            <DeletePurchaseButton
                              purchaseId={p.id}
                              purchaseNumber={p.purchase_number}
                              creditorName={p.creditor?.name}
                              date={formatDate(p.date)}
                            />
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <Pagination currentPage={purchasesPage.page} totalCount={purchasesPage.count} pageSize={purchasesPage.pageSize} pageParam="page" />
        </>
      )}
    </div>
  )
}

function OnBill({ number }) {
  return (
    <span className="ml-2 align-middle inline-flex px-2 py-0.5 rounded-full text-xs font-medium bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
      GST bill {number}
    </span>
  )
}

function RatesPending() {
  return (
    <span className="ml-2 align-middle inline-flex px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-400">
      Rates pending
    </span>
  )
}
