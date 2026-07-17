'use client'

import { useRef, useState } from 'react'
import { Camera, Image as ImageIcon, X, Loader2 } from 'lucide-react'
import Modal from '@/components/modal'

export function laminatePhotoUrl(path) {
  if (!path) return null
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/laminate-photos/${path}`
}

/**
 * Two buttons: "Camera" (capture="environment" — straight to the camera on
 * both platforms) and "Gallery" (no capture — the system photo picker).
 * Needed because newer Android hands accept="image/*" to the system photo
 * picker, which has NO camera option; iOS offers both either way.
 * Compresses on-device before handing the file up: ~6MB camera photo →
 * ~150-300KB JPEG. Also normalizes iOS HEIC to JPEG via the canvas re-encode.
 */
export function PhotoInput({ photoFile, onChange, existingUrl, onRemoveExisting }) {
  const cameraRef = useRef(null)
  const galleryRef = useRef(null)
  const [compressing, setCompressing] = useState(false)
  const [previewUrl, setPreviewUrl] = useState(null)

  async function handleFile(e) {
    const file = e.target.files?.[0]
    e.target.value = '' // allow re-picking the same file
    if (!file) return

    setCompressing(true)
    try {
      const { default: imageCompression } = await import('browser-image-compression')
      const compressed = await imageCompression(file, {
        maxWidthOrHeight: 1280,
        maxSizeMB: 0.3,
        initialQuality: 0.7,
        fileType: 'image/jpeg',
        useWebWorker: true,
      })
      const named = new File([compressed], 'photo.jpg', { type: 'image/jpeg' })
      if (previewUrl) URL.revokeObjectURL(previewUrl)
      setPreviewUrl(URL.createObjectURL(named))
      onChange(named)
    } catch (err) {
      alert('Could not process the photo. Please try another image.')
      console.error('Photo compression failed:', err)
    } finally {
      setCompressing(false)
    }
  }

  function clearNew() {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setPreviewUrl(null)
    onChange(null)
  }

  const showingExisting = !photoFile && existingUrl

  return (
    <div>
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFile}
        className="hidden"
      />
      <input
        ref={galleryRef}
        type="file"
        accept="image/*"
        onChange={handleFile}
        className="hidden"
      />

      {photoFile && previewUrl ? (
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={previewUrl} alt="Photo preview" className="w-16 h-16 rounded-lg object-cover border border-neutral-200 dark:border-neutral-700" />
          <button type="button" onClick={clearNew} className="text-sm text-red-600 dark:text-red-400 font-medium hover:underline">
            Remove
          </button>
        </div>
      ) : showingExisting ? (
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={existingUrl} alt="Current photo" className="w-16 h-16 rounded-lg object-cover border border-neutral-200 dark:border-neutral-700" />
          <div className="text-sm text-neutral-600 dark:text-neutral-400 space-y-0.5">
            <button type="button" onClick={() => cameraRef.current?.click()} className="block text-brand font-medium hover:underline">
              Replace — take photo
            </button>
            <button type="button" onClick={() => galleryRef.current?.click()} className="block text-brand font-medium hover:underline">
              Replace — from gallery
            </button>
            {onRemoveExisting && (
              <button type="button" onClick={onRemoveExisting} className="block text-red-600 dark:text-red-400 font-medium hover:underline">
                Remove photo
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => cameraRef.current?.click()}
            disabled={compressing}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-xl font-medium text-sm transition-colors disabled:opacity-50"
          >
            {compressing ? <Loader2 size={17} className="animate-spin" /> : <Camera size={17} />}
            {compressing ? 'Processing...' : 'Take Photo'}
          </button>
          <button
            type="button"
            onClick={() => galleryRef.current?.click()}
            disabled={compressing}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-xl font-medium text-sm transition-colors disabled:opacity-50"
          >
            <ImageIcon size={17} />
            Gallery
          </button>
        </div>
      )}
    </div>
  )
}

/**
 * Click-to-view: the image downloads only when this modal opens, so listing
 * entries costs zero photo egress.
 */
export function PhotoViewer({ path, title, onClose }) {
  const [loaded, setLoaded] = useState(false)
  const url = laminatePhotoUrl(path)
  if (!url) return null

  return (
    <Modal onClose={onClose} panelClassName="bg-white dark:bg-neutral-900 rounded-2xl p-4 max-w-lg w-full max-h-[90dvh] overflow-y-auto">
      <div className="flex justify-between items-center mb-3">
        <h3 className="font-semibold text-neutral-900 dark:text-neutral-100 truncate pr-2">{title || 'Photo'}</h3>
        <button
          onClick={onClose}
          className="p-2 -m-1 text-neutral-500 dark:text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-300"
          aria-label="Close"
        >
          <X size={20} />
        </button>
      </div>
      <div className="relative min-h-[200px] flex items-center justify-center bg-neutral-100 dark:bg-neutral-800 rounded-xl overflow-hidden">
        {!loaded && (
          <Loader2 size={28} className="animate-spin text-neutral-400 absolute" />
        )}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt={title || 'Laminate photo'}
          onLoad={() => setLoaded(true)}
          className={`w-full h-auto rounded-xl transition-opacity ${loaded ? 'opacity-100' : 'opacity-0'}`}
        />
      </div>
    </Modal>
  )
}
