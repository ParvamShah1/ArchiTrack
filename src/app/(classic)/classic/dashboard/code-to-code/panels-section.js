'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createPanel, updatePanel, deletePanel } from '@/app/actions/code-to-code'
import { Plus, Edit, Trash2, X, Upload, Download } from 'lucide-react'
import { useEnterNavigation } from '@/lib/hooks/use-enter-navigation'
import Modal from '@/classic/components/modal'
import SearchInput from '@/classic/app-components/search-input'
import Pagination from '@/classic/app-components/pagination'
import PanelsImportModal, { downloadPanelsTemplate } from './panels-import-modal'

// Prices are optional, so a panel saved before the field existed shows a dash.
function formatPrice(value) {
  if (value === null || value === undefined || value === '') return '—'
  return `₹${Number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export default function PanelsSection({ panels, creditors, categories, currentPage, totalCount, pageSize, hasSearch }) {
  const router = useRouter()
  const [showModal, setShowModal] = useState(false)
  const [showImport, setShowImport] = useState(false)
  const [editingPanel, setEditingPanel] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const handleEnterNav = useEnterNavigation()

  // A panel needs both a creditor and a category, so block adding until each exists.
  const missingCreditors = creditors.length === 0
  const missingCategories = categories.length === 0
  const blockedReason = missingCreditors
    ? 'Add a creditor first'
    : missingCategories
      ? 'Add a panel category in Settings first'
      : ''


  function openAddModal() {
    setEditingPanel(null)
    setShowModal(true)
  }

  function openEditModal(panel) {
    setEditingPanel(panel)
    setShowModal(true)
  }

  function closeModal() {
    setShowModal(false)
    setEditingPanel(null)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setIsSubmitting(true)

    const formData = new FormData(e.target)
    const result = editingPanel
      ? await updatePanel(editingPanel.id, formData)
      : await createPanel(formData)

    if (result.error) {
      alert('Error: ' + result.error)
      setIsSubmitting(false)
    } else {
      setIsSubmitting(false)
      closeModal()
      router.refresh()
    }
  }

  async function handleDelete(panel) {
    if (!confirm(`Delete panel "${panel.panel_no}"?`)) return

    const result = await deletePanel(panel.id)
    if (result.error) {
      alert('Error: ' + result.error)
    } else {
      router.refresh()
    }
  }

  return (
    <div>
      <div className="flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center mb-6">
        <SearchInput
          placeholder="Search by panel no or design code..."
          paramKey="panel_q"
          pageParam="panel_page"
          className="w-full sm:w-72"
        />
        <div className="flex flex-wrap gap-2 w-full sm:w-auto">
          <button
            onClick={() => downloadPanelsTemplate({ categories, creditors })}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-medium border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors"
            title="Download an Excel template with the expected columns"
          >
            <Download size={18} />
            Template
          </button>
          <button
            onClick={() => setShowImport(true)}
            disabled={!!blockedReason}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-medium border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            title={blockedReason || 'Bulk add or update panels from an Excel file'}
          >
            <Upload size={18} />
            Import Excel
          </button>
          <button
            onClick={openAddModal}
            disabled={!!blockedReason}
            className="flex items-center gap-2 bg-brand text-brand-contrast px-5 py-2.5 rounded-xl font-medium hover:bg-brand-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            title={blockedReason}
          >
            <Plus size={18} />
            Add Panel
          </button>
        </div>
      </div>

      {(missingCreditors || missingCategories) && (
        <div className="text-center py-8 text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-xl mb-6">
          {missingCreditors
            ? 'Add at least one creditor before creating panels.'
            : 'Add at least one panel category in Settings before creating panels.'}
        </div>
      )}

      {panels.length === 0 ? (
        <div className="text-center py-12 text-neutral-500 dark:text-neutral-400">
          {hasSearch ? 'No panels match your search.' : 'No panels added yet. Click "Add Panel" to get started.'}
        </div>
      ) : (
        <>
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800">
                  <tr>
                    <th className="text-left px-6 py-3 text-sm font-semibold text-neutral-700 dark:text-neutral-300">Panel No</th>
                    <th className="text-left px-6 py-3 text-sm font-semibold text-neutral-700 dark:text-neutral-300">Design Code</th>
                    <th className="text-left px-6 py-3 text-sm font-semibold text-neutral-700 dark:text-neutral-300">Category</th>
                    <th className="text-right px-6 py-3 text-sm font-semibold text-neutral-700 dark:text-neutral-300">Sales Price</th>
                    <th className="text-right px-6 py-3 text-sm font-semibold text-neutral-700 dark:text-neutral-300">Purchase Price</th>
                    <th className="text-left px-6 py-3 text-sm font-semibold text-neutral-700 dark:text-neutral-300">Creditor</th>
                    <th className="text-right px-6 py-3 text-sm font-semibold text-neutral-700 dark:text-neutral-300">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {panels.map(panel => (
                    <tr key={panel.id} className="hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors">
                      <td className="px-6 py-4 font-medium text-neutral-900 dark:text-neutral-100">{panel.panel_no}</td>
                      <td className="px-6 py-4 text-neutral-700 dark:text-neutral-300">{panel.design_code}</td>
                      <td className="px-6 py-4 text-neutral-600 dark:text-neutral-400">{panel.category?.name || '—'}</td>
                      <td className="px-6 py-4 text-right tabular-nums text-neutral-700 dark:text-neutral-300">{formatPrice(panel.sales_price)}</td>
                      <td className="px-6 py-4 text-right tabular-nums text-neutral-700 dark:text-neutral-300">{formatPrice(panel.purchase_price)}</td>
                      <td className="px-6 py-4 text-neutral-600 dark:text-neutral-400">{panel.creditor?.name || '—'}</td>
                      <td className="px-6 py-4">
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => openEditModal(panel)}
                            className="p-2.5 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg transition-colors"
                          >
                            <Edit size={16} />
                          </button>
                          <button
                            onClick={() => handleDelete(panel)}
                            className="p-2.5 text-red-600 dark:text-red-400 hover:bg-red-50 rounded-lg transition-colors"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <Pagination currentPage={currentPage} totalCount={totalCount} pageSize={pageSize} pageParam="panel_page" />
        </>
      )}

      {showImport && <PanelsImportModal onClose={() => setShowImport(false)} />}

      {showModal && (
        <Modal onClose={closeModal} panelClassName="bg-white dark:bg-neutral-900 rounded-2xl p-6 max-w-md w-full max-h-[90dvh] overflow-y-auto">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-bold text-brand">
                {editingPanel ? 'Edit Panel' : 'Add Panel'}
              </h3>
              <button onClick={closeModal} className="p-2 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg transition-colors">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} onKeyDown={handleEnterNav} className="space-y-4">
              <div>
                <label htmlFor="panel_no" className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                  Panel No <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  id="panel_no"
                  name="panel_no"
                  required
                  defaultValue={editingPanel?.panel_no || ''}
                  className="w-full px-4 py-3 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
                  placeholder="Shop panel code"
                />
              </div>

              <div>
                <label htmlFor="design_code" className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                  Design Code <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  id="design_code"
                  name="design_code"
                  required
                  defaultValue={editingPanel?.design_code || ''}
                  className="w-full px-4 py-3 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
                  placeholder="Company design code"
                />
              </div>

              <div>
                <label htmlFor="category_id" className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                  Category <span className="text-red-500">*</span>
                </label>
                <select
                  id="category_id"
                  name="category_id"
                  required
                  defaultValue={editingPanel?.category_id || ''}
                  className="w-full px-4 py-3 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
                >
                  <option value="">Select a category</option>
                  {categories.map(category => (
                    <option key={category.id} value={category.id}>{category.name}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="sales_price" className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                    Sales Price
                  </label>
                  <input
                    type="number"
                    id="sales_price"
                    name="sales_price"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    defaultValue={editingPanel?.sales_price ?? ''}
                    className="w-full px-4 py-3 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
                    placeholder="0.00"
                  />
                </div>

                <div>
                  <label htmlFor="purchase_price" className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                    Purchase Price
                  </label>
                  <input
                    type="number"
                    id="purchase_price"
                    name="purchase_price"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    defaultValue={editingPanel?.purchase_price ?? ''}
                    className="w-full px-4 py-3 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
                    placeholder="0.00"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="creditor_id" className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                  Creditor <span className="text-red-500">*</span>
                </label>
                <select
                  id="creditor_id"
                  name="creditor_id"
                  required
                  defaultValue={editingPanel?.creditor_id || ''}
                  className="w-full px-4 py-3 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
                >
                  <option value="">Select a creditor</option>
                  {creditors.map(creditor => (
                    <option key={creditor.id} value={creditor.id}>{creditor.name}</option>
                  ))}
                </select>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 bg-brand text-brand-contrast py-3 rounded-xl font-medium hover:bg-brand-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? (editingPanel ? 'Updating...' : 'Adding...') : (editingPanel ? 'Update Panel' : 'Add Panel')}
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
