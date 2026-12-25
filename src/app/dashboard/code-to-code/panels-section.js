'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createPanel, updatePanel, deletePanel } from '@/app/actions/code-to-code'
import { Plus, Pencil, Trash2, X, Upload, Download } from 'lucide-react'
import { useEnterNavigation } from '@/lib/hooks/use-enter-navigation'
import Modal from '@/components/modal'
import SearchInput from '@/app/components/search-input'
import Pagination from '@/app/components/pagination'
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
    if (!confirm(`Delete panel "${panel.panel_no}"?`)) return false

    const result = await deletePanel(panel.id)
    if (result.error) {
      alert('Error: ' + result.error)
      return false
    }
    router.refresh()
    return true
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <SearchInput
          placeholder="Search panel number or design code"
          paramKey="panel_q"
          pageParam="panel_page"
          className="w-full md:w-80"
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={openAddModal}
            disabled={!!blockedReason}
            className="btn btn-primary md:order-last"
            title={blockedReason}
          >
            <Plus size={20} />
            Panel
          </button>
          <button
            type="button"
            onClick={() => setShowImport(true)}
            disabled={!!blockedReason}
            className="btn btn-secondary"
            title={blockedReason || 'Add or update many panels from one Excel file'}
          >
            <Upload size={18} />
            Import Excel
          </button>
          <button
            type="button"
            onClick={() => downloadPanelsTemplate({ categories, creditors })}
            className="btn btn-secondary"
            title="Download an Excel template with the expected columns"
          >
            <Download size={18} />
            Template
          </button>
        </div>
      </div>

      {(missingCreditors || missingCategories) && (
        <p className="status-warn">
          {missingCreditors
            ? 'Add at least one creditor before adding panels.'
            : 'Add at least one panel category in Settings before adding panels.'}
        </p>
      )}

      {panels.length === 0 ? (
        <p className="muted py-8 text-center">
          {hasSearch ? 'No panels match your search.' : 'No panels added yet.'}
        </p>
      ) : (
        <>
          {/* Phone: rows. Tapping one opens the edit dialog, which also holds Delete. */}
          <div className="list-card md:hidden">
            {panels.map(panel => (
              <button
                key={panel.id}
                type="button"
                onClick={() => openEditModal(panel)}
                className="row w-full text-left"
              >
                <span className="flex-1 min-w-0 flex flex-col gap-px">
                  <span className="row-title">{panel.panel_no}</span>
                  <span className="row-sub">
                    {panel.design_code}{panel.category?.name ? `, ${panel.category.name}` : ''}
                  </span>
                </span>
                <span className="row-value shrink-0">{formatPrice(panel.sales_price)}</span>
              </button>
            ))}
          </div>

          <div className="card overflow-hidden hidden md:block">
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Your panel</th>
                    <th>Design code</th>
                    <th>Category</th>
                    <th className="num">Sales price</th>
                    <th className="num">Purchase price</th>
                    <th>Creditor</th>
                    <th className="num">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {panels.map(panel => (
                    <tr key={panel.id}>
                      <td className="font-semibold">{panel.panel_no}</td>
                      <td>{panel.design_code}</td>
                      <td className="muted">{panel.category?.name || '—'}</td>
                      <td className="num font-semibold">{formatPrice(panel.sales_price)}</td>
                      <td className="num">{formatPrice(panel.purchase_price)}</td>
                      <td className="muted">{panel.creditor?.name || '—'}</td>
                      <td>
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(panel)}
                            aria-label={`Edit panel ${panel.panel_no}`}
                            className="btn-icon-plain"
                          >
                            <Pencil size={18} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(panel)}
                            aria-label={`Delete panel ${panel.panel_no}`}
                            className="btn-icon-plain text-red-700 dark:text-red-400"
                          >
                            <Trash2 size={18} />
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

      {showImport && (
        <PanelsImportModal
          onClose={() => setShowImport(false)}
          onDownloadTemplate={() => downloadPanelsTemplate({ categories, creditors })}
        />
      )}

      {showModal && (
        <Modal onClose={closeModal} panelClassName="bg-white dark:bg-neutral-900 rounded-[20px] p-5 md:p-6 max-w-md w-full max-h-[90dvh] overflow-y-auto">
          <div className="flex justify-between items-center gap-3 mb-4">
            <h3 className="text-xl font-semibold">
              {editingPanel ? 'Edit panel' : 'Add panel'}
            </h3>
            <button type="button" onClick={closeModal} aria-label="Close" className="btn-icon-plain -mr-2">
              <X size={22} />
            </button>
          </div>

          <form onSubmit={handleSubmit} onKeyDown={handleEnterNav} className="flex flex-col gap-4">
            <div>
              <label htmlFor="panel_no" className="field-label">Panel number</label>
              <input
                type="text"
                id="panel_no"
                name="panel_no"
                required
                defaultValue={editingPanel?.panel_no || ''}
                className="field"
                placeholder="Your shop's panel code"
              />
            </div>

            <div>
              <label htmlFor="design_code" className="field-label">Design code</label>
              <input
                type="text"
                id="design_code"
                name="design_code"
                required
                defaultValue={editingPanel?.design_code || ''}
                className="field"
                placeholder="Company design code"
              />
            </div>

            <fieldset>
              <legend className="field-label">Category</legend>
              <div className="flex flex-wrap gap-2">
                {categories.map(category => (
                  <label
                    key={category.id}
                    className="chip has-[:checked]:bg-neutral-950 has-[:checked]:text-white has-[:checked]:border-neutral-950 dark:has-[:checked]:bg-neutral-50 dark:has-[:checked]:text-neutral-950 dark:has-[:checked]:border-neutral-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand"
                  >
                    <input
                      type="radio"
                      name="category_id"
                      value={category.id}
                      required
                      defaultChecked={editingPanel?.category_id === category.id}
                      className="sr-only"
                    />
                    {category.name}
                  </label>
                ))}
              </div>
            </fieldset>

            <div>
              <label htmlFor="creditor_id" className="field-label">Creditor</label>
              <select
                id="creditor_id"
                name="creditor_id"
                required
                defaultValue={editingPanel?.creditor_id || ''}
                className="field"
              >
                <option value="">Select a creditor</option>
                {creditors.map(creditor => (
                  <option key={creditor.id} value={creditor.id}>{creditor.name}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="sales_price" className="field-label">Sales price (optional)</label>
                <input
                  type="number"
                  id="sales_price"
                  name="sales_price"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  defaultValue={editingPanel?.sales_price ?? ''}
                  className="field tabular-nums"
                  placeholder="0.00"
                />
              </div>

              <div>
                <label htmlFor="purchase_price" className="field-label">Purchase price (optional)</label>
                <input
                  type="number"
                  id="purchase_price"
                  name="purchase_price"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  defaultValue={editingPanel?.purchase_price ?? ''}
                  className="field tabular-nums"
                  placeholder="0.00"
                />
              </div>
            </div>

            <div className="flex flex-col gap-2.5 pt-1">
              <button type="submit" disabled={isSubmitting} className="btn btn-primary btn-lg w-full">
                {isSubmitting ? 'Saving...' : 'Save panel'}
              </button>
              <button type="button" onClick={closeModal} className="btn btn-secondary w-full">
                Cancel
              </button>
              {editingPanel && (
                <button
                  type="button"
                  onClick={async () => { if (await handleDelete(editingPanel)) closeModal() }}
                  className="btn btn-danger w-full"
                >
                  Delete panel
                </button>
              )}
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
