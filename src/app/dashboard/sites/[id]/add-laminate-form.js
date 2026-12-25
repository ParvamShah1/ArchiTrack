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

export default function AddLaminateForm({ siteId, existingRooms = [], openWithRoom = null, actions = null }) {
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

  // The site's button row: Add (hidden while the form is open), then the
  // buttons handed in by the page (Share PDF, Edit site)
  const buttonRow = (
    <div className="flex flex-wrap gap-2.5 mb-5">
      {!isOpen && (
        <button
          type="button"
          onClick={() => {
            // Main button starts a NEW room (existing rooms have their own
            // "Add laminate" button in the list below)
            setRoomChoice(NEW_ROOM)
            setCustomRoom('')
            setIsOpen(true)
          }}
          className="btn btn-primary"
        >
          <Plus size={20} />
          Add
        </button>
      )}
      {actions}
    </div>
  )

  if (!isOpen) return buttonRow

  return (
    <>
    {buttonRow}
    <div ref={formRef} className="card p-4 md:p-6 mb-6 scroll-mt-20">
      <h3 className="text-[19px] font-semibold leading-tight mb-4 break-words">
        {roomChoice !== NEW_ROOM && roomChoice ? `Add laminate to ${roomChoice}` : 'Add laminate'}
      </h3>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {/* Optional Code-to-Code panel picker: fills Model + Description below */}
        {(panels === null || panels.length > 0) && (
          <div>
            <label className="field-label">From Code to Code (optional)</label>
            <SearchableSelect
              value=""
              onChange={handlePanelSelect}
              placeholder={panels === null ? 'Loading panels...' : 'Search panel no. or design code'}
              options={(panels || []).map(p => ({
                value: p.id,
                label: `${p.panel_no} — ${p.design_code}${p.creditor?.name ? ` (${p.creditor.name})` : ''}`,
              }))}
            />
            <p className="page-sub mt-1.5">
              Each panel you pick adds its panel no. to Model and its design code to Description.
            </p>
          </div>
        )}

        {/* Room: pick one of this site's rooms or name a new one */}
        <div>
          <label htmlFor="room" className="field-label">Room</label>
          {existingRooms.length > 0 && (
            <div className="chips" role="group" aria-label="Room">
              {existingRooms.map(r => (
                <button
                  key={r}
                  type="button"
                  className="chip"
                  aria-pressed={roomChoice === r}
                  onClick={() => { setRoomChoice(r); setCustomRoom('') }}
                >
                  {r}
                </button>
              ))}
              <button
                type="button"
                className="chip"
                aria-pressed={roomChoice === NEW_ROOM}
                onClick={() => setRoomChoice(NEW_ROOM)}
              >
                <Plus size={18} />
                New room
              </button>
            </div>
          )}
          {roomChoice === NEW_ROOM && (
            <input
              type="text"
              id="room"
              required
              value={customRoom}
              onChange={(e) => setCustomRoom(e.target.value)}
              className={`field ${existingRooms.length > 0 ? 'mt-2.5' : ''}`}
              placeholder="Living room, Bedroom 1"
            />
          )}
        </div>

        <div className="flex flex-col gap-4 md:grid md:grid-cols-3">
          <div>
            <label htmlFor="model_name" className="field-label">Model number</label>
            <input
              type="text"
              id="model_name"
              name="model_name"
              required
              value={modelName}
              onChange={(e) => setModelName(e.target.value)}
              className="field"
            />
          </div>

          <div>
            <label htmlFor="rate" className="field-label">Rate (optional)</label>
            <input
              type="text"
              id="rate"
              name="rate"
              maxLength={60}
              autoComplete="off"
              className="field"
              placeholder="120/sqft or 1250 per sheet"
            />
          </div>

          <div>
            <label htmlFor="date" className="field-label">Date</label>
            <input
              type="date"
              id="date"
              name="date"
              required
              defaultValue={todayLocal()}
              className="field"
            />
          </div>
        </div>

        <div>
          <label htmlFor="description" className="field-label">Description</label>
          <textarea
            id="description"
            name="description"
            required
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="field resize-none"
          />
        </div>

        <div>
          <p className="field-label">Photos (optional)</p>
          <PhotoInput newFiles={photoFiles} onNewFiles={setPhotoFiles} />
        </div>

        <div>
          <label htmlFor="notes" className="field-label">Notes (optional)</label>
          <textarea
            id="notes"
            name="notes"
            rows={2}
            className="field resize-none"
          />
        </div>

        <div className="flex flex-wrap gap-2.5 pt-1">
          <button type="submit" disabled={isSubmitting} className="btn btn-primary flex-1 md:flex-none">
            {isSubmitting ? 'Adding...' : 'Add laminate'}
          </button>
          <button
            type="button"
            onClick={() => { resetFields(); setIsOpen(false) }}
            className="btn btn-secondary"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
    </>
  )
}
