import { redirect } from 'next/navigation'
import ScreenHeader from '@/components/ui/screen-header'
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

  const header = {
    back: customer ? `/dashboard/customers/${customer.id}/payments` : '/dashboard/challans',
    backLabel: customer ? `Back to ${customer.name}` : 'Back to challans',
    title: 'Pending items',
    sub: customer ? customer.name : undefined,
  }

  return (
    // The computer has no back arrow on the full list: the tabs above do that job
    <div className={`max-w-3xl ${customer ? '' : 'md:[&_header>a]:hidden'}`}>
      {result.error ? (
        <>
          <ScreenHeader {...header} />
          <p role="alert" className="status-bad">{result.error}</p>
        </>
      ) : (
        <PendingList
          header={header}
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
