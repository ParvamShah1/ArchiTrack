import { requireModule } from '@/app/actions/modules'
import { MODULES } from '@/lib/modules'
import { requirePermissionPage } from '@/lib/permission-guard'
import { getAccountingBalances } from '@/app/actions/receipts'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import BalancesList from './balances-list'

export default async function BalancesPage({ searchParams }) {
  await requireModule(MODULES.ACCOUNTING)
  await requirePermissionPage('accounting.ledger')
  const [{ data, error }, params] = await Promise.all([getAccountingBalances(), searchParams])
  const picking = params?.pick === '1'

  return (
    <div>
      <Link href={picking ? '/dashboard/accounting/receipts' : '/dashboard/accounting'}
        className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4">
        <ArrowLeft size={20} /> {picking ? 'Back to Receipts' : 'Back to Accounting'}
      </Link>
      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">{picking ? 'Who paid?' : 'Balances'}</h1>
      <p className="text-neutral-600 dark:text-neutral-400 mt-1 mb-6">
        {picking ? 'Pick the customer to record the payment.' : 'Opening balance + tax invoices − credit notes − receipts, for each GST customer.'}
      </p>
      {error ? <p className="text-red-600 dark:text-red-400">{error}</p> : <BalancesList rows={data} picking={picking} />}
    </div>
  )
}
