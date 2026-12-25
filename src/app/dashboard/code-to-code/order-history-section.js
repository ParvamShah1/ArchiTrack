'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { deleteCodeOrder } from '@/app/actions/code-to-code'

export default function OrderHistorySection({ orders }) {
  const router = useRouter()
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
    return <p className="muted py-8 text-center">No orders placed yet.</p>
  }

  return (
    <div className="flex flex-col gap-5 md:grid md:grid-cols-2 md:items-start">
      {orders.map(order => (
        <section key={order.id} className="flex flex-col gap-2.5">
          <h2 className="section-title">
            {formatDateTime(order.created_at)}, {order.creditor_name}
          </h2>
          <div className="list-card">
            {(order.items || []).map((item, index) => (
              <div key={index} className="row">
                <span className="flex-1 min-w-0 flex flex-col gap-px">
                  <span className="row-title">{item.panel_no}</span>
                  <span className="row-sub">{item.design_code}</span>
                </span>
                <span className="shrink-0 flex flex-col items-end text-right tabular-nums">
                  <span className="row-value">{item.quantity}</span>
                  <span className="row-sub font-semibold">{item.quantity === 1 ? 'panel' : 'panels'}</span>
                </span>
              </div>
            ))}
            <div className="row justify-between">
              <span className="row-sub tabular-nums">
                {order.total_items} {order.total_items === 1 ? 'design' : 'designs'}, {order.total_quantity} {order.total_quantity === 1 ? 'panel' : 'panels'}
              </span>
              <button
                type="button"
                onClick={() => handleDelete(order)}
                disabled={deletingId === order.id}
                className="btn btn-danger btn-sm h-11"
              >
                {deletingId === order.id ? 'Deleting...' : 'Delete this order'}
              </button>
            </div>
          </div>
        </section>
      ))}
    </div>
  )
}
