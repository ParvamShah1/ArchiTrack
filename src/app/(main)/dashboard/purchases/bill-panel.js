import Link from 'next/link'
import { getPurchase } from '@/app/actions/purchases'
import { BTN_CELL, shortDate } from '@/components/purchases/ui'
import { BillItems, BillTotals } from './[id]/bill-lines'
import DeletePurchaseButton from './delete-purchase-button'

/** The picked bill, shown beside the list on a computer. */
export default async function BillPanel({ id, canPay, canEdit, canDelete }) {
  const purchase = await getPurchase(id)
  if (!purchase) return <p className="muted p-5">This bill could not be opened.</p>
  const creditorName = purchase.creditor?.name || '—'
  const href = `/dashboard/purchases/${id}`

  return (
    <div className="p-5 flex flex-col gap-3">
      <h2 className="text-[17px] max-md:text-[15px] font-semibold">{purchase.purchase_number ? `Bill ${purchase.purchase_number}` : 'Purchase bill'}</h2>
      <p className="page-sub">
        {creditorName}, {shortDate(purchase.date)}
        {purchase.rates_pending && <span className="status-warn">, rates pending</span>}
      </p>
      {canPay && purchase.creditor?.id && (
        <Link href={`/dashboard/creditors/${purchase.creditor.id}/payments`} className="btn btn-primary h-[50px] max-md:h-[44px] text-[17px] max-md:text-[15px]">
          <span className="truncate">Pay {creditorName}</span>
        </Link>
      )}
      <div className="flex flex-col divide-y divide-neutral-100 dark:divide-neutral-800">
        <BillItems purchase={purchase} />
        <BillTotals purchase={purchase} />
      </div>
      {purchase.notes && <p className="muted whitespace-pre-line break-words">{purchase.notes}</p>}
      <div className="grid grid-cols-2 gap-2.5">
        <Link href={href} className={BTN_CELL}>Open bill</Link>
        {canEdit && <Link href={`${href}/edit`} className={BTN_CELL}>Edit bill</Link>}
      </div>
      {canDelete && (
        <DeletePurchaseButton
          purchaseId={purchase.id}
          purchaseNumber={purchase.purchase_number}
          creditorName={purchase.creditor?.name}
          date={shortDate(purchase.date)}
          label="Delete bill"
          wide
        />
      )}
    </div>
  )
}
