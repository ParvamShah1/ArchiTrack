'use client'

import { deleteInventoryItem, updateStock } from '@/app/actions/inventory'
import { Trash2, Pencil, Plus, Minus } from 'lucide-react'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import EditInventoryModal from './edit-inventory-modal'
import StockUpdateModal from './stock-update-modal'

export default function InventoryTable({ items }) {
  const router = useRouter()
  const [editingItem, setEditingItem] = useState(null)
  const [updatingStock, setUpdatingStock] = useState(null)

  async function handleDelete(id) {
    if (!confirm('Delete this stock item?')) {
      return
    }

    const result = await deleteInventoryItem(id)
    
    if (result.error) {
      alert('Could not delete the item: ' + result.error)
    } else {
      router.refresh()
    }
  }

  async function quickUpdate(id, change) {
    const type = change > 0 ? 'addition' : 'removal'
    const result = await updateStock(id, change, type, 'Quick update')
    
    if (result.error) {
      alert('Could not update the stock: ' + result.error)
    } else {
      router.refresh()
    }
  }

  if (items.length === 0) {
    return <p className="muted py-6">No stock items for this company yet.</p>
  }

  // +1 / -1, Update stock, edit and delete for one item
  const rowActions = (item, label) => (
    <div className="flex items-center gap-1 flex-wrap">
      <button type="button" onClick={() => quickUpdate(item.id, -1)} className="btn-icon-plain" aria-label={`Remove 1 from ${label}`} title="Remove 1">
        <Minus size={20} />
      </button>
      <button type="button" onClick={() => quickUpdate(item.id, 1)} className="btn-icon-plain" aria-label={`Add 1 to ${label}`} title="Add 1">
        <Plus size={20} />
      </button>
      <button type="button" onClick={() => setUpdatingStock(item)} className="btn btn-secondary btn-sm h-11 md:h-10">
        Update stock
      </button>
      <button type="button" onClick={() => setEditingItem(item)} className="btn-icon-plain" aria-label={`Edit ${label}`}>
        <Pencil size={20} />
      </button>
      <button type="button" onClick={() => handleDelete(item.id)} className="btn-icon-plain text-red-700 dark:text-red-400" aria-label={`Delete ${label}`}>
        <Trash2 size={20} />
      </button>
    </div>
  )

  return (
    <>
      {/* Phone: rows */}
      <div className="list-card md:hidden">
        {items.map((item) => {
          const isLowStock = item.quantity <= item.minimum_stock
          const label = [item.measurement, item.thickness].filter(Boolean).join(' ')
          return (
            <div key={item.id} className="py-3 flex flex-col gap-2">
              <div className="flex items-start gap-3">
                <div className="flex-1 min-w-0 flex flex-col gap-px">
                  <span className="row-title">{label}</span>
                  <span className="row-sub tabular-nums">Keep at least {item.minimum_stock}</span>
                  {item.notes && <span className="row-sub break-words">{item.notes}</span>}
                </div>
                <span className="shrink-0 text-right">
                  <span className={`row-value ${isLowStock ? 'status-warn' : ''}`}>{item.quantity}</span>
                  <span className="row-sub"> {isLowStock ? 'running low' : 'in stock'}</span>
                </span>
              </div>
              {rowActions(item, label)}
            </div>
          )
        })}
      </div>

      {/* Computer: table */}
      <div className="hidden md:block card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>Size</th>
                <th>Thickness</th>
                <th className="num">In stock</th>
                <th className="num">Keep at least</th>
                <th>Notes</th>
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const isLowStock = item.quantity <= item.minimum_stock
                const label = [item.measurement, item.thickness].filter(Boolean).join(' ')
                return (
                  <tr key={item.id}>
                    <td className="font-semibold">{item.measurement}</td>
                    <td>{item.thickness}</td>
                    <td className={`num font-semibold ${isLowStock ? 'status-warn' : ''}`}>{item.quantity}</td>
                    <td className="num muted">{item.minimum_stock}</td>
                    <td className="muted">{item.notes || '—'}</td>
                    <td><div className="flex justify-end">{rowActions(item, label)}</div></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {editingItem && (
        <EditInventoryModal
          item={editingItem}
          onClose={() => setEditingItem(null)}
        />
      )}

      {updatingStock && (
        <StockUpdateModal
          item={updatingStock}
          onClose={() => setUpdatingStock(null)}
        />
      )}
    </>
  )
}
