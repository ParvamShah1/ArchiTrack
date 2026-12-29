'use client'

import { useState } from 'react'
import Link from 'next/link'
import { formatDate, formatPhone } from '@/lib/utils'
import { inr } from '../periods'
import Chips from './chips'

// This salesperson's quotations in the period, to follow up the ones that
// haven't become a challan. Each opens the quotation.
export default function QuotationList({ quotations }) {
  const [show, setShow] = useState('all')
  const converted = quotations.filter(q => q.converted_to_challan_id)
  const open = quotations.filter(q => !q.converted_to_challan_id)
  const shown = show === 'open' ? open : show === 'converted' ? converted : quotations

  return (
    <section id="quotations" className="rounded-2xl border border-neutral-200 dark:border-white/5 bg-white dark:bg-[#1a1a1d] overflow-hidden mb-6 scroll-mt-20">
      <div className="px-5 py-4 border-b border-neutral-200 dark:border-white/5">
        <p className="text-sm font-semibold text-neutral-900 dark:text-white">Quotations in this period ({quotations.length}{quotations.length === 500 ? '+' : ''})</p>
        <p className="text-xs text-neutral-500 mt-0.5">Converted means a challan was made from it.</p>
      </div>
      {quotations.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-neutral-500">No quotations in this period.</p>
      ) : (
        <>
          <Chips
            label="Show quotations"
            options={[
              { key: 'all', label: `All (${quotations.length})` },
              { key: 'open', label: `Not converted (${open.length})` },
              { key: 'converted', label: `Converted (${converted.length})` },
            ]}
            value={show}
            onChange={setShow}
          />
          {shown.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-neutral-500">None in this period.</p>
          ) : (
            <ul className="divide-y divide-neutral-200 dark:divide-white/5">
              {shown.map(q => (
                <li key={q.id}>
                  <Link href={`/dashboard/quotations/${q.id}`}
                    className="flex items-center gap-3 px-5 py-3 text-sm hover:bg-neutral-50 dark:hover:bg-white/5">
                    <span className="flex-1 min-w-0">
                      <span className="block font-medium truncate text-neutral-800 dark:text-neutral-200">
                        <span className="text-neutral-500 font-normal tabular-nums">#{q.quotation_number}</span> {q.customer_name || 'Walk-in'}
                      </span>
                      <span className="block text-xs text-neutral-500 mt-0.5">
                        {formatDate(q.date)}{q.phone ? ` · ${formatPhone(q.phone)}` : ''}{q.salesperson_ids?.length > 1 ? ` · shared: ${q.salesperson}` : ''}
                      </span>
                    </span>
                    <span className="flex-shrink-0 text-right">
                      <span className="block font-medium tabular-nums">{inr(q.total_amount)}</span>
                      <span className={`block text-xs mt-0.5 ${q.converted_to_challan_id ? 'text-green-700 dark:text-green-400' : 'text-orange-700 dark:text-orange-400'}`}>
                        {q.converted_to_challan_id ? `Converted${q.challan?.challan_number ? ` · challan #${q.challan.challan_number}` : ''}` : 'Not converted'}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  )
}
