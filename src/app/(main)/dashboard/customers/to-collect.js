import { cache } from 'react'
import { getCustomers } from '@/app/actions/customers'
import Figure from './figure'

// One read returns at most this many customers; past it a total would be short
const MAX_ROWS = 1000

// Shown twice on the list (phone figure, computer title), read once
const allCustomers = cache(getCustomers)

/**
 * What all customers together still have to pay. Same balances as the list.
 * Phone: the figure over the list. Computer (`heading`): the page's title.
 */
export default async function ToCollect({ heading = false }) {
  const customers = await allCustomers()
  if (customers.length === 0 || customers.length >= MAX_ROWS) return heading ? 'Customers' : null
  const n = (v) => parseFloat(v) || 0
  const due = customers
    .map(c => n(c.total_billed) - n(c.total_returned) - n(c.total_paid))
    .filter(pending => pending > 0)
  const total = `₹${Math.round(due.reduce((sum, d) => sum + d, 0)).toLocaleString('en-IN')}`

  if (heading) return `${due.length} ${due.length === 1 ? 'customer has' : 'customers have'} to pay ${total}`
  return (
    <div className="md:hidden mb-4">
      <Figure label="To collect" value={total} bad={due.length > 0} />
    </div>
  )
}
