'use client'

import Link from 'next/link'
import { Trash2 } from 'lucide-react'
import { shortDate } from '@/app/dashboard/challans/challan-figures'
import { paymentReference, useDeletePayment } from './payment-history'

const money = (n) => `₹${(parseFloat(n) || 0).toLocaleString('en-IN')}`

/** Computer: challans and payments in one table, newest first. */
export default function LedgerTable({ challans, payments, customerId, canDelete }) {
  const { deletingId, handleDelete } = useDeletePayment()
  const entries = [
    ...challans.map(c => ({ key: `c${c.id}`, date: c.date, challan: c })),
    ...payments.map(p => ({ key: `p${p.id}`, date: p.payment_date, payment: p })),
  ].sort((a, b) => String(b.date).localeCompare(String(a.date)))

  return (
    <section className="card overflow-hidden hidden md:block">
      <h2 className="px-5 min-h-[56px] flex items-center text-[17px] font-semibold">Challans and payments</h2>
      {entries.length === 0 ? (
        <p className="muted px-5 pb-5">No challans or payments in this period.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>Entry</th>
                <th>Date</th>
                <th className="num">Amount</th>
                {canDelete && <th className="!pl-0 w-px"><span className="sr-only">Actions</span></th>}
              </tr>
            </thead>
            <tbody>
              {entries.map(({ key, date, challan, payment }) => (
                <tr key={key}>
                  <td>
                    {challan ? (
                      <Link
                        prefetch={false}
                        href={`/dashboard/challans/${challan.id}?from=/dashboard/customers/${customerId}/payments`}
                        className="font-semibold hover:underline underline-offset-[3px]"
                      >
                        Challan {challan.challan_number}
                      </Link>
                    ) : (
                      <>
                        <span className="font-semibold">Payment, {payment.payment_method}</span>
                        <span className="block row-sub break-words">
                          {[paymentReference(payment) || 'On account', payment.notes].filter(Boolean).join('. ')}
                        </span>
                      </>
                    )}
                  </td>
                  <td className="whitespace-nowrap">{shortDate(date)}</td>
                  <td className="num whitespace-nowrap">
                    {challan
                      ? <span className="font-semibold">{money(challan.total_amount)}</span>
                      : <span className="status-ok">− {money(payment.amount)}</span>}
                  </td>
                  {canDelete && (
                    <td className="num !py-1 !pl-0 w-px">
                      {payment && (
                        <button
                          type="button"
                          onClick={() => handleDelete(payment.id)}
                          disabled={deletingId === payment.id}
                          className="btn-icon-plain text-red-700 dark:text-red-400"
                          aria-label="Delete payment"
                        >
                          <Trash2 size={20} />
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
