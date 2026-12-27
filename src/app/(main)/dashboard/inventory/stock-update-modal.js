'use client'

import { updateStock } from '@/app/actions/inventory'
import { X } from 'lucide-react'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Modal from '@/components/modal'

export default function StockUpdateModal({ item, onClose }) {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [type, setType] = useState('addition')
  const router = useRouter()

  async function handleSubmit(e) {
    e.preventDefault()
    setIsSubmitting(true)

    const formData = new FormData(e.target)
    const quantity = parseInt(formData.get('quantity'))
    const reason = formData.get('reason')
    
    const change = type === 'addition' ? quantity : -quantity
    const result = await updateStock(item.id, change, type, reason)

    if (result.error) {
      alert('Could not update the stock: ' + result.error)
      setIsSubmitting(false)
    } else {
      router.refresh()
      onClose()
    }
  }

  return (
    <Modal onClose={onClose} panelClassName="bg-white dark:bg-neutral-900 rounded-2xl max-md:rounded-[16px] p-5 md:p-6 max-w-md w-full max-h-[90dvh] overflow-y-auto">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="min-w-0">
          <h3 className="text-xl max-md:text-[18px] max-md:leading-[1.35] font-semibold">Update stock</h3>
          <p className="muted text-[15px] max-md:text-[13px] tabular-nums">
            {[item.measurement, item.thickness].filter(Boolean).join(' ')}, {item.quantity} in stock
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="btn-icon-plain -mr-2 -mt-1">
          <X size={22} />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex gap-2">
          <button type="button" onClick={() => setType('addition')} aria-pressed={type === 'addition'} className="chip flex-1">
            Add stock
          </button>
          <button type="button" onClick={() => setType('removal')} aria-pressed={type === 'removal'} className="chip flex-1">
            Remove stock
          </button>
        </div>

        <div>
          <label htmlFor="quantity" className="field-label">How many?</label>
          <input type="number" inputMode="numeric" id="quantity" name="quantity" required min="1" className="field tabular-nums" />
        </div>

        <div>
          <label htmlFor="reason" className="field-label">Reason</label>
          <textarea id="reason" name="reason" required rows={2} className="field resize-none" />
        </div>

        <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">
          <button type="button" onClick={onClose} className="btn btn-secondary flex-1">
            Cancel
          </button>
          <button type="submit" disabled={isSubmitting} className="btn btn-primary flex-1">
            {isSubmitting ? 'Saving…' : type === 'addition' ? 'Add stock' : 'Remove stock'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
