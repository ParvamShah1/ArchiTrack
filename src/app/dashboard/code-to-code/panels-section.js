'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createPanel, updatePanel, deletePanel } from '@/app/actions/code-to-code'
import { Plus, Edit, Trash2, X, Search } from 'lucide-react'
import { useEscapeKey } from '@/lib/hooks/use-escape-key'
import { useEnterNavigation } from '@/lib/hooks/use-enter-navigation'

export default function PanelsSection({ panels, parties }) {
  const router = useRouter()
  const [search, setSearch] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [editingPanel, setEditingPanel] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const handleEnterNav = useEnterNavigation()

  useEscapeKey(closeModal, showModal)

  const filtered = panels.filter(panel => {
    const q = search.toLowerCase()
    return (
      panel.panel_no.toLowerCase().includes(q) ||
      panel.design_code.toLowerCase().includes(q) ||
      panel.party?.name?.toLowerCase().includes(q)
    )
  })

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
        <div className="relative w-full sm:w-72">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
          <input
            type="text"
            placeholder="Search by panel no, design code, or party..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-neutral-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
          />
        </div>
        <button
          onClick={openAddModal}
          disabled={parties.length === 0}
          className="flex items-center gap-2 bg-brand text-white px-5 py-2.5 rounded-xl font-medium hover:bg-brand-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          title={parties.length === 0 ? 'Add a party first' : ''}
        >
          <Plus size={18} />
          Add Panel
        </button>
      </div>

      {parties.length === 0 && (
        <div className="text-center py-8 text-amber-600 bg-amber-50 border border-amber-200 rounded-xl mb-6">
          Add at least one party before creating panels.
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="text-center py-12 text-neutral-500">
          {search ? 'No panels match your search.' : 'No panels added yet. Click "Add Panel" to get started.'}
        </div>
      ) : (
        <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-neutral-50 border-b border-neutral-200">
                <tr>
                  <th className="text-left px-6 py-3 text-sm font-semibold text-neutral-700">Panel No</th>
                  <th className="text-left px-6 py-3 text-sm font-semibold text-neutral-700">Design Code</th>
                  <th className="text-left px-6 py-3 text-sm font-semibold text-neutral-700">Party</th>
                  <th className="text-right px-6 py-3 text-sm font-semibold text-neutral-700">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {filtered.map(panel => (
                  <tr key={panel.id} className="hover:bg-neutral-50 transition-colors">
                    <td className="px-6 py-4 font-medium text-neutral-900">{panel.panel_no}</td>
                    <td className="px-6 py-4 text-neutral-700">{panel.design_code}</td>
                    <td className="px-6 py-4 text-neutral-600">{panel.party?.name || '—'}</td>
                    <td className="px-6 py-4">
                      <div className="flex justify-end gap-1">
                        <button
                          onClick={() => openEditModal(panel)}
                          className="p-2 text-neutral-600 hover:bg-neutral-100 rounded-lg transition-colors"
                        >
                          <Edit size={16} />
                        </button>
                        <button
                          onClick={() => handleDelete(panel)}
                          className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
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
      )}

      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-bold text-brand">
                {editingPanel ? 'Edit Panel' : 'Add Panel'}
              </h3>
              <button onClick={closeModal} className="p-2 hover:bg-neutral-100 rounded-lg transition-colors">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} onKeyDown={handleEnterNav} className="space-y-4">
              <div>
                <label htmlFor="panel_no" className="block text-sm font-medium text-neutral-700 mb-1.5">
                  Panel No <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  id="panel_no"
                  name="panel_no"
                  required
                  defaultValue={editingPanel?.panel_no || ''}
                  className="w-full px-4 py-3 bg-white border border-neutral-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
                  placeholder="Shop panel code"
                />
              </div>

              <div>
                <label htmlFor="design_code" className="block text-sm font-medium text-neutral-700 mb-1.5">
                  Design Code <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  id="design_code"
                  name="design_code"
                  required
                  defaultValue={editingPanel?.design_code || ''}
                  className="w-full px-4 py-3 bg-white border border-neutral-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
                  placeholder="Company design code"
                />
              </div>

              <div>
                <label htmlFor="party_id" className="block text-sm font-medium text-neutral-700 mb-1.5">
                  Party <span className="text-red-500">*</span>
                </label>
                <select
                  id="party_id"
                  name="party_id"
                  required
                  defaultValue={editingPanel?.party_id || ''}
                  className="w-full px-4 py-3 bg-white border border-neutral-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
                >
                  <option value="">Select a party</option>
                  {parties.map(party => (
                    <option key={party.id} value={party.id}>{party.name}</option>
                  ))}
                </select>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 bg-brand text-white py-3 rounded-xl font-medium hover:bg-brand-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? (editingPanel ? 'Updating...' : 'Adding...') : (editingPanel ? 'Update Panel' : 'Add Panel')}
                </button>
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-6 py-3 bg-neutral-100 hover:bg-neutral-200 rounded-xl font-medium transition-colors"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
