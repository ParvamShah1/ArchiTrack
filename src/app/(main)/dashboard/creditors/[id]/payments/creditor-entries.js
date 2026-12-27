'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { deleteCreditorPayment } from '@/app/actions/creditor-payments'
import { rupees, shortDate } from '@/components/purchases/ui'

/**
 * A creditor's purchases and payments: two lists on a phone, one table by
 * date on a computer.
 */
export default function CreditorEntries({ purchases, payments, canDelete = true }) {
  const router = useRouter()
  const [deletingId, setDeletingId] = useState(null)

  async function handleDelete(paymentId) {
    if (!confirm('Delete this payment? This cannot be undone.')) return
    setDeletingId(paymentId)
    const result = await deleteCreditorPayment(paymentId)
    setDeletingId(null)
    if (result.error) alert(`Error: ${result.error}`)
    else router.refresh()
  }

  const deleteButton = (p, className = '') => canDelete && (
    <button
      type="button"
      onClick={() => handleDelete(p.id)}
      disabled={deletingId === p.id}
      aria-label={`Delete payment of ${rupees(p.amount)}`}
      className={`min-h-[32px] text-[15px] max-md:text-[13px] font-semibold hover:underline underline-offset-[3px] text-[#B42318] dark:text-red-400 disabled:opacity-50 ${className}`}
    >
      {deletingId === p.id ? 'Deleting…' : 'Delete'}
    </button>
  )

  const entries = [
    ...purchases.map(p => ({ key: `b${p.id}`, bill: p, date: p.date, made: p.created_at })),
    ...payments.map(p => ({ key: `p${p.id}`, payment: p, date: p.payment_date, made: p.created_at })),
  ].sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.made).localeCompare(String(a.made)))

  return (
    <>
      <div className="flex flex-col gap-4 md:hidden">
        <section className="flex flex-col gap-2.5">
          <h2 className="section-title">Purchases</h2>
          {purchases.length === 0 ? (
            <p className="muted">No purchases recorded for this creditor.</p>
          ) : (
            <div className="list-card">
              {purchases.map(p => (
                <Link key={p.id} href={`/dashboard/purchases/${p.id}`} className="row">
                  <span className="flex-1 min-w-0 flex flex-col gap-px">
                    <span className="row-title">{p.purchase_number || 'Purchase bill'}</span>
                    <span className="row-sub">{shortDate(p.date)}</span>
                  </span>
                  <span className="shrink-0 flex flex-col items-end text-right">
                    <span className="row-value">{rupees(p.total_amount)}</span>
                    {p.rates_pending && <span className="text-[15px] max-md:text-[13px] status-warn">Rates pending</span>}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="flex flex-col gap-2.5">
          <h2 className="section-title">Payments</h2>
          {payments.length === 0 ? (
            <p className="muted">No payments recorded yet.</p>
          ) : (
            <div className="list-card">
              {payments.map(p => (
                <div key={p.id} className="row">
                  <div className="flex-1 min-w-0 flex flex-col gap-px">
                    <span className="row-title">{p.payment_method}</span>
                    <span className="row-sub">{shortDate(p.payment_date)}</span>
                    {p.notes && <span className="row-sub break-words">{p.notes}</span>}
                  </div>
                  <span className="shrink-0 flex flex-col items-end text-right">
                    <span className="row-value">{rupees(p.amount)}</span>
                    {deleteButton(p, '-mb-1')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="card overflow-hidden hidden md:block">
        <h2 className="px-5 py-4 text-[17px] max-md:text-[15px] font-semibold">Purchase bills and payments</h2>
        {entries.length === 0 ? (
          <p className="muted px-5 pb-5">No purchases or payments recorded.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Entry</th>
                  <th>Date</th>
                  <th className="num">Amount</th>
                  {canDelete && payments.length > 0 && <th><span className="sr-only">Delete</span></th>}
                </tr>
              </thead>
              <tbody>
                {entries.map(({ key, bill, payment, date }) => (
                  <tr key={key}>
                    <td className="font-semibold">
                      {bill ? (
                        <Link href={`/dashboard/purchases/${bill.id}`} className="hover:underline underline-offset-[3px]">
                          {bill.purchase_number ? `Bill ${bill.purchase_number}` : 'Purchase bill'}
                        </Link>
                      ) : `Payment, ${payment.payment_method}`}
                      {bill?.rates_pending && <span className="ml-2 status-warn">Rates pending</span>}
                      {payment?.notes && <span className="block row-sub font-normal break-words">{payment.notes}</span>}
                    </td>
                    <td className="whitespace-nowrap">{shortDate(date)}</td>
                    <td className={`num font-semibold whitespace-nowrap ${payment ? 'text-[#3D6212] dark:text-[#8FD49B]' : ''}`}>
                      {payment ? `− ${rupees(payment.amount)}` : rupees(bill.total_amount)}
                    </td>
                    {canDelete && payments.length > 0 && <td className="num w-px">{payment && deleteButton(payment)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}
