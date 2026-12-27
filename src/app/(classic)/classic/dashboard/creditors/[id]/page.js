import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import { getCreditor, getCreditorProducts } from '@/app/actions/creditors'
import CreditorProducts from './creditor-products'
import { can } from '@/lib/permission-guard'

export default async function CreditorDetailPage({ params }) {
  const { id } = await params
  const [creditor, products, canLedger] = await Promise.all([
    getCreditor(id),
    getCreditorProducts(id),
    can('creditors.ledger'),
  ])

  if (!creditor) notFound()

  return (
    <div>
      <div className="mb-6">
        <Link
          href="/dashboard/creditors"
          className="inline-flex items-center gap-1 text-sm text-neutral-600 dark:text-neutral-400 hover:text-brand mb-3"
        >
          <ChevronLeft size={16} /> Back to Creditors
        </Link>
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-brand">{creditor.name}</h1>
            <div className="text-neutral-600 dark:text-neutral-400 mt-1 space-y-0.5">
              {creditor.phone && <div>{creditor.phone}</div>}
              {creditor.gstin && <div className="text-sm">GSTIN: <span className="font-mono">{creditor.gstin}</span></div>}
            </div>
          </div>
          {canLedger && (
          <Link
            href={`/dashboard/creditors/${creditor.id}/payments`}
            className="self-start md:self-end inline-flex items-center gap-2 bg-brand text-brand-contrast px-5 py-2.5 rounded-xl font-medium hover:bg-brand-dark transition-colors"
          >
            View Payments
          </Link>
          )}
        </div>
      </div>

      <CreditorProducts creditorId={creditor.id} products={products} />
    </div>
  )
}
