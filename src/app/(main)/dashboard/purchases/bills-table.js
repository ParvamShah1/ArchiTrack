'use client'

import Link from 'next/link'
import { Edit } from 'lucide-react'
import { useOpenBeside } from '@/components/purchases/open-row'
import { ROW_ON, rupees, shortDate } from '@/components/purchases/ui'
import DeletePurchaseButton from './delete-purchase-button'

/** Computer: the bills as a table, with the picked bill beside it when there is room. */
export default function BillsTable({ purchases, canEdit, canDelete, selectedId, panel }) {
  const { openId, isOpening, open } = useOpenBeside(selectedId)
  // The panel holds the actions, so their column goes when it shows
  const actions = panel ? 'lg:hidden' : ''

  return (
    <div className={`hidden md:grid items-start gap-[18px] ${panel ? 'lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]' : ''}`}>
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>Bill</th>
                <th>Creditor</th>
                <th>Date</th>
                <th className="num">Subtotal</th>
                <th className="num">Total</th>
                <th className={`num ${actions}`}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {purchases.map(p => (
                <tr
                  key={p.id}
                  onClick={panel ? (e) => { if (!e.target.closest('a, button')) open(p.id) } : undefined}
                  className={panel ? `lg:cursor-pointer ${openId === p.id ? ROW_ON : ''}` : ''}
                >
                  <td className="font-semibold whitespace-nowrap">
                    <Link href={`/dashboard/purchases/${p.id}`} className="hover:underline underline-offset-[3px]">{p.purchase_number || '—'}</Link>
                  </td>
                  <td>
                    <button type="button" onClick={() => open(p.id)} className={`text-left ${panel ? '' : 'cursor-default'}`}>{p.creditor?.name || '—'}</button>
                    {p.rates_pending && <span className="ml-2 status-warn">Rates pending</span>}
                  </td>
                  <td className="whitespace-nowrap">{shortDate(p.date)}</td>
                  <td className="num muted">{rupees(p.subtotal)}</td>
                  <td className="num font-semibold">{rupees(p.total_amount)}</td>
                  <td className={actions}>
                    <div className="flex justify-end items-center gap-1">
                      <Link href={`/dashboard/purchases/${p.id}`} className="btn btn-ghost btn-sm">View</Link>
                      {canEdit && (
                        <Link href={`/dashboard/purchases/${p.id}/edit`} aria-label={`Edit purchase ${p.purchase_number || ''}`.trim()} title="Edit purchase" className="btn-icon-plain">
                          <Edit size={18} />
                        </Link>
                      )}
                      {canDelete && (
                        <DeletePurchaseButton
                          purchaseId={p.id}
                          purchaseNumber={p.purchase_number}
                          creditorName={p.creditor?.name}
                          date={shortDate(p.date)}
                        />
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {panel && <section className={`card hidden lg:block lg:sticky lg:top-[142px] lg:max-h-[calc(100vh-160px)] lg:overflow-y-auto transition-opacity ${isOpening ? 'opacity-50' : ''}`}>{panel}</section>}
    </div>
  )
}
