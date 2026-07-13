'use client'

import { createLaminate } from '@/app/actions/laminates'
import { getPanels } from '@/app/actions/code-to-code'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Plus } from 'lucide-react'
import { todayLocal } from '@/lib/utils'
import SearchableSelect from '@/components/searchable-select'

export default function AddLaminateForm({ siteId }) {
  const [isOpen, setIsOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const router = useRouter()

  // Code-to-Code panels: each pick APPENDS panel no → Model and design code →
  // Description (comma-separated), so one entry can hold multiple panels.
  const [panels, setPanels] = useState(null)
  const [modelName, setModelName] = useState('')
  const [description, setDescription] = useState('')

  useEffect(() => {
    if (isOpen && panels === null) {
      getPanels().then(data => setPanels(Array.isArray(data) ? data : []))
    }
  }, [isOpen, panels])

  // Append `part` to a comma-separated field, skipping duplicates
  function appendCsv(current, part) {
    if (!part) return current
    const parts = String(current || '').split(',').map(s => s.trim()).filter(Boolean)
    if (parts.includes(part)) return current
    return [...parts, part].join(', ')
  }

  function handlePanelSelect(panelId) {
    if (!panelId) return
    const panel = (panels || []).find(p => p.id === panelId)
    if (panel) {
      setModelName(prev => appendCsv(prev, panel.panel_no))
      setDescription(prev => appendCsv(prev, panel.design_code))
    }
  }

  function resetFields() {
    setModelName('')
    setDescription('')
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setIsSubmitting(true)

    const formData = new FormData(e.target)
    const result = await createLaminate(siteId, formData)

    if (result.error) {
      alert('Error adding laminate: ' + result.error)
      setIsSubmitting(false)
    } else {
      e.target.reset()
      resetFields()
      setIsSubmitting(false)
      setIsOpen(false)
      router.refresh()
    }
  }

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        className="flex items-center gap-2 bg-brand text-brand-contrast px-5 py-2.5 rounded-xl font-medium hover:bg-brand-dark transition-colors"
      >
        <Plus size={20} />
        Add Laminate Entry
      </button>
    )
  }

  return (
    <div className="bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-6">
      <h3 className="font-semibold mb-4">Add New Laminate Entry</h3>
      
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Optional Code-to-Code panel picker: fills Model + Description below */}
        {(panels === null || panels.length > 0) && (
          <div>
            <label className="block text-sm font-medium mb-2">
              From Code to Code <span className="text-neutral-400 dark:text-neutral-500">(Optional)</span>
            </label>
            <SearchableSelect
              value=""
              onChange={handlePanelSelect}
              placeholder={panels === null ? 'Loading panels...' : 'Search panel no. or design code...'}
              options={(panels || []).map(p => ({
                value: p.id,
                label: `${p.panel_no} — ${p.design_code}${p.creditor?.name ? ` (${p.creditor.name})` : ''}`,
              }))}
            />
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
              Pick one or more panels — each adds its panel no. to Model and its design code to Description, separated by commas.
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Room */}
          <div>
            <label htmlFor="room" className="block text-sm font-medium mb-2">
              Room <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              id="room"
              name="room"
              required
              className="w-full px-4 py-3 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
              placeholder="e.g., Living Room, Bedroom 1"
            />
          </div>

          {/* Model Name */}
          <div>
            <label htmlFor="model_name" className="block text-sm font-medium mb-2">
              Laminate Model <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              id="model_name"
              name="model_name"
              required
              value={modelName}
              onChange={(e) => setModelName(e.target.value)}
              className="w-full px-4 py-3 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
              placeholder="e.g., Premium Oak"
            />
          </div>

          {/* Date */}
          <div>
            <label htmlFor="date" className="block text-sm font-medium mb-2">
              Date <span className="text-red-500">*</span>
            </label>
            <input
              type="date"
              id="date"
              name="date"
              required
              defaultValue={todayLocal()}
              className="w-full px-4 py-3 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </div>
        </div>

        {/* Description */}
        <div>
          <label htmlFor="description" className="block text-sm font-medium mb-2">
            Description <span className="text-red-500">*</span>
          </label>
          <textarea
            id="description"
            name="description"
            required
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-4 py-3 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand resize-none"
            placeholder="Describe the laminate details"
          />
        </div>

        {/* Notes */}
        <div>
          <label htmlFor="notes" className="block text-sm font-medium mb-2">
            Notes <span className="text-neutral-400 dark:text-neutral-500">(Optional)</span>
          </label>
          <textarea
            id="notes"
            name="notes"
            rows={2}
            className="w-full px-4 py-3 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand resize-none"
            placeholder="Additional notes"
          />
        </div>

        {/* Actions */}
        <div className="flex gap-3 pt-2">
          <button
            type="submit"
            disabled={isSubmitting}
            className="flex-1 bg-brand text-brand-contrast py-3 rounded-xl font-medium hover:bg-brand-dark transition-colors disabled:opacity-50"
          >
            {isSubmitting ? 'Adding...' : 'Add Entry'}
          </button>
          <button
            type="button"
            onClick={() => { resetFields(); setIsOpen(false) }}
            className="px-6 py-3 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium transition-colors"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  )
}
