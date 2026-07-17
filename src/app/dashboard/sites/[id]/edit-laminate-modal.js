'use client'

import { updateLaminate } from '@/app/actions/laminates'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { X } from 'lucide-react'
import Modal from '@/components/modal'
import { PhotoInput, laminatePhotoUrl } from './laminate-photo'

export default function EditLaminateModal({ laminate, siteId, onClose }) {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [photoFile, setPhotoFile] = useState(null)
  const [removePhoto, setRemovePhoto] = useState(false)
  const router = useRouter()

  async function handleSubmit(e) {
    e.preventDefault()
    setIsSubmitting(true)

    const formData = new FormData(e.target)
    if (photoFile) formData.set('photo', photoFile)
    if (removePhoto && !photoFile) formData.set('remove_photo', 'true')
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
    <Modal onClose={onClose} panelClassName="bg-white dark:bg-neutral-900 rounded-2xl p-6 max-w-2xl w-full max-h-[90dvh] overflow-y-auto">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-xl font-bold text-brand">Edit Laminate Entry</h3>
          <button
            onClick={onClose}
            className="p-2 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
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
                defaultValue={laminate.room}
                required
                className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
                placeholder="e.g., Living Room"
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
                defaultValue={laminate.model_name}
                className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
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
                defaultValue={laminate.date}
                className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
              />
            </div>

            {/* Rate */}
            <div>
              <label htmlFor="rate" className="block text-sm font-medium mb-2">
                Rate (₹) <span className="text-neutral-400 dark:text-neutral-500">(Optional)</span>
              </label>
              <input
                type="number"
                id="rate"
                name="rate"
                min="0"
                step="0.01"
                defaultValue={laminate.rate ?? ''}
                className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
                placeholder="e.g., 1250"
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
              defaultValue={laminate.description}
              className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand resize-none"
              placeholder="Describe the laminate details"
            />
          </div>

          {/* Photo */}
          <div>
            <label className="block text-sm font-medium mb-2">
              Photo <span className="text-neutral-400 dark:text-neutral-500">(Optional)</span>
            </label>
            <PhotoInput
              photoFile={photoFile}
              onChange={setPhotoFile}
              existingUrl={!removePhoto ? laminatePhotoUrl(laminate.photo_path) : null}
              onRemoveExisting={() => setRemovePhoto(true)}
            />
            {removePhoto && !photoFile && (
              <p className="text-xs text-red-600 dark:text-red-400 mt-1">
                Photo will be removed when you update. <button type="button" className="underline" onClick={() => setRemovePhoto(false)}>Undo</button>
              </p>
            )}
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
              defaultValue={laminate.notes || ''}
              className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand resize-none"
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
              {isSubmitting ? 'Updating...' : 'Update Entry'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-3 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium transition-colors"
            >
              Cancel
            </button>
          </div>
        </form>
    </Modal>
  )
}
