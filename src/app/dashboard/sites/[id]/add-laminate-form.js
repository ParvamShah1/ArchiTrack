'use client'

import { createLaminate } from '@/app/actions/laminates'
import { getPanels } from '@/app/actions/code-to-code'
import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { Plus } from 'lucide-react'
import { todayLocal } from '@/lib/utils'
import SearchableSelect from '@/components/searchable-select'
import { PhotoInput } from './laminate-photo'

const NEW_ROOM = '__new__'

export default function AddLaminateForm({ siteId, existingRooms = [], openWithRoom = null }) {
  const [isOpen, setIsOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const router = useRouter()
  const formRef = useRef(null)

  // Room: pick an existing room of this site, or add a new one
  const [roomChoice, setRoomChoice] = useState(existingRooms.length === 0 ? NEW_ROOM : '')
  const [customRoom, setCustomRoom] = useState('')
  const resolvedRoom = roomChoice === NEW_ROOM ? customRoom.trim() : roomChoice

  // "Add laminate to <room>" from the room list: open the form pre-filled
  useEffect(() => {
    if (openWithRoom?.room) {
      setIsOpen(true)
      setRoomChoice(openWithRoom.room)
      setCustomRoom('')
      requestAnimationFrame(() => {
        formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      })
    }
  }, [openWithRoom])

  // Code-to-Code panels: each pick APPENDS panel no → Model and design code →
  // Description (comma-separated), so one entry can hold multiple panels.
  const [panels, setPanels] = useState(null)
  const [modelName, setModelName] = useState('')
  const [description, setDescription] = useState('')
  const [photoFiles, setPhotoFiles] = useState([])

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
    setPhotoFiles([])
    setRoomChoice(existingRooms.length === 0 ? NEW_ROOM : '')
    setCustomRoom('')
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!resolvedRoom) {
      alert('Please select a room or add a new one')
      return
    }
    setIsSubmitting(true)

    const formData = new FormData(e.target)
    formData.set('room', resolvedRoom)
    photoFiles.forEach(f => formData.append('photos', f))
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
        onClick={() => {
          // Main button starts a NEW room (existing rooms have their own
          // "Add laminate to <room>" button in the list below)
          setRoomChoice(NEW_ROOM)
          setCustomRoom('')
          setIsOpen(true)
        }}
        className="flex items-center gap-2 bg-brand text-brand-contrast px-5 py-2.5 rounded-xl font-medium hover:bg-brand-dark transition-colors"
      >
        <Plus size={20} />
        Add Room
      </button>
    )
  }

  return (
    <div ref={formRef} className="bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 sm:p-6 scroll-mt-20">
      <h3 className="font-semibold mb-4">
        {roomChoice !== NEW_ROOM && roomChoice ? `Add Laminate to ${roomChoice}` : 'Add Room'}
      </h3>
      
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
          {/* Room — pick an existing room or add a new one */}
          <div>
            <label htmlFor="room" className="block text-sm font-medium mb-2">
              Room <span className="text-red-500">*</span>
            </label>
            {existingRooms.length > 0 && (
              <SearchableSelect
                value={roomChoice}
                onChange={(v) => { setRoomChoice(v || ''); if (v !== NEW_ROOM) setCustomRoom('') }}
                placeholder="Select room..."
                options={[
                  ...existingRooms.map(r => ({ value: r, label: r })),
                  { value: NEW_ROOM, label: '+ Add new room…' },
                ]}
              />
            )}
            {roomChoice === NEW_ROOM && (
              <input
                type="text"
                id="room"
                required
                value={customRoom}
                onChange={(e) => setCustomRoom(e.target.value)}
                className={`w-full px-4 py-3 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand ${existingRooms.length > 0 ? 'mt-2' : ''}`}
                placeholder="e.g., Living Room, Bedroom 1"
              />
            )}
          </div>

          {/* Model Name */}
          <div>
            <label htmlFor="model_name" className="block text-sm font-medium mb-2">
              Model No. <span className="text-red-500">*</span>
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

          {/* Rate */}
          <div>
            <label htmlFor="rate" className="block text-sm font-medium mb-2">
              Rate <span className="text-neutral-400 dark:text-neutral-500">(Optional)</span>
            </label>
            <input
              type="text"
              id="rate"
              name="rate"
              maxLength={60}
              autoComplete="off"
              className="w-full px-4 py-3 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
              placeholder="e.g., 120/sqft or 1250 per sheet"
            />
          </div>

          {/* Discount */}
          <div>
            <label htmlFor="discount" className="block text-sm font-medium mb-2">
              Discount <span className="text-neutral-400 dark:text-neutral-500">(Optional)</span>
            </label>
            <input
              type="text"
              id="discount"
              name="discount"
              maxLength={40}
              autoComplete="off"
              className="w-full px-4 py-3 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
              placeholder="e.g., 10%"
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

        {/* Photos */}
        <div>
          <label className="block text-sm font-medium mb-2">
            Photos <span className="text-neutral-400 dark:text-neutral-500">(Optional)</span>
          </label>
          <PhotoInput newFiles={photoFiles} onNewFiles={setPhotoFiles} />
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
