'use client'

import { useState, useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import CustomerSearch from './customer-search'
import SitesList from './sites-list'
import { useCan } from '@/components/permissions-context'
import { getRecentSiteCustomers } from '@/app/actions/sites'
import { getCustomer } from '@/app/actions/customers'
import { formatDate } from '@/lib/utils'
import Link from 'next/link'
import { Plus, ChevronRight } from 'lucide-react'
import ScreenHeader from '@/components/ui/screen-header'
import SearchButton from '@/components/ui/phone-search'
import { headerBtn } from './ui'
import { paneRow, paneRowOn, paneRowOff } from './site-pane'

export default function SitesPage() {
  // The chosen customer lives in the URL (?customer=<id>), so Back from one of
  // their sites — browser Back or "Back to sites" — returns to their site list
  // instead of the empty search.
  const customerParam = useSearchParams().get('customer')
  const can = useCan()
  const [picked, setPicked] = useState(null)
  const selectedCustomer = customerParam && picked?.id === customerParam ? picked : null

  // Coming back with ?customer=… (or Back/Forward between customers): load them
  useEffect(() => {
    if (!customerParam || picked?.id === customerParam) return
    let cancelled = false
    getCustomer(customerParam).then(c => { if (!cancelled && c?.id) setPicked(c) })
    return () => { cancelled = true }
  }, [customerParam, picked?.id])

  function setSelectedCustomer(customer) {
    setPicked(customer)
    // Replace, not push: Back from this page still leaves Sites, as before
    window.history.replaceState(null, '', `/dashboard/sites?customer=${encodeURIComponent(customer.id)}`)
  }
  // Customers with the latest site activity — shown instead of a blank page
  const [recentCustomers, setRecentCustomers] = useState(null)

  useEffect(() => {
    getRecentSiteCustomers().then(data => setRecentCustomers(Array.isArray(data) ? data : []))
  }, [])

  const newSiteHref = selectedCustomer ? `/dashboard/sites/new?customer=${selectedCustomer.id}` : '/dashboard/sites/new'

  return (
    <div>
      <div className="md:hidden">
        <ScreenHeader back={selectedCustomer ? '/dashboard/sites' : '/dashboard/sell'} title="Sites">
          <SearchButton />
          {can('sites.create') && (
            <Link href={newSiteHref} className={headerBtn}>
              <Plus size={20} />
              Site
            </Link>
          )}
        </ScreenHeader>
      </div>
      <div className="hidden md:block">
        <ScreenHeader title="Sites" sub="Laminates chosen for each customer, room by room">
          {can('sites.create') && (
            <Link href={newSiteHref} className="btn btn-secondary">
              <Plus size={20} />
              New site
            </Link>
          )}
        </ScreenHeader>
      </div>

      <div className="flex flex-col gap-4 md:grid md:grid-cols-[minmax(260px,1fr)_minmax(0,2.2fr)] md:gap-[18px] md:items-start">
        <div className="flex flex-col gap-4 md:gap-2 md:rounded-2xl md:bg-white md:border md:border-neutral-200 md:px-5 md:pt-4 md:pb-3 dark:md:bg-neutral-900 dark:md:border-neutral-800">
          <CustomerSearch key={customerParam ? 'customer' : 'all'} onSelectCustomer={setSelectedCustomer} />

          <div className={selectedCustomer ? 'hidden md:block' : ''}>
            {recentCustomers === null ? (
              <div className="list-card md:border-0 md:px-0" aria-hidden="true">
                {[...Array(5)].map((_, i) => (
                  <div key={i} className="row">
                    <div className="h-5 w-2/3 rounded bg-neutral-100 dark:bg-white/5 animate-pulse" />
                  </div>
                ))}
              </div>
            ) : recentCustomers.length === 0 ? (
              <p className="muted py-6">No sites yet. Search a customer above to add their first site.</p>
            ) : (
              <>
                {/* Phone: a heading per customer, their latest site under it */}
                <div className="flex flex-col gap-4 md:hidden">
                  {recentCustomers.map(({ customer, latestSite, lastActivity }) => (
                    <section key={customer.id} className="flex flex-col gap-2.5">
                      <h2 className="section-title break-words">{customer.name}</h2>
                      <div className="list-card">
                        <button
                          type="button"
                          onClick={() => setSelectedCustomer(customer)}
                          aria-label={`Sites of ${customer.name}`}
                          className="row w-full text-left"
                        >
                          <span className="flex-1 min-w-0 flex flex-col gap-px">
                            <span className="row-title">{latestSite.flat_number || latestSite.address}</span>
                            <span className="row-sub break-words">
                              {[latestSite.flat_number && latestSite.address, formatDate(lastActivity)].filter(Boolean).join(', ')}
                            </span>
                          </span>
                          <ChevronRight size={20} className="shrink-0 text-neutral-600 dark:text-neutral-400" />
                        </button>
                      </div>
                    </section>
                  ))}
                </div>

                {/* Computer: the list beside the sites */}
                <div className="hidden md:flex flex-col gap-0.5 -mx-2.5">
                  {recentCustomers.map(({ customer, latestSite, lastActivity }) => (
                    <button
                      key={customer.id}
                      type="button"
                      onClick={() => setSelectedCustomer(customer)}
                      aria-pressed={selectedCustomer?.id === customer.id}
                      className={`${paneRow} ${selectedCustomer?.id === customer.id ? paneRowOn : paneRowOff}`}
                    >
                      <span className="font-semibold break-words">{customer.name}</span>
                      <span className="row-sub break-words">
                        {[latestSite.flat_number || latestSite.address, formatDate(lastActivity)].filter(Boolean).join(', ')}
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        {selectedCustomer ? (
          <SitesList customerId={selectedCustomer.id} customer={selectedCustomer} />
        ) : (
          <p className="muted hidden md:block py-4">Choose a customer to see their sites.</p>
        )}
      </div>
    </div>
  )
}
