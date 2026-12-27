'use client'

import { useRef, useState } from 'react'
import { Camera, Image as ImageIcon, X, Loader2, ChevronLeft, ChevronRight } from 'lucide-react'
import Modal from '@/classic/components/modal'

const MAX_PHOTOS = 8

export function laminatePhotoUrl(path) {
  if (!path) return null
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/laminate-photos/${path}`
}

// All photo paths of an entry (new array column, falling back to the legacy single)
export function laminatePhotoPaths(laminate) {
  if (laminate?.photo_paths?.length) return laminate.photo_paths
  return laminate?.photo_path ? [laminate.photo_path] : []
}

/**
 * Multi-photo picker. Two buttons — "Take Photo" (capture="environment",
 * straight to the camera; newer Android's photo picker has no camera option)
 * and "Gallery" (multi-select). Each image is compressed on-device
 * (~6MB camera photo → ~150-300KB JPEG; iOS HEIC normalized to JPEG).
 *
 * Props:
 *  - newFiles / onNewFiles: File[] of photos added in this session
 *  - existingPaths / onExistingPaths: storage paths kept on the entry (edit)
 */
export function PhotoInput({ newFiles = [], onNewFiles, existingPaths = [], onExistingPaths }) {
  const cameraRef = useRef(null)
  const galleryRef = useRef(null)
  const [compressing, setCompressing] = useState(false)
  // previews per new file (object URLs, keyed by File)
  const [previews, setPreviews] = useState(new Map())

  const totalCount = newFiles.length + existingPaths.length

  async function handleFiles(e) {
    const files = Array.from(e.target.files || [])
    e.target.value = '' // allow re-picking
    if (files.length === 0) return

    const room = MAX_PHOTOS - totalCount
    if (room <= 0) {
      alert(`Maximum ${MAX_PHOTOS} photos per entry`)
      return
    }
    const batch = files.slice(0, room)
    if (files.length > room) alert(`Only ${room} more photo${room > 1 ? 's' : ''} can be added (max ${MAX_PHOTOS})`)

    setCompressing(true)
    try {
      const { default: imageCompression } = await import('browser-image-compression')
      const added = []
      const newPreviews = new Map(previews)
      for (const file of batch) {
        const compressed = await imageCompression(file, {
          maxWidthOrHeight: 1280,
          maxSizeMB: 0.3,
          initialQuality: 0.7,
          fileType: 'image/jpeg',
          useWebWorker: true,
        })
        const named = new File([compressed], 'photo.jpg', { type: 'image/jpeg' })
        newPreviews.set(named, URL.createObjectURL(named))
        added.push(named)
      }
      setPreviews(newPreviews)
      onNewFiles([...newFiles, ...added])
    } catch (err) {
      alert('Could not process the photo. Please try another image.')
      console.error('Photo compression failed:', err)
    } finally {
      setCompressing(false)
    }
  }

  function removeNew(file) {
    const url = previews.get(file)
    if (url) URL.revokeObjectURL(url)
    onNewFiles(newFiles.filter(f => f !== file))
  }

  const thumbClass = 'w-16 h-16 rounded-lg object-cover border border-neutral-200 dark:border-neutral-700'
  const removeBtnClass = 'absolute -top-1.5 -right-1.5 w-6 h-6 inline-flex items-center justify-center bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 rounded-full shadow'

  return (
    <div>
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" onChange={handleFiles} className="hidden" />
      <input ref={galleryRef} type="file" accept="image/*" multiple onChange={handleFiles} className="hidden" />

      {(existingPaths.length > 0 || newFiles.length > 0) && (
        <div className="flex flex-wrap gap-3 mb-3">
          {existingPaths.map(path => (
            <div key={path} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={laminatePhotoUrl(path)} alt="Photo" className={thumbClass} />
              {onExistingPaths && (
                <button type="button" onClick={() => onExistingPaths(existingPaths.filter(p => p !== path))} className={removeBtnClass} aria-label="Remove photo">
                  <X size={14} />
                </button>
              )}
            </div>
          ))}
          {newFiles.map((file, i) => (
            <div key={i} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={previews.get(file)} alt="Photo preview" className={thumbClass} />
              <button type="button" onClick={() => removeNew(file)} className={removeBtnClass} aria-label="Remove photo">
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      {totalCount < MAX_PHOTOS && (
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
 * Click-to-view gallery: one photo at a time, swipeable on touch with
 * prev/next arrows on both sides. Only the current photo is rendered, so
 * images download one by one as you browse — egress stays minimal.
 */
export function PhotoViewer({ paths, title, onClose }) {
  const list = (paths || []).filter(Boolean)
  const [index, setIndex] = useState(0)
  const touchStartX = useRef(null)

  const prev = () => setIndex(i => Math.max(0, i - 1))
  const next = () => setIndex(i => Math.min(list.length - 1, i + 1))

  if (list.length === 0) return null
  const current = Math.min(index, list.length - 1)

  return (
    <Modal onClose={onClose} panelClassName="bg-white dark:bg-neutral-900 rounded-2xl p-4 max-w-lg w-full max-h-[90dvh] overflow-y-auto">
      <div className="flex justify-between items-center mb-3">
        <h3 className="font-semibold text-neutral-900 dark:text-neutral-100 truncate pr-2">
          {title || 'Photos'}{list.length > 1 ? ` · ${current + 1}/${list.length}` : ''}
        </h3>
        <button
          onClick={onClose}
          className="p-2 -m-1 text-neutral-500 dark:text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-300"
          aria-label="Close"
        >
          <X size={20} />
        </button>
      </div>

      <div
        className="relative"
        onTouchStart={(e) => { touchStartX.current = e.touches[0].clientX }}
        onTouchEnd={(e) => {
          if (touchStartX.current === null) return
          const dx = e.changedTouches[0].clientX - touchStartX.current
          touchStartX.current = null
          if (Math.abs(dx) > 50) (dx < 0 ? next() : prev())
        }}
      >
        {/* key forces a fresh load/spinner per photo */}
        <ViewerImage key={list[current]} url={laminatePhotoUrl(list[current])} title={title} />

        {list.length > 1 && (
          <>
            {current > 0 && (
              <button
                type="button"
                onClick={prev}
                aria-label="Previous photo"
                className="absolute left-2 top-1/2 -translate-y-1/2 w-11 h-11 inline-flex items-center justify-center rounded-full bg-black/45 text-white hover:bg-black/60 transition-colors"
              >
                <ChevronLeft size={24} />
              </button>
            )}
            {current < list.length - 1 && (
              <button
                type="button"
                onClick={next}
                aria-label="Next photo"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-11 h-11 inline-flex items-center justify-center rounded-full bg-black/45 text-white hover:bg-black/60 transition-colors"
              >
                <ChevronRight size={24} />
              </button>
            )}
          </>
        )}
      </div>

      {list.length > 1 && (
        <div className="flex justify-center gap-1.5 mt-3">
          {list.map((p, i) => (
            <button
              key={p}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Photo ${i + 1}`}
              className={`w-2 h-2 rounded-full transition-colors ${i === current ? 'bg-neutral-800 dark:bg-white' : 'bg-neutral-300 dark:bg-neutral-600'}`}
            />
          ))}
        </div>
      )}
    </Modal>
  )
}

function ViewerImage({ url, title }) {
  const [loaded, setLoaded] = useState(false)
  return (
    <div className="relative min-h-[120px] flex items-center justify-center bg-neutral-100 dark:bg-neutral-800 rounded-xl overflow-hidden">
      {!loaded && <Loader2 size={28} className="animate-spin text-neutral-400 absolute" />}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt={title || 'Laminate photo'}
        onLoad={() => setLoaded(true)}
        className={`w-full h-auto rounded-xl transition-opacity ${loaded ? 'opacity-100' : 'opacity-0'}`}
      />
    </div>
  )
}
