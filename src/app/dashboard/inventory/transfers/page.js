import ScreenHeader from '@/components/ui/screen-header'
import { getStockTransfers } from '@/app/actions/warehouses'
import { formatDate } from '@/lib/utils'

function productLabel(t) {
  return [t.company_name, t.product_type, t.grade, t.measurement, t.thickness].filter(Boolean).join(' ')
}

function whoLabel(t) {
  if (!t.created_by_email) return ''
  return t.created_by_email.split('@')[0]
}

export default async function StockTransfersPage() {
  const transfers = await getStockTransfers()

  return (
    <div>
      <ScreenHeader back="/dashboard/inventory" backLabel="Back to stock" title="Move stock" />
      <p className="muted mb-4">Stock moved between your warehouses, newest first.</p>

      {transfers.length === 0 ? (
        <p className="muted py-6">
          Nothing moved yet. Open a product type and use Move stock.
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
                  <span className="row-sub">moved</span>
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
