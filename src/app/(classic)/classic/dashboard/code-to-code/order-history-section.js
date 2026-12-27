'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { deleteCodeOrder } from '@/app/actions/code-to-code'
import { Trash2, History, ChevronDown, ChevronUp } from 'lucide-react'

export default function OrderHistorySection({ orders }) {
  const router = useRouter()
  const [expandedId, setExpandedId] = useState(null)
  const [deletingId, setDeletingId] = useState(null)

  async function handleDelete(order) {
    if (!confirm(`Delete this order to "${order.creditor_name}"? This cannot be undone.`)) return

    setDeletingId(order.id)
    const result = await deleteCodeOrder(order.id)
    setDeletingId(null)

    if (result?.error) {
      alert(result.error)
    } else {
      router.refresh()
    }
  }

  function formatDateTime(value) {
    return new Date(value).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  if (orders.length === 0) {
    return (
      <div className="text-center py-12 text-neutral-400 dark:text-neutral-500">
        <History size={48} className="mx-auto mb-3 opacity-30" />
        <p>No orders placed yet</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {orders.map(order => {
        const isExpanded = expandedId === order.id
        return (
          <div
            key={order.id}
            className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-hidden"
          >
            <div className="px-6 py-4 flex items-center gap-4">
              <button
                onClick={() => setExpandedId(isExpanded ? null : order.id)}
                className="flex-1 min-w-0 flex items-center gap-4 text-left"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3">
                    <span className="font-semibold text-neutral-900 dark:text-neutral-100">{order.creditor_name}</span>
                    <span className="bg-brand/10 text-brand text-xs px-2.5 py-1 rounded-full font-medium">
                      {order.total_items} {order.total_items === 1 ? 'item' : 'items'}
                    </span>
                  </div>
                  <div className="text-sm text-neutral-500 dark:text-neutral-400 mt-0.5">
                    {formatDateTime(order.created_at)} &middot; Total qty: {order.total_quantity}
                  </div>
                </div>
                {isExpanded ? (
                  <ChevronUp size={18} className="text-neutral-400 dark:text-neutral-500 shrink-0" />
                ) : (
                  <ChevronDown size={18} className="text-neutral-400 dark:text-neutral-500 shrink-0" />
                )}
              </button>
              <button
                onClick={() => handleDelete(order)}
                disabled={deletingId === order.id}
                className="p-2.5 text-red-500 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-50"
                title="Delete order"
              >
                <Trash2 size={16} />
              </button>
            </div>

            {isExpanded && (
              <div className="border-t border-neutral-100 dark:border-neutral-800 divide-y divide-neutral-100 dark:divide-neutral-800">
                {(order.items || []).map((item, index) => (
                  <div key={index} className="px-6 py-3 flex items-center justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-neutral-900 dark:text-neutral-100">{item.design_code}</div>
                      <div className="text-sm text-neutral-500 dark:text-neutral-400">Panel: {item.panel_no}</div>
                    </div>
                    <span className="text-sm text-neutral-600 dark:text-neutral-400 shrink-0">Qty: {item.quantity}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
