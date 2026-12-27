import Link from 'next/link'
import { Search } from 'lucide-react'
import { getCustomersPage } from '@/app/actions/customers'
import { getChallansPage } from '@/app/actions/challans'
import { getNav } from '@/lib/nav-server'
import { formatPhone } from '@/lib/utils'
import { isFeatureEnabled } from '@/lib/features'
import ScreenHeader from '@/components/ui/screen-header'
import { ListCard, RowLink } from '@/components/ui/hub'

const rupees = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`
const SHOWN = 8

// "22 Dec"; the year only when it isn't this one
const shortDate = (date) => {
  const opts = { timeZone: 'Asia/Kolkata' }
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T00:00:00+05:30` : date)
  const year = (x) => x.toLocaleDateString('en-IN', { ...opts, year: 'numeric' })
  return d.toLocaleDateString('en-IN', { ...opts, day: 'numeric', month: 'short', ...(year(d) === year(new Date()) ? {} : { year: 'numeric' }) })
}

// Walk-in receipt part paid at the counter: what is still due (same rule as
// the challan list). Other challans' dues live in the customer's ledger.
const receiptDue = (c) => {
  const paid = Number(c.advance_paid) || 0
  const due = (Number(c.total_amount) || 0) - paid
  return c.is_walkin && paid > 0 && due > 0.005 ? due : 0
}

// Search across the shop: customers and challans the member may see.
// Stock has its own search on the Stock page (it searches other names too).
export default async function SearchPage({ searchParams }) {
  const q = String((await searchParams)?.q || '').trim().slice(0, 80)
  const { tenant, permissions } = await getNav()
  const customersOn = isFeatureEnabled(tenant, 'customers') && permissions['customers.view']
  const challansOn = isFeatureEnabled(tenant, 'challans') && permissions['challans.view']
  const canAdd = isFeatureEnabled(tenant, 'customers') && permissions['customers.create']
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
      <form action="/dashboard/search" className="mb-4">
        <label className="search">
          <Search size={20} />
          <input type="search" name="q" defaultValue={q} autoFocus={!q} placeholder="Search everything" aria-label="Search customers and challans" enterKeyHint="search" />
        </label>
      </form>

      {!q && <p className="muted mb-4">Finds customers and challans.</p>}
      {q && found === 0 && (
        <div className="flex flex-col items-start gap-3 mb-4">
          <p className="muted">Nothing found for “{q}”.</p>
          {canAdd && <Link href="/dashboard/customers/new" prefetch={false} className="btn btn-primary">New customer</Link>}
        </div>
      )}

      <div className="flex flex-col gap-4">
        {customers?.data.length > 0 && (
          <section className="flex flex-col gap-2.5">
            <h2 className="section-title">Customers</h2>
            <div className="list-card">
              {customers.data.map(c => (
                <RowLink
                  key={c.id}
                  href={permissions['customers.ledger'] ? `/dashboard/customers/${c.id}/payments` : `/dashboard/customers?q=${encodeURIComponent(c.name)}`}
                  title={c.name}
                  hint={[formatPhone(c.phone), c.area].filter(Boolean).join(', ') || null}
                  value={customers.isManager && c.total_pending > 0 ? rupees(c.total_pending) : null}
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
                  hint={`#${c.challan_number}, ${shortDate(c.date)}${c.is_walkin ? ', walk-in' : ''}`}
                  value={rupees(c.total_amount)}
                  valueHint={receiptDue(c) > 0 ? `${rupees(receiptDue(c))} due` : null}
                  due
                />
              ))}
            </div>
            {challans.count > SHOWN && <Link href={`/dashboard/challans?q=${encodeURIComponent(q)}`} className="link self-start">All matching challans</Link>}
          </section>
        )}

        {stockOn && (
          <section className="flex flex-col gap-2.5">
            <h2 className="section-title">Stock</h2>
            <ListCard>
              <RowLink href="/dashboard/inventory" title="Search stock items" hint="By item, company or other name" />
            </ListCard>
          </section>
        )}
      </div>
    </div>
  )
}
