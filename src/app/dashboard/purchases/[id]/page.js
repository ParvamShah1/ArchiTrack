import { notFound } from 'next/navigation'
import Link from 'next/link'
import { getPurchase } from '@/app/actions/purchases'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled } from '@/lib/features'
import { formatDate } from '@/lib/utils'
import ScreenHeader from '@/components/ui/screen-header'
import PurchasePrint from './purchase-print'
import DeletePurchaseButton from '../delete-purchase-button'
import { getPermissions } from '@/lib/permission-guard'
import './print-styles.css'

export default async function PurchaseViewPage({ params }) {
  const { id } = await params

  const [purchase, tenant, perms] = await Promise.all([
    getPurchase(id),
    getTenant(),
    getPermissions(),
  ])

  if (!purchase) notFound()

  const canEdit = perms['purchases.edit']
  const canDelete = perms['purchases.delete']
  // Paying happens on the creditor's ledger, so the link needs what that screen needs
  const canPay = !!purchase.creditor?.id && isFeatureEnabled(tenant, 'creditors')
    && perms['creditors.view'] && perms['creditors.ledger'] && perms['creditors.payments']
  const creditorName = purchase.creditor?.name || '—'

  return (
    <div>
      <ScreenHeader
        back="/dashboard/purchases"
        backLabel="Back to purchase bills"
        title={purchase.purchase_number ? `Bill ${purchase.purchase_number}` : 'Purchase bill'}
        sub={`${creditorName}, ${formatDate(purchase.date)}`}
      />

      <div className="hero mb-4 flex items-end justify-between gap-3 print:hidden">
        <div className="flex flex-col gap-2">
          <span className="hero-label">Total</span>
          <span className="hero-value">₹{Number(purchase.total_amount).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
        </div>
        {purchase.rates_pending && <span className="text-[15px] font-semibold text-[#F2B366]">Rates pending</span>}
      </div>

      <PurchasePrint
        purchase={purchase}
        tenant={tenant}
        downloadPrimary={!canPay}
        actions={
          <>
            {canPay && (
              <Link href={`/dashboard/creditors/${purchase.creditor.id}/payments`} className="btn btn-primary order-first w-full md:w-auto">
                Pay {creditorName}
              </Link>
            )}
            {canEdit && (
              <Link href={`/dashboard/purchases/${id}/edit`} className="btn btn-secondary flex-1 md:flex-none">
                Edit bill
              </Link>
            )}
          </>
        }
      />

      {canDelete && (
        <div className="mt-2 print:hidden">
          <DeletePurchaseButton
            purchaseId={purchase.id}
            purchaseNumber={purchase.purchase_number}
            creditorName={purchase.creditor?.name}
            date={formatDate(purchase.date)}
            label="Delete bill"
            redirectTo="/dashboard/purchases"
          />
        </div>
      )}
    </div>
  )
}
