import Link from 'next/link'
import { Plus } from 'lucide-react'
import ScreenHeader from '@/components/ui/screen-header'
import { getStockTransfers, getWarehouses } from '@/app/actions/warehouses'
import { can } from '@/lib/permission-guard'
import { formatDate } from '@/lib/utils'

function productLabel(t) {
  return [t.company_name, t.product_type, t.grade, t.measurement, t.thickness].filter(Boolean).join(' ')
}

function whoLabel(t) {
  if (!t.created_by_email) return ''
  return t.created_by_email.split('@')[0]
}

export default async function StockTransfersPage() {
  const [transfers, warehouses, canTransfer] = await Promise.all([getStockTransfers(), getWarehouses(), can('inventory.transfer')])

  return (
    <div>
      <ScreenHeader search back="/dashboard/inventory" backLabel="Back to stock" title="Move stock">
        {canTransfer && warehouses.length > 1 && (
          <Link href="/dashboard/inventory?move=1" className="btn btn-primary h-[46px] max-md:h-[44px] gap-[5px] pl-[11px] pr-[15px]">
            <Plus size={20} /> Move
          </Link>
        )}
      </ScreenHeader>
      <p className="muted leading-[1.35] mb-4">Stock moved between your warehouses, newest first.</p>

      {transfers.length === 0 ? (
        <p className="muted py-6">
          Nothing moved yet.
        </p>
      ) : (
        <>
          {/* Phone: rows */}
          <div className="list-card md:hidden">
            {transfers.map(t => (
              <div key={t.id} className="row items-start">
                <div className="flex-1 min-w-0 flex flex-col gap-px">
                  <span className="row-title">{productLabel(t)}</span>
                  <span className="row-sub">
                    {t.from_warehouse?.name || 'Deleted warehouse'} to {t.to_warehouse?.name || 'Deleted warehouse'}, {formatDate(t.created_at)}{whoLabel(t) ? `, by ${whoLabel(t)}` : ''}
                  </span>
                  {t.notes && <span className="row-sub break-words">{t.notes}</span>}
                </div>
                <div className="shrink-0 flex flex-col items-end text-right">
                  <span className="row-value">{t.quantity}</span>
                  <span className="row-sub font-semibold">moved</span>
                </div>
              </div>
            ))}
          </div>

          {/* Computer: table */}
          <div className="hidden md:block card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Item</th>
                    <th>From</th>
                    <th>To</th>
                    <th className="num">Moved</th>
                    <th>By</th>
                    <th>Note</th>
                  </tr>
                </thead>
                <tbody>
                  {transfers.map(t => (
                    <tr key={t.id}>
                      <td className="whitespace-nowrap">{formatDate(t.created_at)}</td>
                      <td className="font-semibold">{productLabel(t)}</td>
                      <td>{t.from_warehouse?.name || 'Deleted warehouse'}</td>
                      <td>{t.to_warehouse?.name || 'Deleted warehouse'}</td>
                      <td className="num font-semibold">{t.quantity}</td>
                      <td className="muted">{whoLabel(t)}</td>
                      <td className="muted">{t.notes || ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
