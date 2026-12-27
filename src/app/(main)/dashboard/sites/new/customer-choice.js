'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import CustomerSearch from '../customer-search'

const hrefFor = (id) => `/dashboard/sites/new?customer=${encodeURIComponent(id)}`

// Who the site is for: recent site customers as chips, anyone else by search.
// The choice lives in the URL (?customer=<id>).
export default function CustomerChoice({ customers, selectedId }) {
  const router = useRouter()
  return (
    <div>
      <p className="section-title mb-2.5">Customer</p>
      {customers.length > 0 && (
        <div className="chips mb-2.5">
          {customers.map(c => (
            <Link key={c.id} href={hrefFor(c.id)} replace scroll={false} className={`chip ${c.id === selectedId ? 'chip-on' : ''}`} aria-current={c.id === selectedId ? 'true' : undefined}>
              {c.name}
            </Link>
          ))}
        </div>
      )}
      <CustomerSearch onSelectCustomer={(c) => router.replace(hrefFor(c.id), { scroll: false })} />
    </div>
  )
}
