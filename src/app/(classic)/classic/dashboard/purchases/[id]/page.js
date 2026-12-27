import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Edit } from 'lucide-react'
import { getPurchase } from '@/app/actions/purchases'
import { getTenant } from '@/lib/tenant'
import PurchasePrint from './purchase-print'
import { can } from '@/lib/permission-guard'
import './print-styles.css'

export default async function PurchaseViewPage({ params }) {
  const { id } = await params

  const [purchase, tenant, canEdit] = await Promise.all([
    getPurchase(id),
    getTenant(),
    can('purchases.edit'),
  ])

  if (!purchase) notFound()

  return (
    <div>
      <div className="mb-8 print:hidden">
        <Link
          href="/dashboard/purchases"
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4"
        >
          <ArrowLeft size={20} />
          Back to Purchases
        </Link>

        <div className="flex justify-between items-start gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-brand">
              {purchase.purchase_number ? `Purchase #${purchase.purchase_number}` : 'Purchase'}
            </h1>
            <p className="text-neutral-600 dark:text-neutral-400 mt-1">
              {purchase.creditor?.name || '—'} • {new Date(purchase.date).toLocaleDateString('en-IN')}
            </p>
          </div>

          {canEdit && (
          <Link
            href={`/dashboard/purchases/${id}/edit`}
            className="flex items-center gap-2 px-5 py-2.5 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium transition-colors"
          >
            <Edit size={18} />
            Edit Purchase
          </Link>
          )}
        </div>
      </div>

      <PurchasePrint purchase={purchase} tenant={tenant} />
    </div>
  )
}
