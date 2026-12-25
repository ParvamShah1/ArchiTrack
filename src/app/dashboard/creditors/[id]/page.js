import { notFound } from 'next/navigation'
import Link from 'next/link'
import { getCreditor, getCreditorProducts } from '@/app/actions/creditors'
import { getTenant } from '@/lib/tenant'
import { isFeatureEnabled } from '@/lib/features'
import { formatPhone } from '@/lib/utils'
import ScreenHeader from '@/components/ui/screen-header'
import CreditorProducts from './creditor-products'
import { getPermissions } from '@/lib/permission-guard'

export default async function CreditorDetailPage({ params }) {
  const { id } = await params
  const [creditor, products, perms, tenant] = await Promise.all([
    getCreditor(id),
    getCreditorProducts(id),
    getPermissions(),
    getTenant(),
  ])

  if (!creditor) notFound()

  const canLedger = perms['creditors.ledger']
  const canRecordPurchase = isFeatureEnabled(tenant, 'purchases') && perms['purchases.view'] && perms['purchases.create']

  return (
    <div className="md:max-w-3xl">
      <ScreenHeader
        back="/dashboard/creditors"
        backLabel="Back to creditors"
        title={creditor.name}
        sub={creditor.phone ? formatPhone(creditor.phone) : undefined}
      />

      <div className="flex flex-col gap-5">
        {(canLedger || canRecordPurchase) && (
          <div className="flex flex-wrap gap-2.5">
            {canLedger && (
              <Link href={`/dashboard/creditors/${creditor.id}/payments`} className="btn btn-primary flex-1 md:flex-none">
                Payments
              </Link>
            )}
            {canRecordPurchase && (
              <Link href="/dashboard/purchases/create" className="btn btn-secondary flex-1 md:flex-none">
                Record purchase
              </Link>
            )}
          </div>
        )}

        <div className="list-card">
          <div className="row !min-h-[56px]">
            <span className="flex-1 muted">GSTIN</span>
            <span className={creditor.gstin ? 'font-semibold break-all text-right' : 'muted'}>{creditor.gstin || 'Not added'}</span>
          </div>
        </div>

        <CreditorProducts creditorId={creditor.id} products={products} />
      </div>
    </div>
  )
}
