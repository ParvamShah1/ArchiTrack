import Link from 'next/link'
import { Plus, Edit } from 'lucide-react'
import { getPurchasesPage } from '@/app/actions/purchases'
import { getPermissions } from '@/lib/permission-guard'
import { formatDate } from '@/lib/utils'
import Pagination from '@/app/components/pagination'
import ScreenHeader from '@/components/ui/screen-header'
import DeletePurchaseButton from './delete-purchase-button'
import PurchasesTabs from './purchases-tabs'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled } from '@/lib/features'

const money = (n) => `₹${Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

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
      <ScreenHeader title="Purchase bills">
        {canCreate && (
          <>
            <Link href="/dashboard/purchases/create" aria-label="Record purchase" className="inline-grid place-items-center shrink-0 w-[46px] h-[46px] rounded-full bg-brand text-brand-contrast hover:bg-brand-dark transition-colors md:hidden">
              <Plus size={24} />
            </Link>
            <Link href="/dashboard/purchases/create" className="btn btn-primary hidden md:inline-flex">
              <Plus size={20} />
              Record purchase
            </Link>
          </>
        )}
      </ScreenHeader>
      {showOrders && <PurchasesTabs active="bills" />}

      {purchasesPage.data.length === 0 ? (
        <p className="muted py-6">No purchases recorded yet.</p>
      ) : (
        <>
          {/* Phone: rows. The whole row opens the bill; edit and delete are on the bill. */}
          <div className="list-card md:hidden">
            {purchasesPage.data.map(p => (
              <Link key={p.id} href={`/dashboard/purchases/${p.id}`} className="row">
                <span className="flex-1 min-w-0 flex flex-col gap-px">
                  <span className="row-title">{p.creditor?.name || '—'}</span>
                  <span className="row-sub">{p.purchase_number ? `${p.purchase_number}, ` : ''}{formatDate(p.date)}</span>
                </span>
                <span className="shrink-0 max-w-[46%] flex flex-col items-end text-right">
                  <span className="row-value">{money(p.total_amount)}</span>
                  {p.rates_pending
                    ? <span className="text-[15px] status-warn">Rates pending</span>
                    : <span className="row-sub tabular-nums">Subtotal {money(p.subtotal)}</span>}
                </span>
              </Link>
            ))}
          </div>

          {/* Computer: table */}
          <div className="card overflow-hidden hidden md:block">
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Bill</th>
                    <th>Creditor</th>
                    <th>Date</th>
                    <th className="num">Subtotal</th>
                    <th className="num">Total</th>
                    <th className="num">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {purchasesPage.data.map(p => (
                    <tr key={p.id}>
                      <td className="font-semibold whitespace-nowrap">
                        <Link href={`/dashboard/purchases/${p.id}`} className="hover:underline underline-offset-[3px]">
                          {p.purchase_number || '—'}
                        </Link>
                      </td>
                      <td>
                        {p.creditor?.name || '—'}
                        {p.rates_pending && <span className="ml-2 status-warn">Rates pending</span>}
                      </td>
                      <td className="whitespace-nowrap muted">{formatDate(p.date)}</td>
                      <td className="num muted">{money(p.subtotal)}</td>
                      <td className="num font-semibold">{money(p.total_amount)}</td>
                      <td>
                        <div className="flex justify-end items-center gap-1">
                          <Link href={`/dashboard/purchases/${p.id}`} className="btn btn-ghost btn-sm">View</Link>
                          {canEdit && (
                            <Link href={`/dashboard/purchases/${p.id}/edit`} aria-label={`Edit purchase ${p.purchase_number || ''}`.trim()} title="Edit purchase" className="btn-icon-plain">
                              <Edit size={18} />
                            </Link>
                          )}
                          {canDelete && (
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
