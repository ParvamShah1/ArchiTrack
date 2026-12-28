'use client'

import { useState } from 'react'
import Link from 'next/link'
import { formatDate } from '@/lib/utils'
import { inr } from '../periods'
import Chips from './chips'

const SORTS = [
  { key: 'amount', label: 'Highest first' },
  { key: 'name', label: 'A to Z' },
]

// Customers owing through this salesperson. `rows` arrive largest first.
export default function PendingList({ rows }) {
  const [sort, setSort] = useState('amount')
  const shown = sort === 'name'
    ? [...rows].sort((a, b) => (a.customer_name || '').trim().localeCompare((b.customer_name || '').trim(), undefined, { sensitivity: 'base', numeric: true }))
    : rows

  return (
    <>
      {rows.length > 1 && <Chips label="Sort pending payments" options={SORTS} value={sort} onChange={setSort} />}
      <ul className="divide-y divide-neutral-200 dark:divide-white/5">
        {shown.map(r => (
          <li key={r.customer_id}>
            <Link href={`/dashboard/customers/${r.customer_id}/payments`}
              className="flex items-center gap-3 px-5 py-3 text-sm hover:bg-neutral-50 dark:hover:bg-white/5">
              <span className="flex-1 min-w-0">
                <span className="block font-medium truncate text-neutral-800 dark:text-neutral-200">{r.customer_name}</span>
                <span className="block text-xs text-neutral-500 mt-0.5">
                  {r.unpaid_challans} unpaid {r.unpaid_challans === 1 ? 'challan' : 'challans'}{r.oldest_unpaid ? ` · oldest ${formatDate(r.oldest_unpaid)}` : ''}
                </span>
              </span>
              <span className="font-semibold tabular-nums">{inr(r.pending)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
