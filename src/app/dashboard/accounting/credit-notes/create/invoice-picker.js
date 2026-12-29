'use client'

import { useState } from 'react'
import Link from 'next/link'
import { formatDate } from '@/lib/utils'

export default function InvoicePicker({ invoices }) {
  const [search, setSearch] = useState('')
  const words = search.toLowerCase().trim()
  const shown = invoices.filter(i => `${i.invoice_number} ${i.buyer_name} ${i.buyer_firm_name || ''}`.toLowerCase().includes(words)).slice(0, 50)

  if (invoices.length === 0) return <p className="text-neutral-600 dark:text-neutral-400">There are no tax invoices to credit yet.</p>
  return (
    <>
      <input type="search" value={search} onChange={e => setSearch(e.target.value)}
        placeholder="Search by invoice number or customer" aria-label="Search invoices"
        className="w-full px-4 py-3 mb-4 text-base border border-neutral-300 dark:border-neutral-700 rounded-xl bg-white dark:bg-neutral-900" />
      {shown.length === 0 ? <p className="py-6 text-neutral-600 dark:text-neutral-400">No invoice matches.</p> : (
        <ul className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl divide-y divide-neutral-200 dark:divide-neutral-800">
          {shown.map(i => (
            <li key={i.id}>
              <Link href={`/dashboard/accounting/credit-notes/create?invoice=${i.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:text-brand">
                <span className="min-w-0">
                  <span className="block font-mono font-semibold">{i.invoice_number}</span>
                  <span className="block text-sm text-neutral-600 dark:text-neutral-400 truncate">{i.buyer_firm_name || i.buyer_name} · {formatDate(i.invoice_date)}</span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums">₹{Number(i.total_amount).toLocaleString('en-IN')}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
