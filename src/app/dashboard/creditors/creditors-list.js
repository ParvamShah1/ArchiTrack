'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createCreditor, updateCreditor, deleteCreditor } from '@/app/actions/creditors'
import { Plus, Edit, Trash2, X, Phone, ChevronRight, Wallet } from 'lucide-react'
import { useEnterNavigation } from '@/lib/hooks/use-enter-navigation'
import Modal from '@/components/modal'
import { useCan } from '@/components/permissions-context'
import SearchInput from '@/app/components/search-input'
import Pagination from '@/app/components/pagination'
import AccountingFields from '../customers/accounting-fields'

export default function CreditorsList({ creditors, currentPage, totalCount, pageSize, hasSearch, accounting = null, editFirst = null, billPurchaseId = null }) {
  const can = useCan()
  const canEdit = can('creditors.edit')
  const canDelete = can('creditors.delete')
  const router = useRouter()
  const [showModal, setShowModal] = useState(!!editFirst && canEdit)
  const [editing, setEditing] = useState(canEdit ? editFirst : null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const handleEnterNav = useEnterNavigation()

  function openAdd() {
    setEditing(null)
    setShowModal(true)
  }

  function openEdit(c) {
    setEditing(c)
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
      ? await updateCreditor(editing.id, formData)
      : await createCreditor(formData)
    if (result.error) {
      alert('Error: ' + result.error)
      setIsSubmitting(false)
    } else {
      setIsSubmitting(false)
      closeModal()
      if (billPurchaseId && editing?.id === editFirst?.id && formData.get('is_accounting') === 'true') {
        router.push(`/dashboard/accounting/purchase/create?purchase=${encodeURIComponent(billPurchaseId)}`)
        return
      }
      router.refresh()
    }
  }

  async function handleDelete(c) {
    if (!confirm(`Delete creditor "${c.name}"? This also deletes their product price list and any panels tied to them.`)) return
    const result = await deleteCreditor(c.id)
    if (result.error) alert('Error: ' + result.error)
    else router.refresh()
  }

  return (
    <div>
      <div className="flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center mb-6">
        <SearchInput placeholder="Search creditors..." paramKey="q" pageParam="page" className="w-full sm:w-72" />
        {can('creditors.create') && (
        <button
          onClick={openAdd}
          className="flex items-center justify-center gap-2 w-full sm:w-auto bg-brand text-brand-contrast px-5 py-2.5 rounded-xl font-medium hover:bg-brand-dark transition-colors"
        >
          <Plus size={18} />
          Add Creditor
        </button>
        )}
      </div>

      {creditors.length === 0 ? (
        <div className="text-center py-12 text-neutral-500 dark:text-neutral-400">
          {hasSearch ? 'No creditors match your search.' : 'No creditors added yet. Click "Add Creditor" to get started.'}
        </div>
      ) : (
        <>
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-hidden">
            {/* Mobile: stacked cards */}
            <div className="md:hidden divide-y divide-neutral-200 dark:divide-neutral-800">
              {creditors.map(c => (
                <div key={c.id} className="p-4 space-y-2">
                  <Link href={`/dashboard/creditors/${c.id}`} className="font-medium text-neutral-900 dark:text-neutral-100 hover:text-brand inline-flex items-center gap-1">
                    {c.name}
                    <ChevronRight size={14} className="opacity-60" />
                  </Link>
                  <div className="text-sm text-neutral-600 dark:text-neutral-400 space-y-0.5">
                    {c.phone && (
                      <p className="flex items-center gap-1.5"><Phone size={14} />{c.phone}</p>
                    )}
                    {c.gstin && <p className="font-mono">{c.gstin}</p>}
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    {can('creditors.ledger') && (
                    <Link
                      href={`/dashboard/creditors/${c.id}/payments`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-lg transition-colors"
                    >
                      <Wallet size={15} />
                      Payments
                    </Link>
                    )}
                    <div className="flex-1" />
                    {canEdit && (
                      <button
                        onClick={() => openEdit(c)}
                        title="Edit creditor"
                        className="inline-flex items-center justify-center w-11 h-11 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg transition-colors"
                      >
                        <Edit size={17} />
                      </button>
                    )}
                    {canDelete && (
                      <button
                        onClick={() => handleDelete(c)}
                        title="Delete creditor"
                        className="inline-flex items-center justify-center w-11 h-11 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg transition-colors"
                      >
                        <Trash2 size={17} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop: table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full">
                <thead className="bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800">
                  <tr>
                    <th className="text-left px-6 py-3 text-sm font-semibold text-neutral-700 dark:text-neutral-300">Name</th>
                    <th className="text-left px-6 py-3 text-sm font-semibold text-neutral-700 dark:text-neutral-300">Phone</th>
                    <th className="text-left px-6 py-3 text-sm font-semibold text-neutral-700 dark:text-neutral-300">GSTIN</th>
                    <th className="text-right px-6 py-3 text-sm font-semibold text-neutral-700 dark:text-neutral-300">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {creditors.map(c => (
                    <tr key={c.id} className="hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors">
                      <td className="px-6 py-4 font-medium text-neutral-900 dark:text-neutral-100">
                        <Link href={`/dashboard/creditors/${c.id}`} className="hover:text-brand inline-flex items-center gap-1">
                          {c.name}
                          <ChevronRight size={14} className="opacity-60" />
                        </Link>
                      </td>
                      <td className="px-6 py-4 text-neutral-600 dark:text-neutral-400">
                        {c.phone ? (
                          <span className="flex items-center gap-1.5">
                            <Phone size={14} />
                            {c.phone}
                          </span>
                        ) : (
                          <span className="text-neutral-400 dark:text-neutral-500">—</span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-neutral-600 dark:text-neutral-400 font-mono text-sm">
                        {c.gstin || <span className="text-neutral-400 dark:text-neutral-500">—</span>}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex justify-end gap-2 items-center">
                          {can('creditors.ledger') && (
                          <Link
                            href={`/dashboard/creditors/${c.id}/payments`}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg transition-colors"
                          >
                            <Wallet size={15} />
                            Payments
                          </Link>
                          )}
                          {canEdit && (
                            <button
                              onClick={() => openEdit(c)}
                              title="Edit creditor"
                              className="inline-flex items-center justify-center w-9 h-9 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg transition-colors"
                            >
                              <Edit size={15} />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              onClick={() => handleDelete(c)}
                              title="Delete creditor"
                              className="inline-flex items-center justify-center w-9 h-9 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg transition-colors"
                            >
                              <Trash2 size={15} />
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
          <Pagination currentPage={currentPage} totalCount={totalCount} pageSize={pageSize} pageParam="page" />
        </>
      )}

      {showModal && (
        <Modal onClose={closeModal} panelClassName="bg-white dark:bg-neutral-900 rounded-2xl p-6 max-w-lg w-full max-h-[90dvh] overflow-y-auto">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-bold text-brand">
                {editing ? 'Edit Creditor' : 'Add Creditor'}
              </h3>
              <button onClick={closeModal} className="p-2 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg transition-colors">
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSubmit} onKeyDown={handleEnterNav} className="space-y-4">
              <div>
                <label htmlFor="name" className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                  Creditor Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  id="name"
                  name="name"
                  required
                  defaultValue={editing?.name || ''}
                  className="w-full px-4 py-3 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
                  placeholder="Enter creditor name"
                />
              </div>
              <div>
                <label htmlFor="phone" className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                  Phone
                </label>
                <input
                  type="tel"
                  id="phone"
                  name="phone"
                  defaultValue={editing?.phone || ''}
                  className="w-full px-4 py-3 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
                  placeholder="Enter phone number"
                />
              </div>
              <div>
                <label htmlFor="gstin" className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                  GSTIN
                </label>
                <input
                  type="text"
                  id="gstin"
                  name="gstin"
                  defaultValue={editing?.gstin || ''}
                  className="w-full px-4 py-3 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand uppercase"
                  placeholder="Optional"
                  maxLength={15}
                />
              </div>
              {accounting && (
                <AccountingFields
                  supplier
                  customer={editing}
                  showBalance={accounting.showBalance}
                  todayStr={accounting.todayStr}
                  openingBalance={editing?.accounting_ob_type ? {
                    balance_type: editing.accounting_ob_type,
                    amount: editing.accounting_ob_amount,
                    as_on_date: editing.accounting_ob_date,
                  } : null}
                />
              )}
              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 bg-brand text-brand-contrast py-3 rounded-xl font-medium hover:bg-brand-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? (editing ? 'Updating...' : 'Adding...') : (editing ? 'Update Creditor' : 'Add Creditor')}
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
