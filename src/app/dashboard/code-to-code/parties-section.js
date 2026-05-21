'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createParty, updateParty, deleteParty } from '@/app/actions/code-to-code'
import { Plus, Edit, Trash2, X, Search, Phone } from 'lucide-react'
import { useEscapeKey } from '@/lib/hooks/use-escape-key'
import { useEnterNavigation } from '@/lib/hooks/use-enter-navigation'

export default function PartiesSection({ parties }) {
  const router = useRouter()
  const [search, setSearch] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [editingParty, setEditingParty] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const handleEnterNav = useEnterNavigation()

  useEscapeKey(closeModal, showModal)

  const filtered = parties.filter(party =>
    party.name.toLowerCase().includes(search.toLowerCase())
  )

  function openAddModal() {
    setEditingParty(null)
    setShowModal(true)
  }

  function openEditModal(party) {
    setEditingParty(party)
    setShowModal(true)
  }

  function closeModal() {
    setShowModal(false)
    setEditingParty(null)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setIsSubmitting(true)

    const formData = new FormData(e.target)
    const result = editingParty
      ? await updateParty(editingParty.id, formData)
      : await createParty(formData)

    if (result.error) {
      alert('Error: ' + result.error)
      setIsSubmitting(false)
    } else {
      setIsSubmitting(false)
      closeModal()
      router.refresh()
    }
  }

  async function handleDelete(party) {
    if (!confirm(`Delete "${party.name}"? This will also delete all panels linked to this party.`)) return

    const result = await deleteParty(party.id)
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
            placeholder="Search parties..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-neutral-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
          />
        </div>
        <button
          onClick={openAddModal}
          className="flex items-center gap-2 bg-brand text-white px-5 py-2.5 rounded-xl font-medium hover:bg-brand-dark transition-colors"
        >
          <Plus size={18} />
          Add Party
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="text-center py-12 text-neutral-500">
          {search ? 'No parties match your search.' : 'No parties added yet. Click "Add Party" to get started.'}
        </div>
      ) : (
        <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-neutral-50 border-b border-neutral-200">
                <tr>
                  <th className="text-left px-6 py-3 text-sm font-semibold text-neutral-700">Name</th>
                  <th className="text-left px-6 py-3 text-sm font-semibold text-neutral-700">Phone</th>
                  <th className="text-right px-6 py-3 text-sm font-semibold text-neutral-700">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {filtered.map(party => (
                  <tr key={party.id} className="hover:bg-neutral-50 transition-colors">
                    <td className="px-6 py-4 font-medium text-neutral-900">{party.name}</td>
                    <td className="px-6 py-4 text-neutral-600">
                      {party.phone ? (
                        <span className="flex items-center gap-1.5">
                          <Phone size={14} />
                          {party.phone}
                        </span>
                      ) : (
                        <span className="text-neutral-400">—</span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex justify-end gap-1">
                        <button
                          onClick={() => openEditModal(party)}
                          className="p-2 text-neutral-600 hover:bg-neutral-100 rounded-lg transition-colors"
                        >
                          <Edit size={16} />
                        </button>
                        <button
                          onClick={() => handleDelete(party)}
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
                {editingParty ? 'Edit Party' : 'Add Party'}
              </h3>
              <button onClick={closeModal} className="p-2 hover:bg-neutral-100 rounded-lg transition-colors">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} onKeyDown={handleEnterNav} className="space-y-4">
              <div>
                <label htmlFor="name" className="block text-sm font-medium text-neutral-700 mb-1.5">
                  Party Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  id="name"
                  name="name"
                  required
                  defaultValue={editingParty?.name || ''}
                  className="w-full px-4 py-3 bg-white border border-neutral-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
                  placeholder="Enter party name"
                />
              </div>

              <div>
                <label htmlFor="phone" className="block text-sm font-medium text-neutral-700 mb-1.5">
                  Phone
                </label>
                <input
                  type="tel"
                  id="phone"
                  name="phone"
                  defaultValue={editingParty?.phone || ''}
                  className="w-full px-4 py-3 bg-white border border-neutral-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
                  placeholder="Enter phone number"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 bg-brand text-white py-3 rounded-xl font-medium hover:bg-brand-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? (editingParty ? 'Updating...' : 'Adding...') : (editingParty ? 'Update Party' : 'Add Party')}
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
