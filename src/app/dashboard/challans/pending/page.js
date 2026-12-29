import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { can } from '@/lib/permission-guard'
import { getCustomers } from '@/app/actions/customers'
import { getPendingItems } from '@/app/actions/pending-items'
import { getTenant } from '@/lib/tenant'
import { isPendingItemsEnabled } from '@/lib/pending-items'
import PendingList from './pending-list'

// Challans → Pending items: what customers ordered that wasn't in stock.
// ?customer=<id> shows one customer's.
export default async function PendingItemsPage({ searchParams }) {
  const [params, tenant, canChange] = await Promise.all([searchParams, getTenant(), can('challans.pending')])
  if (!isPendingItemsEnabled(tenant)) redirect('/dashboard/challans')
  const customerId = typeof params?.customer === 'string' ? params.customer : ''

  const [result, customers] = await Promise.all([getPendingItems({ customerId: customerId || null }), getCustomers()])
  const customer = customerId ? customers.find(c => c.id === customerId) : null

  return (
    <div>
      <Link
        href={customer ? `/dashboard/customers/${customer.id}/payments` : '/dashboard/challans'}
        className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white mb-4 transition-colors"
      >
        <ArrowLeft size={20} /> {customer ? customer.name : 'Challans'}
      </Link>
      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">
        Pending items{customer ? ` · ${customer.name}` : ''}
      </h1>
      <p className="text-neutral-600 dark:text-neutral-400 mt-1 mb-6 max-w-2xl">
        What customers ordered that wasn&apos;t in stock. When the stock comes in, tap Deliver to send it on the same challan. If the customer cancels, edit the challan and lower the quantity.
      </p>
      {result.error ? (
        <p className="text-red-600 dark:text-red-400">{result.error}</p>
      ) : (
        <PendingList
          items={result.items}
          canOrder={result.canOrder}
          isViewer={!canChange}
          customers={customers.map(c => ({ id: c.id, name: c.name }))}
          customerId={customer?.id || ''}
        />
      )}
    </div>
  )
}
