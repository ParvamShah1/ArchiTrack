import { notFound } from 'next/navigation'
import Link from 'next/link'
import { getPurchase } from '@/app/actions/purchases'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled } from '@/lib/features'
import ScreenHeader from '@/components/ui/screen-header'
import PhoneSearch from '@/components/purchases/phone-search'
import { BTN_CELL, Figure, rupees, shortDate } from '@/components/purchases/ui'
import PurchasePrint from './purchase-print'
import { BillItems, BillTotals } from './bill-lines'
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
  const canOpenCreditor = !!purchase.creditor?.id && isFeatureEnabled(tenant, 'creditors') && perms['creditors.view']
  // Paying happens on the creditor's ledger, so the link needs what that screen needs
  const canPay = canOpenCreditor && perms['creditors.ledger'] && perms['creditors.payments']
  const creditorName = purchase.creditor?.name || '—'

  return (
    <div className="md:max-w-3xl print:max-w-none">
      <ScreenHeader
        back="/dashboard/purchases"
        backLabel="Back to purchase bills"
        title={purchase.purchase_number ? `Bill ${purchase.purchase_number}` : 'Purchase bill'}
        sub={`${creditorName}, ${shortDate(purchase.date)}`}
      >
        <PhoneSearch />
      </ScreenHeader>

      <div className="flex flex-col gap-4 mb-4 print:hidden">
        <Figure
          label="Total"
          value={rupees(purchase.total_amount)}
          note={purchase.rates_pending && <span className="status-warn">Rates pending</span>}
        />
        {canPay && (
          <Link href={`/dashboard/creditors/${purchase.creditor.id}/payments`} className="btn btn-primary btn-lg !h-14 max-md:!h-[46px] w-full md:w-auto md:self-start">
            <span className="truncate">Pay {creditorName}</span>
          </Link>
        )}
      </div>

      <PurchasePrint
        purchase={purchase}
        tenant={tenant}
        downloadPrimary={!canPay}
        actions={
          <>
            {canEdit && <Link href={`/dashboard/purchases/${id}/edit`} className={BTN_CELL}>Edit bill</Link>}
            {canOpenCreditor && <Link href={`/dashboard/creditors/${purchase.creditor.id}`} className={BTN_CELL}>Creditor</Link>}
          </>
        }
      >
        <section className="flex flex-col gap-2.5">
          <h2 className="section-title">Items</h2>
          <div className="list-card">
            <BillItems purchase={purchase} editHref={canEdit ? `/dashboard/purchases/${id}/edit` : null} />
          </div>
        </section>
        <div className="list-card"><BillTotals purchase={purchase} /></div>
        {purchase.notes && (
          <section className="flex flex-col gap-1.5">
            <h2 className="section-title">Notes</h2>
            <p className="whitespace-pre-line break-words">{purchase.notes}</p>
          </section>
        )}
      </PurchasePrint>

      {canDelete && (
        <div className="mt-4 print:hidden">
          <DeletePurchaseButton
            purchaseId={purchase.id}
            purchaseNumber={purchase.purchase_number}
            creditorName={purchase.creditor?.name}
            date={shortDate(purchase.date)}
            label="Delete bill"
            redirectTo="/dashboard/purchases"
          />
        </div>
      )}
    </div>
  )
}
