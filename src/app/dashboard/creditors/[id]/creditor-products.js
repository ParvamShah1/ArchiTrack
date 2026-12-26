'use client'

import { useCan } from '@/components/permissions-context'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createCreditorProduct, updateCreditorProduct, deleteCreditorProduct } from '@/app/actions/creditors'
import { useEnterNavigation } from '@/lib/hooks/use-enter-navigation'
import { BTN_CELL, BTN_CELL_DANGER, BTN_GRID, Figure, Sheet, rupees } from '@/components/purchases/ui'

export default function CreditorProducts({ creditorId, creditorName, products }) {
  const can = useCan()
  const router = useRouter()
  const [picked, setPicked] = useState(null) // the product whose rate is open
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const handleEnterNav = useEnterNavigation()

  function openForm(product = null) {
    setPicked(null)
    setEditing(product)
    setShowForm(true)
  }
  function closeForm() {
    setShowForm(false)
    setEditing(null)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setIsSubmitting(true)
    const formData = new FormData(e.target)
    const result = editing
      ? await updateCreditorProduct(editing.id, formData)
      : await createCreditorProduct(creditorId, formData)
    setIsSubmitting(false)
    if (result.error) return alert('Error: ' + result.error)
    closeForm()
    router.refresh()
  }

  async function handleDelete(p) {
    if (!confirm(`Delete product "${p.name}"?`)) return
    const result = await deleteCreditorProduct(p.id)
    if (result.error) return alert('Error: ' + result.error)
    setPicked(null)
    router.refresh()
  }

  const canEdit = can('creditors.edit')
  const canDelete = can('creditors.delete')
  const canAdd = can('creditors.create')
  const hint = [canEdit && 'edit', canDelete && 'delete'].filter(Boolean).join(' or ')

  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="section-title">Products and rates</h2>

      {products.length === 0 && !canAdd ? (
        <p className="muted">No products yet.</p>
      ) : (
        <div className="list-card">
          {products.map(p => {
            const Row = hint ? 'button' : 'div'
            return (
              <Row key={p.id} {...(hint ? { type: 'button', onClick: () => setPicked(p) } : {})} className="row w-full text-left">
                <span className="flex-1 min-w-0 flex flex-col gap-px">
                  <span className="row-title">{p.name}</span>
                  {hint && <span className="row-sub"><span className="md:hidden">Tap</span><span className="hidden md:inline">Click</span> to {hint}</span>}
                </span>
                <span className="row-value shrink-0">{rupees(p.rate)}</span>
              </Row>
            )
          })}
          {canAdd && <button type="button" onClick={() => openForm()} className="row row-title w-full text-left hover:underline underline-offset-[3px]">Add product</button>}
        </div>
      )}

      {picked && (
        <Sheet title={picked.name} sub={creditorName} onClose={() => setPicked(null)}>
          <Figure label="Rate" value={rupees(picked.rate)} />
          <div className={BTN_GRID}>
            {canEdit && <button type="button" onClick={() => openForm(picked)} className={BTN_CELL}>Edit</button>}
            {canDelete && <button type="button" onClick={() => handleDelete(picked)} className={BTN_CELL_DANGER}>Delete</button>}
          </div>
        </Sheet>
      )}

      {showForm && (
        <Sheet
          title={editing ? 'Edit product' : 'Add product'}
          sub={creditorName}
          onClose={closeForm}
          onSubmit={handleSubmit}
          onKeyDown={handleEnterNav}
          footer={
            <button type="submit" disabled={isSubmitting} className="btn btn-primary btn-lg">
              {isSubmitting ? 'Saving…' : 'Save product'}
            </button>
          }
        >
          <div>
            <label htmlFor="product-name" className="field-label">Product name</label>
            <input type="text" id="product-name" name="name" required defaultValue={editing?.name || ''} className="field" placeholder="8x4 18mm plywood" />
          </div>
          <div>
            <label htmlFor="product-rate" className="field-label">Rate (₹)</label>
            <input type="number" id="product-rate" name="rate" required min="0" step="0.01" defaultValue={editing?.rate ?? ''} className="field tabular-nums" />
          </div>
        </Sheet>
      )}
    </section>
  )
}
