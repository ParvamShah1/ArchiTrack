'use client'

import { deleteInventoryItem, updateStock } from '@/app/actions/inventory'
import { Trash2, Edit, Plus, Minus } from 'lucide-react'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import EditInventoryModal from './edit-inventory-modal'
import StockUpdateModal from './stock-update-modal'

export default function InventoryTable({ items }) {
  const router = useRouter()
  const [editingItem, setEditingItem] = useState(null)
  const [updatingStock, setUpdatingStock] = useState(null)

  async function handleDelete(id) {
    if (!confirm('Are you sure you want to delete this inventory item?')) {
      return
    }

    const result = await deleteInventoryItem(id)
    
    if (result.error) {
      alert('Error deleting item: ' + result.error)
    } else {
      router.refresh()
    }
  }

  async function quickUpdate(id, change) {
    const type = change > 0 ? 'addition' : 'removal'
    const result = await updateStock(id, change, type, 'Quick update')
    
    if (result.error) {
      alert('Error updating stock: ' + result.error)
    } else {
      router.refresh()
    }
  }

  if (items.length === 0) {
    return (
      <div className="text-center py-8 text-neutral-600 dark:text-neutral-400">
        No inventory items for this company yet.
      </div>
    )
  }

  return (
    <>
      {/* Mobile: stacked cards */}
      <div className="md:hidden divide-y divide-neutral-200 dark:divide-neutral-800">
        {items.map((item) => {
          const isLowStock = item.quantity <= item.minimum_stock
          return (
            <div key={item.id} className={`p-4 space-y-3 ${isLowStock ? 'bg-amber-50 dark:bg-amber-500/10' : ''}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-neutral-900 dark:text-neutral-100">{item.measurement}</p>
                  <span className="inline-flex mt-1 px-2 py-0.5 bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 text-sm font-medium rounded-lg">
                    {item.thickness}
                  </span>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <button
                    onClick={() => quickUpdate(item.id, -1)}
                    className="inline-flex items-center justify-center w-11 h-11 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg transition-colors"
                    title="Remove 1"
                  >
                    <Minus size={18} />
                  </button>
                  <span className={`min-w-[2.5rem] text-center text-lg font-bold ${isLowStock ? 'text-amber-600 dark:text-amber-400' : 'text-neutral-900 dark:text-neutral-100'}`}>
                    {item.quantity}
                  </span>
                  <button
                    onClick={() => quickUpdate(item.id, 1)}
                    className="inline-flex items-center justify-center w-11 h-11 text-green-600 dark:text-green-400 hover:bg-green-50 dark:hover:bg-green-500/10 rounded-lg transition-colors"
                    title="Add 1"
                  >
                    <Plus size={18} />
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-between gap-3 text-sm text-neutral-600 dark:text-neutral-400">
                <span>Min stock: {item.minimum_stock}</span>
                {item.notes && <span className="truncate">{item.notes}</span>}
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setUpdatingStock(item)}
                  className="flex-1 px-3 py-2.5 text-sm font-medium bg-blue-50 dark:bg-blue-500/10 text-brand hover:bg-blue-100 rounded-lg transition-colors"
                >
                  Update Stock
                </button>
                <button
                  onClick={() => setEditingItem(item)}
                  className="inline-flex items-center justify-center w-11 h-11 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg transition-colors"
                  aria-label="Edit item"
                >
                  <Edit size={18} />
                </button>
                <button
                  onClick={() => handleDelete(item.id)}
                  className="inline-flex items-center justify-center w-11 h-11 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg transition-colors"
                  aria-label="Delete item"
                >
                  <Trash2 size={18} />
                </button>
              </div>
            </div>
          )
        })}
      </div>

      {/* Desktop: table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full">
          <thead className="bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800">
            <tr>
              <th className="text-left px-4 py-3 text-sm font-semibold text-neutral-900 dark:text-neutral-100">Measurement</th>
              <th className="text-left px-4 py-3 text-sm font-semibold text-neutral-900 dark:text-neutral-100">Thickness</th>
              <th className="text-left px-4 py-3 text-sm font-semibold text-neutral-900 dark:text-neutral-100">Stock</th>
              <th className="text-left px-4 py-3 text-sm font-semibold text-neutral-900 dark:text-neutral-100">Min Stock</th>
              <th className="text-left px-4 py-3 text-sm font-semibold text-neutral-900 dark:text-neutral-100">Notes</th>
              <th className="text-right px-4 py-3 text-sm font-semibold text-neutral-900 dark:text-neutral-100">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {items.map((item) => {
              const isLowStock = item.quantity <= item.minimum_stock
              
              return (
                <tr key={item.id} className={`hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors ${isLowStock ? 'bg-amber-50 dark:bg-amber-500/10' : ''}`}>
                  <td className="px-4 py-3">
                    <span className="font-medium text-neutral-900 dark:text-neutral-100">{item.measurement}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex px-2 py-1 bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 text-sm font-medium rounded-lg">
                      {item.thickness}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className={`text-lg font-bold ${isLowStock ? 'text-amber-600 dark:text-amber-400' : 'text-neutral-900 dark:text-neutral-100'}`}>
                        {item.quantity}
                      </span>
                      <div className="flex gap-2">
                        <button
                          onClick={() => quickUpdate(item.id, -1)}
                          className="p-2 text-red-600 dark:text-red-400 hover:bg-red-50 rounded-lg transition-colors"
                          title="Remove 1"
                        >
                          <Minus size={16} />
                        </button>
                        <button
                          onClick={() => quickUpdate(item.id, 1)}
                          className="p-2 text-green-600 dark:text-green-400 hover:bg-green-50 rounded-lg transition-colors"
                          title="Add 1"
                        >
                          <Plus size={16} />
                        </button>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-sm text-neutral-600 dark:text-neutral-400">{item.minimum_stock}</span>
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-sm text-neutral-500 dark:text-neutral-400">{item.notes || '—'}</p>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <button
                        onClick={() => setUpdatingStock(item)}
                        className="px-3 py-1.5 text-sm font-medium bg-blue-50 dark:bg-blue-500/10 text-brand hover:bg-blue-100 rounded-lg transition-colors"
                      >
                        Update Stock
                      </button>
                      <button
                        onClick={() => setEditingItem(item)}
                        className="p-2 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg transition-colors"
                      >
                        <Edit size={16} />
                      </button>
                      <button
                        onClick={() => handleDelete(item.id)}
                        className="p-2 text-red-600 dark:text-red-400 hover:bg-red-50 rounded-lg transition-colors"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Edit Modal */}
      {editingItem && (
        <EditInventoryModal
          item={editingItem}
          onClose={() => setEditingItem(null)}
        />
      )}

      {/* Stock Update Modal */}
      {updatingStock && (
        <StockUpdateModal
          item={updatingStock}
          onClose={() => setUpdatingStock(null)}
        />
      )}
    </>
  )
}
