'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createCreditor, updateCreditor, deleteCreditor } from '@/app/actions/creditors'
import { Plus, Edit, Trash2, X, ChevronRight } from 'lucide-react'
import { useEnterNavigation } from '@/lib/hooks/use-enter-navigation'
import Modal from '@/components/modal'
import { useCan } from '@/components/permissions-context'
import SearchInput from '@/app/components/search-input'
import Pagination from '@/app/components/pagination'
import ScreenHeader from '@/components/ui/screen-header'

export default function CreditorsList({ creditors, currentPage, totalCount, pageSize, hasSearch }) {
  const can = useCan()
  const canEdit = can('creditors.edit')
  const canDelete = can('creditors.delete')
  const router = useRouter()
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState(null)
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
      router.refresh()
    }
  }

  async function handleDelete(c) {
    if (!confirm(`Delete creditor "${c.name}"? This also deletes their product price list and any panels tied to them.`)) return
    const result = await deleteCreditor(c.id)
    if (result.error) alert('Error: ' + result.error)
    else router.refresh()
  }

  const canCreate = can('creditors.create')
  const canLedger = can('creditors.ledger')

  return (
    <div>
      <ScreenHeader title="Creditors">
        {canCreate && (
          <>
            <button
              type="button"
              onClick={openAdd}
              aria-label="New creditor"
              className="inline-grid place-items-center shrink-0 w-[46px] h-[46px] rounded-full bg-brand text-brand-contrast hover:bg-brand-dark transition-colors md:hidden"
            >
              <Plus size={24} />
            </button>
            <button type="button" onClick={openAdd} className="btn btn-primary hidden md:inline-flex">
              <Plus size={20} />
              New creditor
            </button>
          </>
        )}
      </ScreenHeader>

      <SearchInput placeholder="Search creditors" paramKey="q" pageParam="page" className="w-full md:w-80 mb-4" />

      {creditors.length === 0 ? (
        <p className="muted py-4">
          {hasSearch ? 'No creditors match your search.' : 'No creditors added yet.'}
        </p>
      ) : (
        <>
          {/* Phone: rows. The row opens the creditor; edit and delete sit at its end. */}
          <div className="list-card md:hidden">
            {creditors.map(c => (
              <div key={c.id} className="row !gap-0">
                <Link href={`/dashboard/creditors/${c.id}`} className="flex-1 min-w-0 flex flex-col gap-px py-1">
                  <span className="row-title">{c.name}</span>
                  {(c.phone || c.gstin) && (
                    <span className="row-sub break-words">{[c.phone, c.gstin].filter(Boolean).join(', ')}</span>
                  )}
                </Link>
                {canEdit && (
                  <button type="button" onClick={() => openEdit(c)} aria-label={`Edit ${c.name}`} className="btn-icon-plain">
                    <Edit size={20} />
                  </button>
                )}
                {canDelete && (
                  <button type="button" onClick={() => handleDelete(c)} aria-label={`Delete ${c.name}`} className="btn-icon-plain text-red-700 dark:text-red-400">
                    <Trash2 size={20} />
                  </button>
                )}
                <Link href={`/dashboard/creditors/${c.id}`} aria-hidden="true" tabIndex={-1} className="grid place-items-center w-7 h-11 -mr-1.5 muted">
                  <ChevronRight size={20} />
                </Link>
              </div>
            ))}
          </div>

          {/* Computer: table */}
          <div className="card overflow-hidden hidden md:block">
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Phone</th>
                    <th>GSTIN</th>
                    <th className="num">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {creditors.map(c => (
                    <tr key={c.id}>
                      <td className="font-semibold">
                        <Link href={`/dashboard/creditors/${c.id}`} className="hover:underline underline-offset-[3px]">{c.name}</Link>
                      </td>
                      <td className="muted whitespace-nowrap">{c.phone || '—'}</td>
                      <td className="muted">{c.gstin || '—'}</td>
                      <td>
                        <div className="flex justify-end items-center gap-1">
                          {canLedger && (
                            <Link href={`/dashboard/creditors/${c.id}/payments`} className="btn btn-ghost btn-sm">Payments</Link>
                          )}
                          {canEdit && (
                            <button type="button" onClick={() => openEdit(c)} title="Edit creditor" aria-label={`Edit ${c.name}`} className="btn-icon-plain">
                              <Edit size={18} />
                            </button>
                          )}
                          {canDelete && (
                            <button type="button" onClick={() => handleDelete(c)} title="Delete creditor" aria-label={`Delete ${c.name}`} className="btn-icon-plain text-red-700 dark:text-red-400">
                              <Trash2 size={18} />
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
        <Modal onClose={closeModal} panelClassName="bg-white dark:bg-neutral-900 rounded-[22px] p-5 md:p-6 max-w-md w-full max-h-[90dvh] overflow-y-auto">
          <div className="flex justify-between items-center gap-3 mb-5">
            <h2 className="text-xl font-semibold">{editing ? 'Edit creditor' : 'New creditor'}</h2>
            <button type="button" onClick={closeModal} aria-label="Close" className="btn-icon-plain -mr-2">
              <X size={22} />
            </button>
          </div>
          <form onSubmit={handleSubmit} onKeyDown={handleEnterNav} className="flex flex-col gap-4">
            <div>
              <label htmlFor="name" className="field-label">Creditor name</label>
              <input type="text" id="name" name="name" required defaultValue={editing?.name || ''} className="field" />
            </div>
            <div>
              <label htmlFor="phone" className="field-label">Phone number (optional)</label>
              <input type="tel" id="phone" name="phone" defaultValue={editing?.phone || ''} className="field" />
            </div>
            <div>
              <label htmlFor="gstin" className="field-label">GSTIN (optional)</label>
              <input type="text" id="gstin" name="gstin" defaultValue={editing?.gstin || ''} className="field uppercase" maxLength={15} />
            </div>
            <div className="flex flex-col-reverse md:flex-row md:justify-end gap-2.5 pt-2">
              <button type="button" onClick={closeModal} className="btn btn-secondary">Cancel</button>
              <button type="submit" disabled={isSubmitting} className="btn btn-primary">
                {isSubmitting ? 'Saving…' : 'Save creditor'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
