'use client'

import { updateLaminate } from '@/app/actions/laminates'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { X } from 'lucide-react'
import Modal from '@/components/modal'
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
                Model No. <span className="text-red-500">*</span>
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
                Rate <span className="text-neutral-400 dark:text-neutral-500">(Optional)</span>
              </label>
              <input
                type="text"
                id="rate"
                name="rate"
                maxLength={60}
                autoComplete="off"
                defaultValue={rateInputValue(laminate)}
                className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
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
                defaultValue={laminate.discount || ''}
                className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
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
              defaultValue={laminate.description}
              className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand resize-none"
              placeholder="Describe the laminate details"
            />
          </div>

          {/* Photo */}
          <div>
            <label className="block text-sm font-medium mb-2">
              Photos <span className="text-neutral-400 dark:text-neutral-500">(Optional)</span>
            </label>
            <PhotoInput
              newFiles={photoFiles}
              onNewFiles={setPhotoFiles}
              existingPaths={existingPaths}
              onExistingPaths={setExistingPaths}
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
