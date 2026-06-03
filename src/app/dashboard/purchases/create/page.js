import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { getCreditors } from '@/app/actions/creditors'
import CreatePurchaseForm from './create-purchase-form'

export default async function CreatePurchasePage() {
  const creditors = await getCreditors()

  return (
    <div>
      <div className="mb-8">
        <Link
          href="/dashboard/purchases"
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4"
        >
          <ArrowLeft size={20} />
          Back to Purchases
        </Link>
        <h1 className="text-3xl font-bold tracking-tight text-brand">Record Purchase</h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1">Log items bought from a creditor</p>
      </div>

      <CreatePurchaseForm creditors={creditors} />
    </div>
  )
}
