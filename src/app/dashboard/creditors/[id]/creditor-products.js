'use client'

import { useCan } from '@/components/permissions-context'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createCreditorProduct, updateCreditorProduct, deleteCreditorProduct } from '@/app/actions/creditors'
import { Plus, Edit, Trash2, X } from 'lucide-react'
import { useEnterNavigation } from '@/lib/hooks/use-enter-navigation'
import Modal from '@/components/modal'

export default function CreditorProducts({ creditorId, products }) {
  const can = useCan()
  const router = useRouter()
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const handleEnterNav = useEnterNavigation()

  function openAdd() {
    setEditing(null)
    setShowModal(true)
  }
  function openEdit(p) {
    setEditing(p)
    setShowModal(true)
  }
  function closeModal() {
    setShowModal(false)
    setEditing(null)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setIsSubmitting(true)
    const formData = new FormData(e.target)
    const result = editing
      ? await updateCreditorProduct(editing.id, formData)
      : await createCreditorProduct(creditorId, formData)
    if (result.error) {
      alert('Error: ' + result.error)
      setIsSubmitting(false)
    } else {
      setIsSubmitting(false)
      closeModal()
      router.refresh()
    }
  }

  async function handleDelete(p) {
    if (!confirm(`Delete product "${p.name}"?`)) return
    const result = await deleteCreditorProduct(p.id)
    if (result.error) alert('Error: ' + result.error)
    else router.refresh()
  }

  const canEdit = can('creditors.edit')
  const canDelete = can('creditors.delete')

  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="section-title">Products and rates</h2>
        {can('creditors.create') && (
          <button type="button" onClick={openAdd} className="btn btn-secondary btn-sm">
            <Plus size={18} />
            Add product
          </button>
        )}
      </div>

      {products.length === 0 ? (
        <p className="muted">No products yet.</p>
      ) : (
        <div className="list-card">
          {products.map(p => (
            <div key={p.id} className="row !gap-1">
              <span className="flex-1 min-w-0 row-title">{p.name}</span>
              <span className="row-value shrink-0 mr-1">
                ₹{Number(p.rate).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
              {canEdit && (
                <button type="button" onClick={() => openEdit(p)} aria-label={`Edit ${p.name}`} title="Edit product" className="btn-icon-plain">
                  <Edit size={18} />
                </button>
              )}
              {canDelete && (
                <button type="button" onClick={() => handleDelete(p)} aria-label={`Delete ${p.name}`} title="Delete product" className="btn-icon-plain -mr-2 text-red-700 dark:text-red-400">
                  <Trash2 size={18} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {showModal && (
        <Modal onClose={closeModal} panelClassName="bg-white dark:bg-neutral-900 rounded-[22px] p-5 md:p-6 max-w-md w-full max-h-[90dvh] overflow-y-auto">
          <div className="flex justify-between items-center gap-3 mb-5">
            <h2 className="text-xl font-semibold">{editing ? 'Edit product' : 'Add product'}</h2>
            <button type="button" onClick={closeModal} aria-label="Close" className="btn-icon-plain -mr-2">
              <X size={22} />
            </button>
          </div>
          <form onSubmit={handleSubmit} onKeyDown={handleEnterNav} className="flex flex-col gap-4">
            <div>
              <label htmlFor="name" className="field-label">Product name</label>
              <input
                type="text"
                id="name"
                name="name"
                required
                defaultValue={editing?.name || ''}
                className="field"
                placeholder="e.g. 8x4 18mm Plywood"
              />
            </div>
            <div>
              <label htmlFor="rate" className="field-label">Rate (₹)</label>
              <input
                type="number"
                id="rate"
                name="rate"
                required
                min="0"
                step="0.01"
                defaultValue={editing?.rate ?? ''}
                className="field tabular-nums"
                placeholder="0.00"
              />
            </div>
            <div className="flex flex-col-reverse md:flex-row md:justify-end gap-2.5 pt-2">
              <button type="button" onClick={closeModal} className="btn btn-secondary">Cancel</button>
              <button type="submit" disabled={isSubmitting} className="btn btn-primary">
                {isSubmitting ? 'Saving…' : 'Save product'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  )
}
