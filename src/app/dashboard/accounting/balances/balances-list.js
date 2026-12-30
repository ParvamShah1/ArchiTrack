'use client'

import { useState } from 'react'
import Link from 'next/link'

const rupees = (n) => `₹${Math.abs(n).toLocaleString('en-IN')}`

export default function BalancesList({ rows, picking, supplier = false }) {
  const party = supplier ? 'supplier' : 'customer'
  const [search, setSearch] = useState('')
  const words = search.toLowerCase().trim()
  const shown = rows.filter(r => `${r.name} ${r.firm_name || ''}`.toLowerCase().includes(words))
  const sum = (test) => rows.reduce((s, r) => s + (test(Number(r.balance)) ? Math.abs(Number(r.balance)) : 0), 0)

  return (
    <>
      {!picking && (
        <div className="grid grid-cols-2 gap-3 mb-6 max-w-xl">
          <div className="border border-neutral-200 dark:border-neutral-800 rounded-xl p-4">
            <p className="text-sm text-neutral-600 dark:text-neutral-400">{supplier ? 'To pay' : 'To receive'}</p>
            <p className="text-xl sm:text-2xl font-bold tabular-nums">{rupees(sum(b => b > 0))}</p>
          </div>
          <div className="border border-neutral-200 dark:border-neutral-800 rounded-xl p-4">
            <p className="text-sm text-neutral-600 dark:text-neutral-400">{supplier ? 'Advances paid' : 'Advances held'}</p>
            <p className="text-xl sm:text-2xl font-bold tabular-nums">{rupees(sum(b => b < 0))}</p>
          </div>
        </div>
      )}
      <input
        type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder={`Search ${party}s`} aria-label={`Search ${party}s`}
        className="w-full max-w-xl px-4 py-3 mb-4 text-base border border-neutral-300 dark:border-neutral-700 rounded-xl bg-white dark:bg-neutral-900"
      />
      {shown.length === 0 ? (
        <p className="py-8 text-neutral-600 dark:text-neutral-400">
          {rows.length === 0 ? (supplier
            ? 'No GST suppliers yet. Tick "Use this supplier for Accounting (GST)" in Edit Creditor.'
            : 'No GST customers yet. Tick "Use this customer for Accounting (GST)" in Edit customer.') : `No ${party} matches.`}
        </p>
      ) : (
        <ul className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl divide-y divide-neutral-200 dark:divide-neutral-800">
          {shown.map(r => {
            const balance = Number(r.balance)
            return (
              <li key={r.customer_id || r.creditor_id}>
                <Link href={`/dashboard/${supplier ? `creditors/${r.creditor_id}` : `customers/${r.customer_id}`}/payments?book=accounting${picking ? '&record=1' : ''}`}
                  className="flex items-center justify-between gap-3 px-4 sm:px-6 py-4 hover:text-brand">
                  <span className="min-w-0">
                    <span className="block font-medium truncate">{r.name}</span>
                    {r.firm_name && r.firm_name !== r.name && <span className="block text-sm text-neutral-600 dark:text-neutral-400 truncate">{r.firm_name}</span>}
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-semibold tabular-nums">{rupees(balance)}</span>
                    <span className="block text-sm text-neutral-600 dark:text-neutral-400">{balance > 0 ? (supplier ? 'To pay' : 'Due') : balance < 0 ? 'Advance' : 'Settled'}</span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
