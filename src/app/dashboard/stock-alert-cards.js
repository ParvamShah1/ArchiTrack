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
    <div className={`grid grid-cols-1 md:grid-cols-2 ${pending ? 'xl:grid-cols-3' : ''} gap-4 mb-4`}>
      {alerts && <>
      <AlertCard
        title="Out of stock"
        tone="red"
        items={alerts.out}
        tab="out"
        empty="Every tracked item has stock"
        showPO={purchaseOrdersOn}
      />
      <AlertCard
        title="Low stock"
        tone="amber"
        items={alerts.low}
        tab="low"
        empty="No tracked item is below its level"
        showPO={purchaseOrdersOn}
      />
      </>}
      {pending && <PendingCard orders={pending} />}
    </div>
  )
}

function AlertCard({ title, tone, items, tab, empty, showPO }) {
  const dot = tone === 'red' ? 'bg-red-500' : 'bg-amber-500'
  const qtyClass = tone === 'red' ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'
  return (
    <div className="rounded-2xl border border-neutral-200 dark:border-white/5 bg-white dark:bg-[#1a1a1d] p-5 sm:p-6">
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm font-semibold text-neutral-900 dark:text-white flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full ${dot}`} />
          {title}
          <span className="text-neutral-500 font-normal">({items.length})</span>
        </p>
        {items.length > 0 && (
          <Link href={`/dashboard/inventory/stock-alerts?tab=${tab}`} className="text-xs text-brand hover:opacity-80 transition-opacity">
            View all
          </Link>
        )}
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-neutral-500 py-4">{empty}</p>
      ) : (
        <ul className="space-y-2.5">
          {items.slice(0, SHOWN).map(a => (
            <li key={a.key} className="text-sm">
              <div className="flex items-baseline justify-between gap-3">
                <span className="truncate text-neutral-800 dark:text-neutral-200">{a.realName}</span>
                <span className="shrink-0 tabular-nums">
                  <span className={`font-semibold ${qtyClass}`}>{formatQty(a.quantity)}</span>
                  <span className="text-neutral-400"> / {formatQty(a.lowLevel)}</span>
                </span>
              </div>
              {showPO && (
                <p className={`text-xs mt-0.5 ${a.po ? 'text-neutral-500' : 'text-red-600/80 dark:text-red-400/80'}`}>
                  {a.po ? poStatusText(a.po) : 'No PO yet'}
                </p>
              )}
            </li>
          ))}
          {items.length > SHOWN && (
            <li className="text-xs text-neutral-500 pt-1">+{items.length - SHOWN} more</li>
          )}
        </ul>
      )}
    </div>
  )
}

function PendingCard({ orders }) {
  const total = orders.reduce((s, o) => s + o.pending, 0)
  return (
    <div className="rounded-2xl border border-neutral-200 dark:border-white/5 bg-white dark:bg-[#1a1a1d] p-5 sm:p-6 md:col-span-2 xl:col-span-1">
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm font-semibold text-neutral-900 dark:text-white flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-blue-500" />
          Pending from factories
          <span className="text-neutral-500 font-normal">({formatQty(total)})</span>
        </p>
        <Link href="/dashboard/inventory/purchase-orders?tab=sent" className="text-xs text-brand hover:opacity-80 transition-opacity">
          View POs
        </Link>
      </div>
      {orders.length === 0 ? (
        <p className="text-sm text-neutral-500 py-4">No goods pending — every sent PO is received</p>
      ) : (
        <ul className="space-y-2.5">
          {orders.slice(0, SHOWN).map(o => (
            <li key={o.id} className="text-sm">
              <Link href={`/dashboard/inventory/purchase-orders/${o.id}`} className="flex items-baseline justify-between gap-3 hover:opacity-80">
                <span className="truncate text-neutral-800 dark:text-neutral-200">{o.poNumber} · {o.companyName}</span>
                <span className="shrink-0 tabular-nums">
                  <span className="font-semibold text-blue-600 dark:text-blue-400">{formatQty(o.pending)}</span>
                  <span className="text-neutral-400"> of {formatQty(o.ordered)}</span>
                </span>
              </Link>
              <p className="text-xs text-neutral-500 mt-0.5">Sent {poDate(o.sentAt)}</p>
            </li>
          ))}
          {orders.length > SHOWN && <li className="text-xs text-neutral-500 pt-1">+{orders.length - SHOWN} more</li>}
        </ul>
      )}
    </div>
  )
}

export function StockAlertCardsSkeleton() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
      {[0, 1].map(i => (
        <div key={i} className="rounded-2xl border border-neutral-200 dark:border-white/5 bg-white dark:bg-[#1a1a1d] p-5 sm:p-6 h-44 animate-pulse" />
      ))}
    </div>
  )
}
