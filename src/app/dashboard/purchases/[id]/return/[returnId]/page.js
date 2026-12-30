import { getPurchase } from '@/app/actions/purchases'
import { getTenant } from '@/lib/tenant'
import { formatDate, resolveLetterhead } from '@/lib/utils'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { notFound } from 'next/navigation'
import PrintButton from './print-button'
import '../../print-styles.css'

const qty = (n) => (Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 3 })
const rupees = (n) => `₹${(Number(n) || 0).toFixed(2)}`
const cell = 'border border-neutral-300 dark:border-neutral-700 px-2 py-1.5'

// The paper that goes with goods sent back, for the supplier to sign
export default async function PurchaseReturnNotePage({ params }) {
  const { id, returnId } = await params
  const [purchase, tenant] = await Promise.all([getPurchase(id), getTenant()])
  const ret = purchase?.returns.find(r => r.id === returnId)
  if (!ret) notFound()
  const { businessName, address, phone, gstin } = resolveLetterhead(tenant)
  const taxes = [['CGST', purchase.cgst_percentage, ret.cgst_amount], ['SGST', purchase.sgst_percentage, ret.sgst_amount]]
    .filter(([, , amount]) => Number(amount) > 0)

  return (
    <div>
      <div className="mb-6 print-hidden">
        <Link href={`/dashboard/purchases/${id}`} className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4">
          <ArrowLeft size={20} /> Back to Purchase
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">Return {ret.return_number}</h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1 mb-4">{purchase.creditor?.name}</p>
        <PrintButton />
      </div>

      <div className="overflow-x-auto print:overflow-visible">
        <div className="print-purchase w-max min-w-full bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-6">
          <div className="min-w-[130mm] max-w-[140mm] mx-auto flex flex-col min-h-[180mm] text-xs">
            <div className="text-center mb-4">
              <h2 className="text-lg font-bold">{businessName}</h2>
              {address && <p className="text-[9px] leading-tight">{address}</p>}
              {phone && <p className="text-[9px]">Tel.: {phone}</p>}
              {gstin && <p className="text-[9px]">GSTIN: {gstin}</p>}
            </div>
            <h3 className="text-sm font-bold text-center mb-4">PURCHASE RETURN</h3>
            <div className="flex justify-between mb-3">
              <p>No. <b>{ret.return_number}</b></p>
              <p>Date <b>{formatDate(ret.return_date)}</b></p>
            </div>
            <div className="mb-4 space-y-1">
              <p>To <b>{purchase.creditor?.name}</b></p>
              {purchase.creditor?.phone && <p>Phone: <b>{purchase.creditor.phone}</b></p>}
              <p>Against purchase {purchase.purchase_number && <b>{purchase.purchase_number} </b>}dated <b>{formatDate(purchase.date)}</b></p>
            </div>
            <table className="w-full border-collapse text-[11px] mb-3">
              <thead>
                <tr>
                  <th className={`${cell} text-left`}>Description</th>
                  <th className={`${cell} text-center w-[15mm]`}>Qty</th>
                  <th className={`${cell} text-right w-[22mm]`}>Rate</th>
                  <th className={`${cell} text-right w-[25mm]`}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {ret.items.map(it => (
                  <tr key={it.id}>
                    <td className={`${cell} break-words`}>{it.description}</td>
                    <td className={`${cell} text-center`}>{qty(it.quantity)}</td>
                    <td className={`${cell} text-right`}>{Number(it.rate) > 0 && rupees(it.rate)}</td>
                    <td className={`${cell} text-right`}>{Number(it.amount) > 0 && rupees(it.amount)}</td>
                  </tr>
                ))}
                {taxes.map(([label, pct, amount]) => (
                  <tr key={label}>
                    <td colSpan={3} className={`${cell} text-right`}>{label} ({Number(pct)}%)</td>
                    <td className={`${cell} text-right`}>{rupees(amount)}</td>
                  </tr>
                ))}
                {Number(ret.total_amount) > 0 && (
                  <tr className="font-bold">
                    <td colSpan={3} className={`${cell} text-right`}>Total</td>
                    <td className={`${cell} text-right`}>{rupees(ret.total_amount)}</td>
                  </tr>
                )}
              </tbody>
            </table>
            {ret.reason && <p><b>Reason:</b> {ret.reason}</p>}
            <div className="mt-auto pt-16 flex justify-between text-[9px] text-center">
              <p className="border-t border-black dark:border-neutral-400 w-40 pt-1">Goods received by supplier</p>
              <p className="border-t border-black dark:border-neutral-400 w-40 pt-1">For {businessName}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
