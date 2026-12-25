'use client'

import { useState } from 'react'
import { Printer } from 'lucide-react'
import { resolveLetterhead } from '@/lib/utils'

const date = (d) => new Date(d).toLocaleDateString('en-IN')
const qty = (n) => (Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })
const rupees = (n) => `₹${(Number(n) || 0).toFixed(2)}`
const cell = 'border border-neutral-300 dark:border-neutral-700 px-2 py-1.5'

/** Goods return note: same paper size and header as the challan it is against. */
export default function ReturnPrint({ challan, ret, tenant }) {
  const [hideRates, setHideRates] = useState(false)

  return (
    <div>
      <div className="mb-6 print-hidden">
        <div className="flex gap-3 mb-3 flex-wrap">
          <button
            onClick={() => window.print()}
            className="flex items-center gap-2 px-5 py-2.5 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium transition-colors"
          >
            <Printer size={20} />
            Print
          </button>
        </div>
        <label
          className={`inline-flex items-center gap-3 px-4 py-3 rounded-xl border-2 font-medium cursor-pointer select-none transition-colors ${
            hideRates
              ? 'border-brand bg-brand/10 text-neutral-900 dark:text-white'
              : 'border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 hover:border-brand/60'
          }`}
        >
          <input
            type="checkbox"
            checked={hideRates}
            onChange={(e) => setHideRates(e.target.checked)}
            className="w-5 h-5 accent-brand"
          />
          Blank Rates &amp; Amounts
        </label>
      </div>

      {/* Screen-only horizontal scroll so the fixed-width (mm) note never clips on phones */}
      <div className="overflow-x-auto print:overflow-visible">
        <ReturnTemplate challan={challan} ret={ret} tenant={tenant} hideRates={hideRates} />
      </div>
    </div>
  )
}

function ReturnTemplate({ challan, ret, tenant, hideRates }) {
  const { businessName, address, phone, gstin, logoUrl } = resolveLetterhead(tenant, challan.letterhead)
  const showHeader = challan.is_walkin
    ? tenant?.show_header_on_walkin_receipt !== false
    : tenant?.show_header_on_challan !== false
  const items = ret.challan_return_items || []
  const money = (text) => (hideRates ? '' : text)
  const taxes = [
    ['CGST', challan.cgst_percentage, ret.cgst_amount],
    ['SGST', challan.sgst_percentage, ret.sgst_amount],
    ['IGST', challan.igst_percentage, ret.igst_amount],
  ].filter(([, , amount]) => Number(amount) > 0)
  // The credit can be less than lines + tax when the challan had a lumpsum discount
  const beforeAdjust = (Number(ret.subtotal) || 0) + taxes.reduce((s, [, , a]) => s + Number(a), 0)
  const adjust = (Number(ret.total_amount) || 0) - beforeAdjust

  return (
    <div className="print-challan w-max min-w-full bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 mb-6 print:border-0 print:p-0 print:mb-0 print:rounded-none">
      <div className="min-w-[130mm] max-w-[140mm] mx-auto flex flex-col min-h-[188mm]">
        {showHeader && (
          <div className="text-center mb-4">
            {logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoUrl} alt="" crossOrigin="anonymous" className="mx-auto mb-2 max-h-[18mm] max-w-[40mm] object-contain" />
            )}
            <h1 className="text-lg font-bold text-red-800 dark:text-red-200 mb-1">{businessName}</h1>
            {address && <p className="text-[9px] text-neutral-600 dark:text-neutral-400 leading-tight">{address}</p>}
            {phone && <p className="text-[9px] text-neutral-600 dark:text-neutral-400">Tel.: {phone}</p>}
          </div>
        )}

        <h2 className="text-sm font-bold text-center mb-4">GOODS RETURN NOTE</h2>

        <div className="flex justify-between mb-3 text-xs">
          <div>
            <span className="font-normal">No.</span>{' '}
            <span className="font-bold">{ret.return_number}</span>
          </div>
          <div>
            <span className="font-normal">Date</span>{' '}
            <span className="font-bold">{date(ret.return_date)}</span>
          </div>
        </div>

        <div className="mb-4 text-xs">
          <span className="font-normal">M/s</span>{' '}
          <span className="font-bold">{challan.customer_name}</span>
          <div className="mt-1">
            <span className="font-normal">Against {challan.is_walkin ? 'Receipt' : 'Challan'} No.</span>{' '}
            <span className="font-bold">{challan.challan_number}</span>{' '}
            <span className="font-normal">dated</span>{' '}
            <span className="font-bold">{date(challan.date)}</span>
          </div>
          {challan.site_address && (
            <div className="mt-1">
              <span className="font-normal">Site:</span>{' '}
              <span className="font-bold">
                {challan.site_address_in_hindi && challan.site_address_hi ? challan.site_address_hi : challan.site_address}
              </span>
            </div>
          )}
          {(challan.phone || challan.additional_phone) && (
            <div className="mt-1">
              <span className="font-normal">Phone:</span>{' '}
              <span className="font-bold">{[challan.phone, challan.additional_phone].filter(Boolean).join(', ')}</span>
            </div>
          )}
        </div>

        <table className="w-full border-collapse text-[11px] mb-3">
          <thead>
            <tr>
              <th className={`${cell} text-left font-bold`}>Description</th>
              <th className={`${cell} text-center w-[15mm] font-bold`}>Qty</th>
              <th className={`${cell} text-right w-[22mm] font-bold`}>Rate</th>
              <th className={`${cell} text-right w-[25mm] font-bold`}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it, i) => (
              <tr key={it.id || i}>
                <td className={`${cell} break-words`}>{it.description}</td>
                <td className={`${cell} text-center`}>{qty(it.quantity)}</td>
                <td className={`${cell} text-right`}>{money(rupees(it.rate))}</td>
                <td className={`${cell} text-right`}>{money(rupees(it.amount))}</td>
              </tr>
            ))}
            {taxes.map(([label, pct, amount]) => (
              <tr key={label}>
                <td colSpan={3} className={`${cell} text-right`}>{label}{Number(pct) > 0 ? ` @ ${Number(pct)}%` : ''}</td>
                <td className={`${cell} text-right`}>{money(rupees(amount))}</td>
              </tr>
            ))}
            {Math.abs(adjust) >= 0.01 && (
              <tr>
                <td colSpan={3} className={`${cell} text-right`}>{adjust < -1 ? 'Discount share' : 'Round Off'}</td>
                <td className={`${cell} text-right`}>{money(`${adjust < 0 ? '−' : ''}₹${Math.abs(adjust).toFixed(2)}`)}</td>
              </tr>
            )}
            <tr className="font-bold">
              <td colSpan={3} className={`${cell} py-2 text-right`}>Total Credit</td>
              <td className={`${cell} py-2 text-right`}>{money(rupees(ret.total_amount))}</td>
            </tr>
          </tbody>
        </table>

        {ret.reason && (
          <p className="text-[10px] mb-3 whitespace-pre-wrap">
            <span className="font-semibold">Reason:</span> {ret.reason}
          </p>
        )}

        {/* Signatures sit at the bottom of the page */}
        <div className="mt-auto pt-6 flex justify-between items-end text-[10px]">
          <div>
            {showHeader && gstin && <p className="font-semibold mb-1">GSTIN No. {gstin}</p>}
            <div className="mt-12 inline-block text-center">
              <div className="border-t border-black dark:border-neutral-400 w-40"></div>
              <p className="mt-1 text-[9px]">Returned by (Customer Signature)</p>
            </div>
          </div>
          <div className="text-right">
            <p className="font-semibold">For {businessName}</p>
            <div className="mt-12 inline-block text-center">
              <div className="border-t border-black dark:border-neutral-400 w-40"></div>
              <p className="mt-1 text-[9px]">Goods Received by</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
