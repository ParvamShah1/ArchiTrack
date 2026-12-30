import { getPurchase } from '@/app/actions/purchases'
import { can } from '@/lib/permission-guard'
import { purchaseReturnLines } from '@/lib/purchase-returns'
import { formatDate } from '@/lib/utils'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { notFound, redirect } from 'next/navigation'
import PurchaseReturnForm from './purchase-return-form'

export default async function PurchaseReturnPage({ params }) {
  const { id } = await params
  const [purchase, allowed, canEdit] = await Promise.all([getPurchase(id), can('purchases.returns'), can('purchases.edit')])
  if (!purchase) notFound()
  const back = `/dashboard/purchases/${id}`
  if (!allowed) redirect(back)
  const bill = purchase.purchase_bill
  const lines = purchaseReturnLines(purchase.items, purchase.returns)
  const needsRates = purchase.rates_pending && !bill
  const plain = 'bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 text-neutral-600 dark:text-neutral-400'

  return (
    <div className="max-w-3xl">
      <Link href={back} className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4">
        <ArrowLeft size={20} /> Back to Purchase
      </Link>
      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">Return goods to supplier</h1>
      <p className="text-neutral-600 dark:text-neutral-400 mt-1 mb-6">
        {[purchase.creditor?.name, purchase.purchase_number && `Purchase #${purchase.purchase_number}`, formatDate(purchase.date)].filter(Boolean).join(' · ')}
      </p>

      {needsRates ? (
        <p className={plain}>
          This purchase has no rates yet, so the return would have no value.{' '}
          {canEdit ? <Link href={`${back}/edit`} className="font-medium text-brand hover:underline">Enter the rates</Link> : 'Ask someone who can edit purchases to enter them'}, then record the return.
        </p>
      ) : !lines.some(l => l.returnable > 0) ? (
        <p className={plain}>Everything on this purchase has already gone back.</p>
      ) : (
        <PurchaseReturnForm
          purchase={{
            id: purchase.id, date: purchase.date, total_amount: purchase.total_amount, transport_charges: purchase.transport_charges,
            cgst_percentage: purchase.cgst_percentage, sgst_percentage: purchase.sgst_percentage,
          }}
          lines={lines}
          earlier={purchase.returns.map(r => ({ total_amount: r.total_amount }))}
          billNumber={bill?.entry_number || null}
        />
      )}
    </div>
  )
}
