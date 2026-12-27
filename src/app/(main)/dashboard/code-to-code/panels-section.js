'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createPanel, updatePanel, deletePanel } from '@/app/actions/code-to-code'
import Link from 'next/link'
import { Plus, Pencil, Trash2, Download } from 'lucide-react'
import { useEnterNavigation } from '@/lib/hooks/use-enter-navigation'
import ScreenHeader from '@/components/ui/screen-header'
import PhoneScreen from '../sites/phone-screen'
import SearchButton from '@/components/ui/phone-search'
import { Figure, FactRow, gridBtn, btnGrid, headerBtn } from '../sites/ui'
import SearchInput from '@/app/components/search-input'
import Pagination from '@/app/components/pagination'
import PanelsImportModal, { downloadPanelsTemplate } from './panels-import-modal'

// Prices are optional, so a panel saved before the field existed shows a dash.
function formatPrice(value) {
  if (value === null || value === undefined || value === '') return '—'
  return `₹${Number(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
}

// Up to this many creditors show as chips in the form, more as a dropdown
const MAX_CREDITOR_CHIPS = 8

/** One of a few choices in a form, sent as `name`. */
function RadioChips({ label, name, options, selected }) {
  return (
    <fieldset className="min-w-0">
      <legend className="section-title mb-2.5">{label}</legend>
      <div className="chips">
        {options.map(o => (
          <label
            key={o.id}
            className="chip has-[:checked]:bg-neutral-950 has-[:checked]:text-white has-[:checked]:border-neutral-950 dark:has-[:checked]:bg-neutral-50 dark:has-[:checked]:text-neutral-950 dark:has-[:checked]:border-neutral-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand"
          >
            <input type="radio" name={name} value={o.id} required defaultChecked={selected === o.id} className="sr-only" />
            {o.name}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

// The panels list and its forms. `children` is the order being built: beside
// the table on a computer, a screen of its own on a phone (when `orderOpen`).
export default function PanelsSection({ orderOpen, panels, creditors, categories, canEditCategories, currentPage, totalCount, pageSize, hasSearch, search = '', category = '', cart, onAddToOrder, startImport = false, children }) {
  const router = useRouter()
  const [showModal, setShowModal] = useState(false)
  const [showImport, setShowImport] = useState(startImport && creditors.length > 0 && categories.length > 0)
  const [editingPanel, setEditingPanel] = useState(null)
  const [openPanel, setOpenPanel] = useState(null)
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
    setOpenPanel(null)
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

  const inOrder = (panel) => cart.some(item => item.panel.id === panel.id)
  const templateBtn = (className, icon) => (
    <button
      type="button"
      onClick={() => downloadPanelsTemplate({ categories, creditors })}
      className={className}
      title="Download an Excel template with the expected columns"
    >
      {icon}
      Template
    </button>
  )
  const importBtn = (className, icon) => (
    <button
      type="button"
      onClick={() => setShowImport(true)}
      disabled={!!blockedReason}
      className={className}
      title={blockedReason || 'Add or update many panels from one Excel file'}
    >
      {icon}
      Import Excel
    </button>
  )

  return (
    <div>
      <div className={`md:hidden ${orderOpen ? 'hidden' : ''}`}>
        <ScreenHeader back="/dashboard/stock" title="Panels">
          <SearchButton />
          <button type="button" onClick={openAddModal} disabled={!!blockedReason} title={blockedReason} className={headerBtn}>
            <Plus size={20} />
            Panel
          </button>
        </ScreenHeader>
      </div>
      <div className="hidden md:flex flex-wrap items-center justify-between gap-x-6 gap-y-3 mb-5">
        <div>
          <h1 className="page-title">Your panel numbers and design codes</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <SearchInput placeholder="Search panels" paramKey="panel_q" pageParam="panel_page" className="w-[300px]" />
          {importBtn('btn btn-secondary', <Download size={18} />)}
          <button type="button" onClick={openAddModal} disabled={!!blockedReason} title={blockedReason} className="btn btn-secondary">
            <Plus size={20} />
            Add panel
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1.78fr)_minmax(340px,1fr)] lg:gap-[18px] lg:items-start">
        <div className={`${orderOpen ? 'hidden md:flex' : 'flex'} flex-col gap-4 min-w-0`}>
          <SearchInput placeholder="Search panels" paramKey="panel_q" pageParam="panel_page" className="md:hidden" />

          {categories.length > 1 && (
            <nav className="tabs md:flex-wrap" aria-label="Category">
              {[{ id: '', name: 'All' }, ...categories].map(c => {
                const q = new URLSearchParams({ ...(search && { panel_q: search }), ...(c.id && { category: c.id }) })
                return (
                  <Link key={c.id || 'all'} href={`/dashboard/code-to-code${q.size ? `?${q}` : ''}`} prefetch={false} aria-current={category === c.id ? 'page' : undefined} className="tab">{c.name}</Link>
                )
              })}
            </nav>
          )}

          {(missingCreditors || missingCategories) && (
            <p className="status-warn">
              {missingCreditors
                ? 'Add at least one creditor before adding panels.'
                : 'Add at least one panel category in Settings before adding panels.'}
            </p>
          )}

          {panels.length === 0 && (
            <p className="muted py-8 text-center">
              {hasSearch ? 'No panels match your search.' : 'No panels added yet.'}
            </p>
          )}

          {/* Phone: rows. Tapping one opens the panel. */}
          {panels.length > 0 && (
            <div className="list-card md:hidden">
              {panels.map(panel => (
                <button key={panel.id} type="button" onClick={() => setOpenPanel(panel)} className="row w-full text-left">
                  <span className="flex-1 min-w-0 flex flex-col gap-px">
                    <span className="row-title">{panel.panel_no}</span>
                    <span className="row-sub break-words">{[panel.design_code, panel.category?.name].filter(Boolean).join(', ')}</span>
                  </span>
                  <span className="row-value shrink-0">{formatPrice(panel.sales_price)}</span>
                </button>
              ))}
            </div>
          )}

          {/* Computer: table */}
          <section className="hidden md:block card overflow-hidden">
            <div className="flex items-center justify-between gap-5 min-h-[56px] max-md:min-h-[52px] px-5">
              <h2 className="text-[17px] max-md:text-[15px] font-semibold">All panels</h2>
              <div className="flex gap-5">
                {templateBtn('link')}
                {canEditCategories && <Link href="/dashboard/settings?tab=code" className="link">Categories</Link>}
                <Link href="/dashboard/code-to-code?view=history" className="link">Order history</Link>
              </div>
            </div>
            {panels.length > 0 && (
              <div className="overflow-x-auto">
                <table className="tbl [&_th]:px-3 [&_td]:px-3 [&_td]:py-1.5 [&_th:first-child]:pl-5 [&_td:first-child]:pl-5">
                  <thead>
                    <tr>
                      <th>Your panel</th>
                      <th>Design code</th>
                      <th>Category</th>
                      <th>Creditor</th>
                      <th className="num">Purchase</th>
                      <th className="num">Sale price</th>
                      <th><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {panels.map(panel => (
                      <tr key={panel.id}>
                        <td className="font-semibold">{panel.panel_no}</td>
                        <td>{panel.design_code}</td>
                        <td>{panel.category?.name || '—'}</td>
                        <td>{panel.creditor?.name || '—'}</td>
                        <td className="num">{formatPrice(panel.purchase_price)}</td>
                        <td className="num">{formatPrice(panel.sales_price)}</td>
                        <td>
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => onAddToOrder(panel)}
                              disabled={inOrder(panel)}
                              aria-label={`Add ${panel.panel_no} to the order`}
                              title={inOrder(panel) ? 'In the order' : 'Add to order'}
                              className="btn-icon-plain"
                            >
                              <Plus size={18} />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(panel)}
                              aria-label={`Edit panel ${panel.panel_no}`}
                              title="Edit"
                              className="btn-icon-plain"
                            >
                              <Pencil size={18} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(panel)}
                              aria-label={`Delete panel ${panel.panel_no}`}
                              title="Delete"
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
            )}
          </section>

          <Pagination currentPage={currentPage} totalCount={totalCount} pageSize={pageSize} pageParam="panel_page" />

          <div className={`${btnGrid} md:hidden`}>
            <Link href="/dashboard/code-to-code?view=order" className={gridBtn}>
              {cart.length > 0 ? `Order panels (${cart.length})` : 'Order panels'}
            </Link>
            {importBtn(gridBtn)}
            <Link href="/dashboard/code-to-code?view=history" className={gridBtn}>Order history</Link>
            {canEditCategories && <Link href="/dashboard/settings?tab=code" className={gridBtn}>Categories</Link>}
            {templateBtn(gridBtn)}
          </div>
        </div>

        {children}
      </div>

      {openPanel && (
        <PhoneScreen onClose={() => setOpenPanel(null)} title={openPanel.panel_no} sub={openPanel.creditor?.name} actions={<SearchButton />}>
          <Figure label="Design code" value={openPanel.design_code} />
          <button
            type="button"
            onClick={() => {
              if (inOrder(openPanel) || onAddToOrder(openPanel)) {
                setOpenPanel(null)
                router.push('/dashboard/code-to-code?view=order')
              }
            }}
            className="btn btn-primary btn-lg !h-14 max-md:!h-[46px] w-full"
          >
            {inOrder(openPanel) ? 'Open the order' : 'Add to order'}
          </button>
          <div className="list-card">
            <FactRow label="Category" value={openPanel.category?.name || '—'} />
            <FactRow label="Sales price" value={formatPrice(openPanel.sales_price)} />
            <FactRow label="Purchase price" value={formatPrice(openPanel.purchase_price)} />
            <FactRow label="Creditor" value={openPanel.creditor?.name || '—'} />
          </div>
          <div className={btnGrid}>
            <button type="button" onClick={() => openEditModal(openPanel)} className={gridBtn}>Edit</button>
            <button
              type="button"
              onClick={async () => { if (await handleDelete(openPanel)) setOpenPanel(null) }}
              className={`${gridBtn} !text-red-700 dark:!text-red-400`}
            >
              Delete
            </button>
          </div>
        </PhoneScreen>
      )}

      {showImport && (
        <PanelsImportModal
          onClose={() => { setShowImport(false); if (startImport) window.history.replaceState(null, '', '/dashboard/code-to-code') }}
          onDownloadTemplate={() => downloadPanelsTemplate({ categories, creditors })}
        />
      )}

      {showModal && (
        <PhoneScreen
          onClose={closeModal}
          keepOpen
          disabled={isSubmitting}
          title={editingPanel ? 'Edit panel' : 'Add panel'}
          footer={
            <button type="submit" form="panel-form" disabled={isSubmitting} className="btn btn-primary btn-lg w-full">
              {isSubmitting ? 'Saving...' : 'Save panel'}
            </button>
          }
        >
          <form id="panel-form" onSubmit={handleSubmit} onKeyDown={handleEnterNav} className="flex flex-col gap-4">
            <div>
              <label htmlFor="panel_no" className="field-label">Panel number</label>
              <input
                type="text"
                id="panel_no"
                name="panel_no"
                required
                defaultValue={editingPanel?.panel_no || ''}
                className="field"
                placeholder="Your shop code"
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
                placeholder="Company code"
              />
            </div>

            <RadioChips label="Category" name="category_id" options={categories} selected={editingPanel?.category_id} />

            {creditors.length <= MAX_CREDITOR_CHIPS ? (
              <RadioChips label="Creditor" name="creditor_id" options={creditors} selected={editingPanel?.creditor_id} />
            ) : (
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
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                />
              </div>
            </div>
          </form>
        </PhoneScreen>
      )}
    </div>
  )
}
