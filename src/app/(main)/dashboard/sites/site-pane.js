'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import CustomerSearch from './customer-search'

export const paneRow = 'flex flex-col justify-center min-h-[62px] max-md:min-h-[54px] px-3 py-2 rounded-[14px] max-md:rounded-[12px] text-left transition-colors'
export const paneRowOn = 'bg-[color-mix(in_srgb,var(--color-brand)_40%,#FAF7FE)] dark:bg-[color-mix(in_srgb,var(--color-brand)_18%,transparent)]'
export const paneRowOff = 'hover:bg-neutral-50 dark:hover:bg-white/5'

// Computer: the list beside an open site. Search finds a customer; below it,
// this customer's sites.
export default function SitePane({ sites, customer, currentId }) {
  const router = useRouter()
  const customerHref = `/dashboard/sites?customer=${encodeURIComponent(customer.id)}`
  return (
    <aside className="hidden md:block card px-5 pt-4 pb-3">
      <CustomerSearch onSelectCustomer={(c) => router.push(`/dashboard/sites?customer=${encodeURIComponent(c.id)}`)} />
      <nav aria-label={`Sites of ${customer.name}`} className="mt-2 -mx-2.5 flex flex-col gap-0.5">
        {sites.map(s => (
          <Link
            key={s.id}
            href={`/dashboard/sites/${s.id}`}
            aria-current={s.id === currentId ? 'page' : undefined}
            className={`${paneRow} ${s.id === currentId ? paneRowOn : paneRowOff}`}
          >
            <span className="font-semibold break-words">{s.flat_number || s.address}</span>
            <span className="row-sub break-words">{customer.name}</span>
          </Link>
        ))}
      </nav>
      <Link href={customerHref} className="link inline-flex items-center min-h-[44px] mt-1">All sites of this customer</Link>
    </aside>
  )
}
