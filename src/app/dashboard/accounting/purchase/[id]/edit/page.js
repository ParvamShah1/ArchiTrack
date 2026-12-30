import { requireModule } from '@/app/actions/modules'
import { MODULES } from '@/lib/modules'
import { requirePermissionPage } from '@/lib/permission-guard'
import { getAccountingSuppliers, getPurchaseBill } from '@/app/actions/purchase-bills'
import { getAccountingProducts } from '@/app/actions/accounting-products'
import { getTenant } from '@/lib/tenant'
import { stateCodeFromGstin } from '@/lib/gst'
import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import BillForm from '../../create/bill-form'

export default async function EditPurchaseBillPage({ params }) {
  const { id } = await params
  await requireModule(MODULES.ACCOUNTING)
  await requirePermissionPage('accounting.edit', `/dashboard/accounting/purchase/${id}`)
  const [bill, suppliers, products, tenant] = await Promise.all([
    getPurchaseBill(id), getAccountingSuppliers(), getAccountingProducts(), getTenant(),
  ])
  if (!bill) notFound()
  if (bill.status === 'cancelled') redirect(`/dashboard/accounting/purchase/${id}`)

  return (
    <div>
      <div className="mb-8">
        <Link href={`/dashboard/accounting/purchase/${id}`}
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4">
          <ArrowLeft size={20} /> Back to bill
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">Edit Bill {bill.entry_number}</h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1">The entry number stays the same</p>
      </div>
      <BillForm suppliers={suppliers} products={products} ownStateCode={stateCodeFromGstin(tenant?.gstin)} bill={bill} />
    </div>
  )
}
