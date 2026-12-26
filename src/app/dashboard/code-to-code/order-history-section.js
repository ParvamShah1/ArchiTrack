'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import { deleteCodeOrder } from '@/app/actions/code-to-code'
import ScreenHeader from '@/components/ui/screen-header'
import { formatDate } from '@/lib/utils'
import SearchButton from '@/components/ui/phone-search'
import { headerBtn } from '../sites/ui'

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

  const timeOf = (value) => new Date(value).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
  const panelWord = (n) => (n === 1 ? 'panel' : 'panels')

  return (
    <div>
      <ScreenHeader back="/dashboard/code-to-code" title="Order history">
        <SearchButton />
        <Link href="/dashboard/code-to-code?view=order" className={headerBtn}>
          <Plus size={20} />
          Add
        </Link>
      </ScreenHeader>

      {orders.length === 0 && <p className="muted py-8 text-center">No orders placed yet.</p>}

      <div className="flex flex-col gap-4 md:grid md:grid-cols-2 md:gap-5 md:items-start">
        {orders.map(order => (
          <section key={order.id} className="flex flex-col gap-2.5">
            <h2 className="section-title break-words">{formatDate(order.created_at)}, {order.creditor_name}</h2>
            <div className="list-card">
              {(order.items || []).map((item, index) => (
                <div key={index} className="row">
                  <span className="flex-1 min-w-0 flex flex-col gap-px">
                    <span className="row-title">{item.panel_no}</span>
                    <span className="row-sub break-words">{item.design_code}</span>
                  </span>
                  <span className="shrink-0 flex flex-col items-end text-right tabular-nums">
                    <span className="row-value">{item.quantity}</span>
                    <span className="row-sub font-semibold">{panelWord(item.quantity)}</span>
                  </span>
                </div>
              ))}
              <div className="row justify-between">
                <button
                  type="button"
                  onClick={() => handleDelete(order)}
                  disabled={deletingId === order.id}
                  className="row-title min-h-[44px] text-left disabled:opacity-50"
                >
                  {deletingId === order.id ? 'Deleting...' : 'Delete this order'}
                </button>
                <span className="shrink-0 flex flex-col items-end text-right row-sub tabular-nums">
                  <span>{order.total_items} {order.total_items === 1 ? 'design' : 'designs'}, {order.total_quantity} {panelWord(order.total_quantity)}</span>
                  <span suppressHydrationWarning>{timeOf(order.created_at)}</span>
                </span>
              </div>
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}
