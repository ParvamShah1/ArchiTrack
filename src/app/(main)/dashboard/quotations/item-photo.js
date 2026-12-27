'use client'

import { useRef, useState } from 'react'
import { Camera, X, Loader2, Images, ImagePlus } from 'lucide-react'
import Modal from '@/components/modal'
import { laminatePhotoUrl } from '@/app/(main)/dashboard/sites/[id]/laminate-photo'

export { laminatePhotoUrl as quotationPhotoUrl }

// Compress a camera/gallery image the same way laminate photos are
// (~6MB → ~150-300KB JPEG, HEIC normalized).
export async function compressPhoto(file) {
  const { default: imageCompression } = await import('browser-image-compression')
  const compressed = await imageCompression(file, {
    maxWidthOrHeight: 1280,
    maxSizeMB: 0.3,
    initialQuality: 0.7,
    fileType: 'image/jpeg',
    useWebWorker: true,
  })
  return new File([compressed], 'photo.jpg', { type: 'image/jpeg' })
}

/**
 * One photo per quotation line.
 *
 * item.photo_path    — stored path (site laminate photo or an earlier upload)
 * item.photoFile     — new File chosen in this session (uploaded on save)
 * item.photoPreview  — object URL for photoFile
 * item.photoOptions  — paths of the site entry's photos to pick from
 *
 * onChange(patch) merges into the item.
 */
export function ItemPhoto({ item, onChange, size = 'md' }) {
  const cameraRef = useRef(null)
  const galleryRef = useRef(null)
  const [busy, setBusy] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)

  const src = item.photoPreview || (item.photo_path ? laminatePhotoUrl(item.photo_path) : null)
  const options = item.photoOptions || []
  const canPick = options.length > 1
  const dims = size === 'sm' ? 'w-12 h-12 max-md:h-[44px] max-md:w-[44px]' : 'w-16 h-16'

  async function handleFile(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    try {
      const compressed = await compressPhoto(file)
      if (item.photoPreview) URL.revokeObjectURL(item.photoPreview)
      onChange({ photoFile: compressed, photoPreview: URL.createObjectURL(compressed), photo_path: null })
    } catch (err) {
      console.error('Photo compression failed:', err)
      alert('Could not process the photo. Please try another image.')
    } finally {
      setBusy(false)
    }
  }

  function clear() {
    if (item.photoPreview) URL.revokeObjectURL(item.photoPreview)
    onChange({ photoFile: null, photoPreview: null, photo_path: null })
  }

  function choose(path) {
    if (item.photoPreview) URL.revokeObjectURL(item.photoPreview)
    onChange({ photoFile: null, photoPreview: null, photo_path: path })
    setPickerOpen(false)
  }

  const currentIdx = item.photo_path ? options.indexOf(item.photo_path) : -1

  return (
    <div className="flex items-center gap-2">
      {/* Separate inputs: capture= forces the camera on phones, so the gallery needs its own */}
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" onChange={handleFile} className="hidden" />
      <input ref={galleryRef} type="file" accept="image/*" onChange={handleFile} className="hidden" />

      {src ? (
        <div className="relative flex-shrink-0">
          <button
            type="button"
            onClick={() => canPick ? setPickerOpen(true) : cameraRef.current?.click()}
            title={canPick ? 'Choose a different site photo' : 'Retake photo'}
            className={`${dims} rounded-lg overflow-hidden border border-neutral-200 dark:border-neutral-700 block`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" className="w-full h-full object-cover" />
          </button>
          {canPick && currentIdx >= 0 && (
            <span className="absolute -bottom-1 -left-1 px-1.5 py-0.5 rounded-full bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 text-[10px] font-semibold shadow">
              {currentIdx + 1}/{options.length}
            </span>
          )}
          <button
            type="button"
            onClick={clear}
            aria-label="Remove photo"
            className="absolute -top-1.5 -right-1.5 w-6 h-6 inline-flex items-center justify-center bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 rounded-full shadow"
          >
            <X size={12} />
          </button>
        </div>
      ) : (
        <>
          <button
            type="button"
            onClick={() => cameraRef.current?.click()}
            disabled={busy}
            className={`${dims} flex-shrink-0 rounded-lg border border-dashed border-neutral-300 dark:border-neutral-600 inline-flex flex-col items-center justify-center text-neutral-500 dark:text-neutral-400 hover:border-brand hover:text-brand transition-colors disabled:opacity-50`}
            title="Take a photo"
          >
            {busy ? <Loader2 size={18} className="animate-spin" /> : <Camera size={18} />}
            {size !== 'sm' && <span className="text-[10px] mt-0.5">Camera</span>}
          </button>
          <button
            type="button"
            onClick={() => galleryRef.current?.click()}
            disabled={busy}
            className={`${dims} flex-shrink-0 rounded-lg border border-dashed border-neutral-300 dark:border-neutral-600 inline-flex flex-col items-center justify-center text-neutral-500 dark:text-neutral-400 hover:border-brand hover:text-brand transition-colors disabled:opacity-50`}
            title="Choose from gallery"
          >
            <ImagePlus size={18} />
            {size !== 'sm' && <span className="text-[10px] mt-0.5">Gallery</span>}
          </button>
        </>
      )}

      {src && (
        <button
          type="button"
          onClick={() => cameraRef.current?.click()}
          disabled={busy}
          className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-neutral-500 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-white/10 disabled:opacity-50"
          title="Take a new photo"
        >
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Camera size={16} />}
        </button>
      )}
      {src && (
        <button
          type="button"
          onClick={() => galleryRef.current?.click()}
          disabled={busy}
          className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-neutral-500 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-white/10 disabled:opacity-50"
          title="Choose from gallery"
        >
          <ImagePlus size={16} />
        </button>
      )}

      {pickerOpen && (
        <Modal onClose={() => setPickerOpen(false)}>
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold flex items-center gap-2"><Images size={18} /> Site photos</h3>
            <button type="button" onClick={() => setPickerOpen(false)} aria-label="Close"
              className="inline-flex items-center justify-center w-11 h-11 -m-2 text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 rounded-lg">
              <X size={18} />
            </button>
          </div>
          <p className="text-sm max-md:text-[13px] max-md:leading-[1.35] text-neutral-500 dark:text-neutral-400 mb-3">Tap the photo to use for this line.</p>
          <div className="grid grid-cols-3 gap-3">
            {options.map((path, i) => (
              <button
                key={path}
                type="button"
                onClick={() => choose(path)}
                className={`relative aspect-square rounded-lg overflow-hidden border-2 ${path === item.photo_path ? 'border-brand' : 'border-transparent'}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={laminatePhotoUrl(path)} alt="" className="w-full h-full object-cover" />
                <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded-full bg-black/60 text-white text-[10px]">{i + 1}</span>
              </button>
            ))}
          </div>
        </Modal>
      )}
    </div>
  )
}
