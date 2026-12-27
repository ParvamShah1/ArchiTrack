'use client'

import { updateLaminate } from '@/app/actions/laminates'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import PhoneScreen from '../phone-screen'
import { PhotoInput, laminatePhotoPaths } from './laminate-photo'
import { rateInputValue } from '@/lib/laminate-rate'

export default function EditLaminateModal({ laminate, siteId, onClose }) {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [photoFiles, setPhotoFiles] = useState([])
  const [existingPaths, setExistingPaths] = useState(() => laminatePhotoPaths(laminate))
  const router = useRouter()

  async function handleSubmit(e) {
    e.preventDefault()
    setIsSubmitting(true)

    const formData = new FormData(e.target)
    formData.set('keep_photo_paths', JSON.stringify(existingPaths))
    photoFiles.forEach(f => formData.append('photos', f))
    const result = await updateLaminate(laminate.id, siteId, formData)

    if (result.error) {
      alert('Error updating laminate: ' + result.error)
      setIsSubmitting(false)
    } else {
      router.refresh()
      onClose()
    }
  }

  return (
    <PhoneScreen
      onClose={onClose}
      keepOpen
      title="Edit laminate"
      sub={laminate.model_name}
      footer={
        <button type="submit" form="edit-laminate" disabled={isSubmitting} className="btn btn-primary btn-lg w-full">
          {isSubmitting ? 'Saving...' : 'Save laminate'}
        </button>
      }
    >
        <form id="edit-laminate" onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-4 md:grid md:grid-cols-2">
            <div>
              <label htmlFor="room" className="field-label">Room</label>
              <input
                type="text"
                id="room"
                name="room"
                defaultValue={laminate.room}
                required
                className="field"
                placeholder="Living room"
              />
            </div>

            <div>
              <label htmlFor="model_name" className="field-label">Model number</label>
              <input
                type="text"
                id="model_name"
                name="model_name"
                required
                defaultValue={laminate.model_name}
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
                defaultValue={rateInputValue(laminate)}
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
                defaultValue={laminate.date}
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
              defaultValue={laminate.description}
              className="field resize-none"
            />
          </div>

          <div>
            <p className="field-label">Add photo (optional)</p>
            <PhotoInput
              newFiles={photoFiles}
              onNewFiles={setPhotoFiles}
              existingPaths={existingPaths}
              onExistingPaths={setExistingPaths}
            />
          </div>

          <div>
            <label htmlFor="notes" className="field-label">Notes (optional)</label>
            <textarea
              id="notes"
              name="notes"
              rows={2}
              defaultValue={laminate.notes || ''}
              className="field resize-none"
            />
          </div>
        </form>
    </PhoneScreen>
  )
}
