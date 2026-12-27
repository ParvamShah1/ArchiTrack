'use client'

import { useCan } from '@/components/permissions-context'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createCreditorProduct, updateCreditorProduct, deleteCreditorProduct } from '@/app/actions/creditors'
import { Plus, Edit, Trash2, X } from 'lucide-react'
import { useEnterNavigation } from '@/lib/hooks/use-enter-navigation'
import Modal from '@/classic/components/modal'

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

  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100">Products</h2>
        {can('creditors.create') && (
        <button
          onClick={openAdd}
          className="flex items-center gap-2 bg-brand text-brand-contrast px-4 py-2 rounded-xl font-medium hover:bg-brand-dark transition-colors text-sm"
        >
          <Plus size={16} />
          Add Product
        </button>
        )}
      </div>

      {products.length === 0 ? (
        <div className="text-center py-12 text-neutral-500 dark:text-neutral-400 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-2xl">
          No products yet. Click &ldquo;Add Product&rdquo; to start the price list.
        </div>
      ) : (
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800">
                <tr>
                  <th className="text-left px-6 py-3 text-sm font-semibold text-neutral-700 dark:text-neutral-300">Product</th>
                  <th className="text-right px-6 py-3 text-sm font-semibold text-neutral-700 dark:text-neutral-300">Rate</th>
                  <th className="text-right px-6 py-3 text-sm font-semibold text-neutral-700 dark:text-neutral-300">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {products.map(p => (
                  <tr key={p.id} className="hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors">
                    <td className="px-6 py-4 font-medium text-neutral-900 dark:text-neutral-100">{p.name}</td>
                    <td className="px-6 py-4 text-right tabular-nums text-neutral-700 dark:text-neutral-300">
                      ₹ {Number(p.rate).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex justify-end gap-1">
                        {can('creditors.edit') && (
                        <button
                          onClick={() => openEdit(p)}
                          className="p-2.5 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg transition-colors"
                        >
                          <Edit size={16} />
                        </button>
                        )}
                        {can('creditors.delete') && (
                        <button
                          onClick={() => handleDelete(p)}
                          className="p-2.5 text-red-600 dark:text-red-400 hover:bg-red-50 rounded-lg transition-colors"
                        >
                          <Trash2 size={16} />
                        </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showModal && (
        <Modal onClose={closeModal} panelClassName="bg-white dark:bg-neutral-900 rounded-2xl p-6 max-w-md w-full max-h-[90dvh] overflow-y-auto">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-bold text-brand">
                {editing ? 'Edit Product' : 'Add Product'}
              </h3>
              <button onClick={closeModal} className="p-2 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg transition-colors">
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSubmit} onKeyDown={handleEnterNav} className="space-y-4">
              <div>
                <label htmlFor="name" className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                  Product Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  id="name"
                  name="name"
                  required
                  defaultValue={editing?.name || ''}
                  className="w-full px-4 py-3 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
                  placeholder="e.g. 8x4 18mm Plywood"
                />
              </div>
              <div>
                <label htmlFor="rate" className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                  Rate (₹) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  id="rate"
                  name="rate"
                  required
                  min="0"
                  step="0.01"
                  defaultValue={editing?.rate ?? ''}
                  className="w-full px-4 py-3 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
                  placeholder="0.00"
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 bg-brand text-brand-contrast py-3 rounded-xl font-medium hover:bg-brand-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? (editing ? 'Updating...' : 'Adding...') : (editing ? 'Update Product' : 'Add Product')}
                </button>
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-6 py-3 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium transition-colors"
                >
                  Cancel
                </button>
              </div>
            </form>
        </Modal>
      )}
    </div>
  )
}
