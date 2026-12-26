import Link from 'next/link'
import { FactRow, rupees } from '@/components/purchases/ui'

/** What was bought on a bill: one row per item. `editHref` adds a last row that opens the edit screen. */
export function BillItems({ purchase, editHref }) {
  return (
    <>
      {purchase.items.map(item => (
        <div key={item.id} className="row">
          <span className="flex-1 min-w-0 flex flex-col gap-px">
            <span className="row-title whitespace-pre-line">{item.description}</span>
            <span className="row-sub tabular-nums">
              {Number(item.quantity)}{Number(item.rate) ? ` × ${rupees(item.rate)}` : purchase.rates_pending ? ', rate to fill' : ''}
            </span>
          </span>
          <span className="row-value shrink-0">{rupees(item.amount)}</span>
        </div>
      ))}
      {editHref && <Link href={editHref} className="row row-title hover:underline underline-offset-[3px]">Add an item</Link>}
    </>
  )
}

/** Subtotal, taxes and transport in the order they are worked out, then the total. */
export function BillTotals({ purchase }) {
  const transport = <FactRow label="Transport" value={rupees(purchase.transport_charges)} />
  return (
    <>
      <FactRow label="Subtotal" value={rupees(purchase.subtotal)} />
      {purchase.tax_includes_charges && transport}
      <FactRow label={`CGST ${Number(purchase.cgst_percentage) || 0}%`} value={rupees(purchase.cgst_amount)} />
      <FactRow label={`SGST ${Number(purchase.sgst_percentage) || 0}%`} value={rupees(purchase.sgst_amount)} />
      {!purchase.tax_includes_charges && transport}
      <FactRow label="Total" value={rupees(purchase.total_amount)} />
    </>
  )
}
