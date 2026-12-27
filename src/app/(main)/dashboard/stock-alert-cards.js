import Link from 'next/link'
import { getStockAlerts } from '@/app/actions/stock-levels'
import { autoFillPurchaseOrders, getPendingDeliveries } from '@/app/actions/purchase-orders'
import { formatQty } from '@/lib/stock-levels'
import { poStatusText, poDate } from '@/lib/purchase-orders'

// Dashboard: "Out of stock" and "Low stock" cards (feature 'stock_alerts').
// Streamed from the dashboard page via <Suspense>.
const SHOWN = 6

export default async function StockAlertCards({ purchaseOrdersOn = false }) {
  if (purchaseOrdersOn) await autoFillPurchaseOrders()
  const [alerts, pending] = await Promise.all([
    getStockAlerts(),
    purchaseOrdersOn ? getPendingDeliveries() : null,
  ])
  if (!alerts && !pending) return null

  return (
    <>
    {alerts && <PhoneAlerts alerts={alerts} showPO={purchaseOrdersOn} />}
    <div className={`grid grid-cols-1 md:grid-cols-2 ${pending ? 'xl:grid-cols-3' : ''} gap-4`}>
      {alerts && <>
      <AlertCard
        title="Out of stock"
        tone="bad"
        items={alerts.out}
        tab="out"
        empty="Every tracked item has stock"
        showPO={purchaseOrdersOn}
      />
      <AlertCard
        title="Low stock"
        tone="warn"
        items={alerts.low}
        tab="low"
        empty="No tracked item is at or below its level"
        showPO={purchaseOrdersOn}
      />
      </>}
      {pending && <PendingCard orders={pending} />}
    </div>
    </>
  )
}

// Phone: one list, what has run out first
function PhoneAlerts({ alerts, showPO }) {
  const rows = [...alerts.out.map(a => ({ ...a, tone: 'status-bad' })), ...alerts.low.map(a => ({ ...a, tone: 'status-warn' }))]
  return (
    <section className="flex flex-col gap-2.5 md:hidden">
      <h2 className="section-title">Out of stock and low</h2>
      {rows.length === 0 ? (
        <p className="muted">No tracked item is out of stock or low</p>
      ) : (
        <div className="list-card">
          {rows.slice(0, SHOWN).map(a => (
            <div key={a.key} className="row">
              <span className="flex-1 min-w-0 flex flex-col gap-px">
                <span className="row-title">{a.realName}</span>
                <span className="row-sub">
                  Low level {formatQty(a.lowLevel)}
                  {showPO && (a.po ? `, ${poStatusText(a.po)}` : <>, <span className="status-bad">No PO yet</span></>)}
                </span>
              </span>
              <span className="shrink-0 flex flex-col items-end text-right">
                <span className="row-value">{formatQty(a.quantity)}</span>
                <span className={`text-[15px] max-md:text-[13px] leading-[1.35] ${a.tone}`}>left</span>
              </span>
            </div>
          ))}
          {rows.length > SHOWN && (
            <Link href="/dashboard/inventory/stock-alerts" className="row row-title">{rows.length - SHOWN} more</Link>
          )}
        </div>
      )}
    </section>
  )
}

// Card heading: title, the count as a plain number, and a link on the right
function CardHead({ title, count, href, linkLabel }) {
  return (
    <div className="flex items-center justify-between gap-3 min-h-[56px] max-md:min-h-[52px]">
      <h2 className="text-[17px] max-md:text-[15px] font-semibold">
        {title} <span className="muted font-normal tabular-nums">{count}</span>
      </h2>
      {href && <Link href={href} className="link shrink-0">{linkLabel}</Link>}
    </div>
  )
}

function AlertCard({ title, tone, items, tab, empty, showPO }) {
  const qtyClass = tone === 'bad' ? 'status-bad' : 'status-warn'
  return (
    <section className="card px-4 pb-1 max-md:hidden">
      <CardHead
        title={title}
        count={items.length}
        href={items.length > 0 ? `/dashboard/inventory/stock-alerts?tab=${tab}` : null}
        linkLabel="View all"
      />
      {items.length === 0 ? (
        <p className="muted pb-4">{empty}</p>
      ) : (
        <ul className="divide-y divide-neutral-100 dark:divide-neutral-800 border-t border-neutral-100 dark:border-neutral-800">
          {items.slice(0, SHOWN).map(a => (
            <li key={a.key} className="flex items-center gap-3 min-h-[56px] max-md:min-h-[52px] py-2">
              <span className="flex-1 min-w-0 flex flex-col gap-px">
                <span className="font-semibold leading-tight break-words">{a.realName}</span>
                {showPO && (
                  <span className={`text-[15px] max-md:text-[13px] ${a.po ? 'muted' : 'status-bad'}`}>
                    {a.po ? poStatusText(a.po) : 'No PO yet'}
                  </span>
                )}
              </span>
              <span className="shrink-0 text-right tabular-nums">
                <span className={qtyClass}>{formatQty(a.quantity)}</span>
                <span className="muted"> / {formatQty(a.lowLevel)}</span>
              </span>
            </li>
          ))}
          {items.length > SHOWN && (
            <li className="muted text-[15px] max-md:text-[13px] py-3">{items.length - SHOWN} more</li>
          )}
        </ul>
      )}
    </section>
  )
}

function PendingCard({ orders }) {
  const total = orders.reduce((s, o) => s + o.pending, 0)
  return (
    <section className="card px-4 pb-1 md:col-span-2 xl:col-span-1">
      <CardHead
        title="Pending from suppliers"
        count={formatQty(total)}
        href="/dashboard/purchases/orders?tab=sent"
        linkLabel="View POs"
      />
      {orders.length === 0 ? (
        <p className="muted pb-4">No goods pending. Every sent PO is received.</p>
      ) : (
        <ul className="divide-y divide-neutral-100 dark:divide-neutral-800 border-t border-neutral-100 dark:border-neutral-800">
          {orders.slice(0, SHOWN).map(o => (
            <li key={o.id}>
              <Link href={`/dashboard/purchases/orders/${o.id}`} className="flex items-center gap-3 min-h-[56px] max-md:min-h-[52px] py-2 -mx-1 px-1 rounded-lg hover:bg-neutral-50 dark:hover:bg-white/5">
                <span className="flex-1 min-w-0 flex flex-col gap-px">
                  <span className="font-semibold leading-tight break-words">{o.poNumber} · {o.supplierName}</span>
                  <span className="text-[15px] max-md:text-[13px] muted">Sent {poDate(o.sentAt)}</span>
                </span>
                <span className="shrink-0 text-right tabular-nums">
                  <span className="font-semibold">{formatQty(o.pending)}</span>
                  <span className="muted"> of {formatQty(o.ordered)}</span>
                </span>
              </Link>
            </li>
          ))}
          {orders.length > SHOWN && <li className="muted text-[15px] max-md:text-[13px] py-3">{orders.length - SHOWN} more</li>}
        </ul>
      )}
    </section>
  )
}

export function StockAlertCardsSkeleton() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-pulse">
      {[0, 1].map(i => (
        <div key={i} className="h-44 rounded-2xl max-md:rounded-[16px] bg-neutral-100 dark:bg-neutral-800" />
      ))}
    </div>
  )
}
