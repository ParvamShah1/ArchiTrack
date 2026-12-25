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

  return (
    <div>
      <ScreenHeader title="Sites">
        {selectedCustomer && can('sites.create') && (
          <Link href={`/dashboard/sites/new?customer=${selectedCustomer.id}`} className="btn btn-primary">
            <Plus size={20} />
            Site
          </Link>
        )}
      </ScreenHeader>

      {/* Customer search */}
      <div className="mb-5">
        <CustomerSearch onSelectCustomer={setSelectedCustomer} />
      </div>

      {selectedCustomer ? (
        <section>
          <div className="mb-3">
            <h2 className="text-[19px] font-semibold leading-tight break-words">{selectedCustomer.name}</h2>
            <p className="page-sub break-words">
              {[selectedCustomer.phone, selectedCustomer.email].filter(Boolean).join(', ')}
            </p>
          </div>
          <SitesList customerId={selectedCustomer.id} />
        </section>
      ) : (
        <section className="flex flex-col gap-2.5">
          <h2 className="section-title">Recently updated</h2>

          {recentCustomers === null ? (
            <div className="list-card" aria-hidden="true">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="row">
                  <div className="h-5 w-2/3 rounded bg-neutral-100 dark:bg-white/5 animate-pulse" />
                </div>
              ))}
            </div>
          ) : recentCustomers.length === 0 ? (
            <p className="muted py-6">No sites yet. Search a customer above to add their first site.</p>
          ) : (
            <div className="list-card">
              {recentCustomers.map(({ customer, latestSite, lastActivity }) => (
                <button
                  key={customer.id}
                  type="button"
                  onClick={() => setSelectedCustomer(customer)}
                  className="row w-full text-left -mx-1 px-1 rounded-lg hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors"
                >
                  <span className="flex-1 min-w-0 flex flex-col gap-px">
                    <span className="row-title">{customer.name}</span>
                    <span className="row-sub break-words">
                      {latestSite.flat_number ? `${latestSite.flat_number}, ` : ''}{latestSite.address}
                    </span>
                  </span>
                  <span className="row-sub shrink-0 tabular-nums">{formatDate(lastActivity)}</span>
                  <ChevronRight size={20} className="shrink-0 text-neutral-600 dark:text-neutral-400" />
                </button>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
