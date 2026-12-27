'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Plus, Trash2 } from 'lucide-react'
import { formatDate } from '@/lib/utils'
import { textBtn } from '../../action-styles'
import { dueText } from '../../figure'
import { paymentReference, useDeletePayment } from './payment-history'

const money = (n) => `₹${(parseFloat(n) || 0).toLocaleString('en-IN')}`
const nameLink = 'font-semibold underline underline-offset-[3px]'

/**
 * Computer: this customer's payments, challans and sites, one table at a time.
 * `sites` is null when the member may not see sites; `siteNames` maps a site id
 * to its name; `showSigned` adds the signed copy column.
 */
export default function LedgerTabs({ customerId, customerName, payments, challans, sites, siteNames, showSigned, canDelete, addSiteHref }) {
  const [tab, setTab] = useState('Payments')
  const { deletingId, askDelete, dialog } = useDeletePayment(customerName)
  const tabs = ['Payments', 'Challans', ...(sites ? ['Sites'] : [])]

  return (
    <section className="hidden md:flex flex-col gap-[18px]">
      <div className="tabs !gap-x-7" role="tablist" aria-label="Ledger">
        {tabs.map(t => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className="tab">{t}</button>
        ))}
      </div>

      {tab === 'Payments' && (
        <Table empty={payments.length === 0 && 'No payments in this period.'}>
          <thead>
            <tr>
              <th>Date</th>
              <th className="num">Amount</th>
              <th>Paid by</th>
              <th>For</th>
              <th>Notes</th>
              {canDelete && <th className="num">Actions</th>}
            </tr>
          </thead>
          <tbody>
            {payments.map(p => (
              <tr key={p.id}>
                <td className="font-semibold whitespace-nowrap">{formatDate(p.payment_date)}</td>
                <td className="num whitespace-nowrap status-ok">{money(p.amount)}</td>
                <td className="whitespace-nowrap">{p.payment_method}</td>
                <td>{(paymentReference(p) || 'On account').replace(/^Against c/, 'C').replace(/^Against s/, 'S')}</td>
                <td className="muted break-words">{p.notes}</td>
                {canDelete && (
                  <td className="num !py-1.5">
                    <button
                      type="button"
                      onClick={() => askDelete(p)}
                      disabled={deletingId === p.id}
                      aria-label={`Delete payment of ${money(p.amount)} on ${formatDate(p.payment_date)}`}
                      className={`${textBtn} ${dueText} -mr-2.5`}
                    >
                      <Trash2 size={17} />
                      Delete
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </Table>
      )}

      {tab === 'Challans' && (
        <Table empty={challans.length === 0 && 'No challans in this period.'}>
          <thead>
            <tr>
              <th>Challan</th>
              <th>Date</th>
              <th>Site</th>
              {showSigned && <th>Signed copy</th>}
              <th className="num">Total</th>
            </tr>
          </thead>
          <tbody>
            {challans.map(c => (
              <tr key={c.id}>
                <td>
                  <Link prefetch={false} href={`/dashboard/challans/${c.id}?from=/dashboard/customers/${customerId}/payments`} className={nameLink}>
                    {c.challan_number}
                  </Link>
                </td>
                <td className="whitespace-nowrap">{formatDate(c.date)}</td>
                <td>{siteNames[c.site_id] || ''}</td>
                {showSigned && <td className={c.signed_copy_received ? '' : 'status-warn'}>{c.signed_copy_received ? 'Signed' : 'Not signed'}</td>}
                <td className="num font-semibold whitespace-nowrap">{money(c.total_amount)}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}

      {tab === 'Sites' && sites && (
        <>
          <Table empty={sites.length === 0 && 'No sites for this customer.'}>
            <thead>
              <tr>
                <th>Site</th>
                <th>Laminates</th>
                <th>Salesperson</th>
              </tr>
            </thead>
            <tbody>
              {sites.map(s => (
                <tr key={s.id}>
                  <td><Link href={`/dashboard/sites/${s.id}`} prefetch={false} className={nameLink}>{siteNames[s.id]}</Link></td>
                  <td>{s.laminate_entries?.[0]?.count ?? 0}</td>
                  <td>{s.salesperson || ''}</td>
                </tr>
              ))}
            </tbody>
          </Table>
          {addSiteHref && (
            <Link href={addSiteHref} className="btn btn-secondary self-start">
              <Plus size={20} />
              Add a site
            </Link>
          )}
        </>
      )}
      {dialog}
    </section>
  )
}

function Table({ empty, children }) {
  return (
    <div className="card overflow-hidden">
      {empty ? <p className="muted p-6 text-center">{empty}</p> : (
        <div className="overflow-x-auto"><table className="tbl">{children}</table></div>
      )}
    </div>
  )
}
