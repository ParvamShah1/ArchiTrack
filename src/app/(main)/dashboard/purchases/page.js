import { Suspense } from 'react'
import Link from 'next/link'
import { getPurchasesPage } from '@/app/actions/purchases'
import { getPermissions } from '@/lib/permission-guard'
import Pagination from '@/app/components/pagination'
import ScreenHeader from '@/components/ui/screen-header'
import PhoneSearch, { hasRoomForPanel } from '@/components/purchases/phone-search'
import { AddLabel, BTN_ADD, BTN_CELL, LIST_HEADER, rupees, shortDate } from '@/components/purchases/ui'
import BillPanel from './bill-panel'
import BillsTable from './bills-table'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled } from '@/lib/features'

// On a computer the picked bill (?open=, else the first) opens beside the list.
export default async function PurchasesPage({ searchParams }) {
  const resolvedSearchParams = await searchParams
  const page = parseInt(resolvedSearchParams?.page, 10) || 1

  const [purchasesPage, perms, tenant, room] = await Promise.all([
    getPurchasesPage({ page }),
    getPermissions(),
    getTenant(),
    hasRoomForPanel(),
  ])
  const purchases = purchasesPage.data
  const showOrders = isFeatureEnabled(tenant, 'purchase_orders') && isFeatureEnabled(tenant, 'inventory') && perms['purchases.orders']
  const canCreate = perms['purchases.create']
  const canEdit = perms['purchases.edit']
  const canDelete = perms['purchases.delete']
  const canPay = isFeatureEnabled(tenant, 'creditors') && perms['creditors.view'] && perms['creditors.ledger'] && perms['creditors.payments']
  const picked = room ? purchases.find(p => p.id === resolvedSearchParams?.open) || purchases[0] : null

  return (
    <div>
      <div className={LIST_HEADER}>
        <ScreenHeader back="/dashboard/buy" backLabel="Back to Buy" title={purchasesPage.count > 0 ? (
            <>
              <span className="md:hidden">Purchase bills</span>
              <span className="hidden md:inline">{purchasesPage.count} purchase bill{purchasesPage.count === 1 ? '' : 's'}</span>
            </>
          ) : 'Purchase bills'}>
          <PhoneSearch />
          {canCreate && (
            <Link href="/dashboard/purchases/create" aria-label="Record purchase" className={BTN_ADD}>
              <AddLabel>Record purchase</AddLabel>
            </Link>
          )}
        </ScreenHeader>
      </div>

      {purchases.length === 0 ? (
        <p className="muted py-6">No purchases recorded yet.</p>
      ) : (
        <>
          {/* Phone: rows. The whole row opens the bill; edit and delete are on the bill. */}
          <div className="list-card md:hidden">
            {purchases.map(p => (
              <Link key={p.id} href={`/dashboard/purchases/${p.id}`} className="row">
                <span className="flex-1 min-w-0 flex flex-col gap-px">
                  <span className="row-title">{p.creditor?.name || '—'}</span>
                  <span className="row-sub">{p.purchase_number ? `${p.purchase_number}, ` : ''}{shortDate(p.date)}</span>
                </span>
                <span className="shrink-0 max-w-[46%] flex flex-col items-end text-right">
                  <span className="row-value">{rupees(p.total_amount)}</span>
                  {p.rates_pending && <span className="text-[15px] max-md:text-[13px] status-warn">Rates pending</span>}
                </span>
              </Link>
            ))}
          </div>

          <BillsTable
            purchases={purchases}
            canEdit={canEdit}
            canDelete={canDelete}
            selectedId={picked?.id}
            panel={picked && (
              <Suspense key={picked.id} fallback={<p className="muted p-5" role="status">Loading…</p>}>
                <BillPanel id={picked.id} canPay={canPay} canEdit={canEdit} canDelete={canDelete} />
              </Suspense>
            )}
          />
          <Pagination currentPage={purchasesPage.page} totalCount={purchasesPage.count} pageSize={purchasesPage.pageSize} pageParam="page" />
        </>
      )}
      {showOrders && (
        <Link href="/dashboard/purchases/orders" className={`${BTN_CELL} mt-4 w-full md:hidden`}>Purchase orders</Link>
      )}
    </div>
  )
}
