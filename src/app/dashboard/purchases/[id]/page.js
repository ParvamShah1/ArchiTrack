import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Edit, FileText, Undo2 } from 'lucide-react'
import { getPurchase } from '@/app/actions/purchases'
import { getTenant } from '@/lib/tenant'
import PurchasePrint from './purchase-print'
import { getPermissions } from '@/lib/permission-guard'
import { hasModule } from '@/app/actions/modules'
import { MODULES } from '@/lib/modules'
import { purchaseReturnLines } from '@/lib/purchase-returns'
import { getReturnDebitNotes } from '@/app/actions/debit-notes'
import PurchaseReturns from '@/components/returns/purchase-returns'
import './print-styles.css'

export default async function PurchaseViewPage({ params }) {
  const { id } = await params

  const [purchase, tenant, perms, accounting] = await Promise.all([
    getPurchase(id),
    getTenant(),
    getPermissions(),
    hasModule(MODULES.ACCOUNTING),
  ])

  if (!purchase) notFound()
  const bill = purchase.purchase_bill
  const { returns } = purchase
  const canReturn = perms['purchases.returns'] && purchaseReturnLines(purchase.items, returns).some(l => l.returnable > 0)
  // On a GST bill the money side of a return is its debit note
  const debitNotes = bill && accounting && perms['accounting.view'] && returns.length ? await getReturnDebitNotes(returns.map(r => r.id)) : null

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
            {bill && (
              <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-2">
                On GST bill {accounting && perms['accounting.view']
                  ? <Link href={`/dashboard/accounting/purchase/${bill.id}`} className="font-mono font-medium text-brand hover:underline">{bill.entry_number}</Link>
                  : <span className="font-mono font-medium">{bill.entry_number}</span>}. It counts in accounting, not in the Creditors balance. To change it, cancel the bill first.
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-3">
          {!bill && accounting && perms['accounting.view'] && perms['accounting.create'] && (
          <Link
            href={`/dashboard/accounting/purchase/create?purchase=${id}`}
            className="flex items-center gap-2 px-5 py-2.5 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium transition-colors"
          >
            <FileText size={18} />
            Make GST bill
          </Link>
          )}
          {canReturn && (
          <Link
            href={`/dashboard/purchases/${id}/return`}
            className="flex items-center gap-2 px-5 py-2.5 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium transition-colors"
          >
            <Undo2 size={18} />
            Return goods
          </Link>
          )}
          {!bill && returns.length === 0 && perms['purchases.edit'] && (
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
      </div>

      {returns.length > 0 && (
        <div className="mb-8 print:hidden bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5">
          <h2 className="text-lg font-bold text-brand">Returned to supplier</h2>
          <PurchaseReturns returns={returns} debitNotes={debitNotes} canDelete={perms['purchases.returns_delete']} />
          {!bill && <p className="text-sm text-neutral-600 dark:text-neutral-400">To edit this purchase, delete its returns first.</p>}
        </div>
      )}

      <PurchasePrint purchase={purchase} tenant={tenant} />
    </div>
  )
}
