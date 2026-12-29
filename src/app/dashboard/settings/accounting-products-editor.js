'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { addAccountingProduct, updateAccountingProduct, deleteAccountingProduct } from '@/app/actions/accounting-products'
import { GST_UNITS, gstRateOptions } from '@/lib/gst'
import { Package, Plus, Trash2, Pencil, X } from 'lucide-react'

export default function AccountingProductsEditor({ products = [] }) {
  const router = useRouter()
  const [isOpen, setIsOpen] = useState(false)
  const [editing, setEditing] = useState(null)   // product being edited
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState(null)

  const showForm = isOpen || !!editing

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    const fd = new FormData(e.target)
    const result = editing
      ? await updateAccountingProduct(editing.id, fd)
      : await addAccountingProduct(fd)
    setSaving(false)
    if (result?.error) {
      alert('Error: ' + result.error)
    } else {
      e.target.reset()
      setIsOpen(false)
      setEditing(null)
      router.refresh()
    }
  }

  async function handleDelete(product) {
    if (!confirm(`Remove "${product.name}" from the product list?`)) return
    setBusyId(product.id)
    const result = await deleteAccountingProduct(product.id)
    setBusyId(null)
    if (result?.error) alert('Error: ' + result.error)
    else router.refresh()
  }

  function closeForm() {
    setIsOpen(false)
    setEditing(null)
  }

  const inputClass = 'w-full px-4 py-3 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand'

  return (
    <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-5">
        <div>
          <h2 className="text-xl font-bold text-brand">Products (HSN &amp; Tax)</h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
            Products used on tax invoices. Each carries its HSN/SAC code, unit and GST rate — picking one on an invoice fills them in automatically.
          </p>
        </div>
        {!showForm && (
          <button
            onClick={() => setIsOpen(true)}
            className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-4 py-2.5 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium text-sm transition-colors"
          >
            <Plus size={17} />
            Add Product
          </button>
        )}
      </div>

      {products.length === 0 && !showForm ? (
        <p className="text-sm text-neutral-500 dark:text-neutral-400 py-6 text-center">
          No products added yet. Add your first product to start raising tax invoices.
        </p>
      ) : (
        <div className="space-y-2">
          {products.map(p => (
            <div
              key={p.id}
              className="border border-neutral-200 dark:border-neutral-800 rounded-xl p-3 sm:p-4 flex items-center gap-3"
            >
              <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-neutral-100 dark:bg-white/5 hidden sm:flex items-center justify-center text-neutral-600 dark:text-neutral-300">
                <Package size={18} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-medium text-neutral-900 dark:text-neutral-100 truncate">{p.name}</div>
                <div className="text-sm text-neutral-600 dark:text-neutral-400">
                  HSN <span className="font-mono">{p.hsn_sac}</span> · {p.unit} · {Number(p.gst_rate)}% GST
                </div>
              </div>
              <div className="flex items-center gap-1 flex-shrink-0">
                <button
                  onClick={() => { setEditing(p); setIsOpen(false) }}
                  disabled={busyId === p.id}
                  title="Edit product"
                  className="inline-flex items-center justify-center w-11 h-11 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg transition-colors disabled:opacity-50"
                >
                  <Pencil size={17} />
                </button>
                <button
                  onClick={() => handleDelete(p)}
                  disabled={busyId === p.id}
                  title="Remove product"
                  className="inline-flex items-center justify-center w-11 h-11 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg transition-colors disabled:opacity-50"
                >
                  <Trash2 size={17} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {showForm && (
        <form
          key={editing?.id || 'new'}
          onSubmit={handleSubmit}
          className="mt-4 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 sm:p-5 bg-neutral-50 dark:bg-neutral-900 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">{editing ? 'Edit Product' : 'Add Product'}</h3>
            <button
              type="button"
              onClick={closeForm}
              className="inline-flex items-center justify-center w-9 h-9 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg transition-colors"
              aria-label="Cancel"
            >
              <X size={18} />
            </button>
          </div>

          <div>
            <label htmlFor="name" className="block text-sm font-medium mb-2">
              Product Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text" id="name" name="name" required
              defaultValue={editing?.name || ''}
              className={inputClass}
              placeholder="e.g. Century Plywood 8x4 18mm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="hsn_sac" className="block text-sm font-medium mb-2">
                HSN / SAC <span className="text-red-500">*</span>
              </label>
              <input
                type="text" id="hsn_sac" name="hsn_sac" required
                inputMode="numeric" maxLength={8}
                defaultValue={editing?.hsn_sac || ''}
                className={`${inputClass} font-mono`}
                placeholder="4412"
              />
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">4 to 8 digits</p>
            </div>
            <div>
              <label htmlFor="unit" className="block text-sm font-medium mb-2">
                Unit <span className="text-red-500">*</span>
              </label>
              <select id="unit" name="unit" required defaultValue={editing?.unit || 'NOS'} className={inputClass}>
                {GST_UNITS.map(u => <option key={u.code} value={u.code}>{u.label}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="gst_rate" className="block text-sm font-medium mb-2">
                GST Rate <span className="text-red-500">*</span>
              </label>
              <select
                id="gst_rate" name="gst_rate" required
                defaultValue={editing?.gst_rate != null ? String(Number(editing.gst_rate)) : '18'}
                className={inputClass}
              >
                {gstRateOptions(editing?.gst_rate).map(r => <option key={r} value={r}>{r}%</option>)}
              </select>
            </div>
          </div>

          <div className="flex gap-3 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 bg-brand text-brand-contrast py-3 rounded-xl font-medium hover:bg-brand-dark transition-colors disabled:opacity-50"
            >
              {saving ? 'Saving...' : editing ? 'Update Product' : 'Add Product'}
            </button>
            <button
              type="button"
              onClick={closeForm}
              className="px-6 py-3 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium transition-colors"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
