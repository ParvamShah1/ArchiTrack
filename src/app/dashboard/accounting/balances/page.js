import { requireModule } from '@/app/actions/modules'
import { MODULES } from '@/lib/modules'
import { requirePermissionPage } from '@/lib/permission-guard'
import { getAccountingBalances } from '@/app/actions/receipts'
import { getSupplierBalances } from '@/app/actions/supplier-payments'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import BalancesList from './balances-list'

export default async function BalancesPage({ searchParams }) {
  await requireModule(MODULES.ACCOUNTING)
  await requirePermissionPage('accounting.ledger')
  const params = await searchParams
  const supplier = params?.side === 'suppliers'
  const { data, error } = await (supplier ? getSupplierBalances() : getAccountingBalances())
  const picking = params?.pick === '1'

  return (
    <div>
      <Link href={picking ? `/dashboard/accounting/${supplier ? 'payments' : 'receipts'}` : '/dashboard/accounting'}
        className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4">
        <ArrowLeft size={20} /> {picking ? `Back to ${supplier ? 'Payments' : 'Receipts'}` : 'Back to Accounting'}
      </Link>
      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">{picking ? (supplier ? 'Who did you pay?' : 'Who paid?') : 'Balances'}</h1>
      <p className="text-neutral-600 dark:text-neutral-400 mt-1 mb-6">
        {picking
          ? `Pick the ${supplier ? 'supplier' : 'customer'} to record the payment.`
          : supplier
            ? 'Opening balance + GST bills − debit notes − payments, for each GST supplier.'
            : 'Opening balance + tax invoices − credit notes − receipts, for each GST customer.'}
      </p>
      {!picking && (
        <nav aria-label="Balances of" className="mb-6 grid grid-cols-2 sm:inline-grid sm:min-w-[320px] gap-1 bg-neutral-100 dark:bg-neutral-800 p-1 rounded-xl">
          {[[false, 'Customers', ''], [true, 'Suppliers', '?side=suppliers']].map(([side, label, query]) => (
            <Link key={label} href={`/dashboard/accounting/balances${query}`} aria-current={side === supplier ? 'page' : undefined}
              className={`px-4 py-2.5 rounded-lg text-center text-sm font-medium transition-colors ${
                side === supplier ? 'bg-brand text-brand-contrast shadow-sm' : 'text-neutral-600 dark:text-neutral-400'
              }`}>
              {label}
            </Link>
          ))}
        </nav>
      )}
      {error ? <p className="text-red-600 dark:text-red-400">{error}</p> : <BalancesList key={supplier ? 'suppliers' : 'customers'} rows={data} picking={picking} supplier={supplier} />}
    </div>
  )
}
