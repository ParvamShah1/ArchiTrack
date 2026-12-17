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
import { Plus, User, ChevronRight } from 'lucide-react'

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
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-brand">Site Details</h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1">Search customer and manage their sites</p>
      </div>

      {/* Customer Search */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 mb-6">
        <label className="block text-sm font-medium mb-3">
          Search Customer
        </label>
        <CustomerSearch onSelectCustomer={setSelectedCustomer} />
      </div>

      {/* Selected Customer Info */}
      {selectedCustomer && (
        <div className="bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 mb-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 bg-brand text-brand-contrast rounded-xl flex items-center justify-center flex-shrink-0">
                <User size={24} />
              </div>
              <div className="overflow-hidden">
                <h2 className="text-xl font-bold text-neutral-900 dark:text-neutral-100 truncate">{selectedCustomer.name}</h2>
                <p className="text-neutral-600 dark:text-neutral-400">{selectedCustomer.phone}</p>
                {selectedCustomer.email && (
                  <p className="text-neutral-500 dark:text-neutral-400 text-sm truncate">{selectedCustomer.email}</p>
                )}
              </div>
            </div>

            {can('sites.create') && (
            <Link
              href={`/dashboard/sites/new?customer=${selectedCustomer.id}`}
              className="flex items-center justify-center gap-2 bg-brand text-brand-contrast px-5 py-2.5 rounded-xl font-medium hover:bg-brand-dark transition-colors w-full sm:w-auto"
            >
              <Plus size={20} />
              Add Site
            </Link>
            )}
          </div>
        </div>
      )}

      {/* Sites List */}
      {selectedCustomer ? (
        <SitesList customerId={selectedCustomer.id} />
      ) : (
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-neutral-200 dark:border-neutral-800">
            <h2 className="font-semibold text-neutral-900 dark:text-neutral-100">Recent Site Activity</h2>
            <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-0.5">Customers with the most recently added or updated sites</p>
          </div>

          {recentCustomers === null ? (
            <div className="p-4 space-y-3">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="h-14 rounded-xl bg-neutral-100 dark:bg-white/5 animate-pulse" />
              ))}
            </div>
          ) : recentCustomers.length === 0 ? (
            <p className="p-12 text-center text-neutral-600 dark:text-neutral-400">
              No sites yet. Search a customer above to add their first site.
            </p>
          ) : (
            <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {recentCustomers.map(({ customer, latestSite, lastActivity }) => (
                <button
                  key={customer.id}
                  onClick={() => setSelectedCustomer(customer)}
                  className="w-full flex items-center gap-3 px-4 sm:px-6 py-3.5 text-left hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors"
                >
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-neutral-900 dark:text-neutral-100 truncate">{customer.name}</p>
                    <p className="text-sm text-neutral-500 dark:text-neutral-400 truncate">
                      {latestSite.flat_number ? `${latestSite.flat_number}, ` : ''}{latestSite.address}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span className="text-xs text-neutral-400 dark:text-neutral-500 hidden sm:inline">{formatDate(lastActivity)}</span>
                    <ChevronRight size={18} className="text-neutral-400 dark:text-neutral-500" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
