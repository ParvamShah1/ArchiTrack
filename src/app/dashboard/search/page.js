import Link from 'next/link'
import { Search } from 'lucide-react'
import { getCustomersPage } from '@/app/actions/customers'
import { getChallansPage } from '@/app/actions/challans'
import { getNav } from '@/lib/nav-server'
import { isFeatureEnabled } from '@/lib/features'
import { formatDate } from '@/lib/utils'
import ScreenHeader from '@/components/ui/screen-header'
import { RowLink } from '@/components/ui/hub'

const rupees = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`
const SHOWN = 8

// Search across the shop: customers and challans the member may see.
// Stock has its own search on the Stock page (it searches other names too).
export default async function SearchPage({ searchParams }) {
  const q = String((await searchParams)?.q || '').trim().slice(0, 80)
  const { tenant, permissions } = await getNav()
  const customersOn = isFeatureEnabled(tenant, 'customers') && permissions['customers.view']
  const challansOn = isFeatureEnabled(tenant, 'challans') && permissions['challans.view']
  const stockOn = isFeatureEnabled(tenant, 'inventory') && permissions['inventory.view']

  const [customers, challans] = q
    ? await Promise.all([
        customersOn ? getCustomersPage({ search: q, pageSize: SHOWN }) : null,
        challansOn ? getChallansPage({ search: q, pageSize: SHOWN }) : null,
      ])
    : [null, null]
  const found = (customers?.data.length || 0) + (challans?.data.length || 0)

  return (
    <div className="max-w-3xl">
      <ScreenHeader back="/dashboard" title="Search" />
      <form action="/dashboard/search" className="mb-5">
        <label className="search">
          <Search size={20} />
          <input type="search" name="q" defaultValue={q} autoFocus={!q} placeholder="Customer, phone or challan number" aria-label="Search" enterKeyHint="search" />
        </label>
      </form>

      {!q && <p className="muted">Type a customer name, a phone number or a challan number.</p>}
      {q && found === 0 && <p className="muted">Nothing found for “{q}”.</p>}

      <div className="flex flex-col gap-5">
        {customers?.data.length > 0 && (
          <section className="flex flex-col gap-2.5">
            <h2 className="section-title">Customers</h2>
            <div className="list-card">
              {customers.data.map(c => (
                <RowLink
                  key={c.id}
                  href={permissions['customers.ledger'] ? `/dashboard/customers/${c.id}/payments` : `/dashboard/customers?q=${encodeURIComponent(c.name)}`}
                  title={c.name}
                  hint={[c.phone, c.area].filter(Boolean).join(', ') || null}
                  value={customers.isManager && c.total_pending > 0 ? rupees(c.total_pending) : null}
                  valueHint={customers.isManager && c.total_pending > 0 ? 'due' : null}
                />
              ))}
            </div>
            {customers.count > SHOWN && <Link href={`/dashboard/customers?q=${encodeURIComponent(q)}`} className="link self-start">All matching customers</Link>}
          </section>
        )}

        {challans?.data.length > 0 && (
          <section className="flex flex-col gap-2.5">
            <h2 className="section-title">Challans</h2>
            <div className="list-card">
              {challans.data.map(c => (
                <RowLink
                  key={c.id}
                  href={`/dashboard/challans/${c.id}`}
                  title={c.customer_name}
                  hint={`#${c.challan_number}, ${formatDate(c.date)}${c.is_walkin ? ', walk-in' : ''}`}
                  value={rupees(c.total_amount)}
                />
              ))}
            </div>
            {challans.count > SHOWN && <Link href={`/dashboard/challans?q=${encodeURIComponent(q)}`} className="link self-start">All matching challans</Link>}
          </section>
        )}

        {stockOn && (
          <Link href="/dashboard/inventory" className="link self-start">Search stock items on the Stock page</Link>
        )}
      </div>
    </div>
  )
}
