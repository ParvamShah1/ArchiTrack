'use client'

import { deleteLaminate } from '@/app/actions/laminates'
import { formatDate } from '@/lib/utils'
import { shortDate } from '@/app/(main)/dashboard/challans/challan-figures'
import { ChevronDown, Camera } from 'lucide-react'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import EditLaminateModal from './edit-laminate-modal'
import LaminateDetail from './laminate-detail'
import { laminatePhotoPaths, laminatePhotoUrl } from './laminate-photo'
import { formatLaminateRate } from '@/lib/laminate-rate'
import { groupLaminatesByRoom } from '@/lib/laminate-rooms'
import { useCan } from '@/components/permissions-context'

// "Merino 123, Century 456" → one line per model
const modelLines = (name) => String(name || '').split(',').map(s => s.trim()).filter(Boolean)

export default function LaminateTable({ siteId, siteName, laminates, onAddToRoom }) {
  const router = useRouter()
  const can = useCan()
  const [openLaminate, setOpenLaminate] = useState(null)
  const [editingLaminate, setEditingLaminate] = useState(null)
  // Off until asked for: every photo shown is a full download from storage
  const [showPhotos, setShowPhotos] = useState(false)
  const anyPhoto = laminates.some(l => laminatePhotoPaths(l).length > 0)

  // Rooms in the order they were added, entries in the order added (same as the PDF)
  const roomGroups = groupLaminatesByRoom(laminates)
  const [closedRooms, setClosedRooms] = useState(() => new Set())

  function toggleRoom(room) {
    setClosedRooms(prev => {
      const next = new Set(prev)
      if (next.has(room)) next.delete(room)
      else next.add(room)
      return next
    })
  }

  async function handleDelete(id) {
    if (!confirm('Are you sure you want to delete this laminate entry?')) {
      return
    }

    const result = await deleteLaminate(id, siteId)

    if (result.error) {
      alert('Error deleting laminate: ' + result.error)
    } else {
      setOpenLaminate(null)
      router.refresh()
    }
  }

  if (laminates.length === 0) {
    return <p className="muted py-6">No laminates yet.</p>
  }

  return (
    <>
      {anyPhoto && (
        <button type="button" onClick={() => setShowPhotos(v => !v)} aria-pressed={showPhotos} className="link self-start min-h-[44px] -my-2.5">
          {showPhotos ? 'Hide photos' : 'Show photos'}
        </button>
      )}

      {roomGroups.map((group) => {
        const isOpen = !closedRooms.has(group.room)
        return (
          <section key={group.room} className="flex flex-col gap-2.5 md:gap-0 md:rounded-2xl md:bg-white md:border md:border-neutral-200 dark:md:bg-neutral-900 dark:md:border-neutral-800">
            {/* Room heading: tap to show or hide its laminates */}
            <div className="flex items-center justify-between gap-3 -my-2.5 md:my-0 md:min-h-[56px] md:px-5">
              <button
                type="button"
                onClick={() => toggleRoom(group.room)}
                aria-expanded={isOpen}
                className="min-w-0 flex items-center gap-1.5 min-h-[44px] text-left"
              >
                <span className="section-title truncate md:text-[17px] md:font-semibold md:text-neutral-950 dark:md:text-neutral-50">{group.room}</span>
                {!isOpen && <span className="section-title tabular-nums">{group.entries.length}</span>}
                <ChevronDown size={18} className={`shrink-0 text-neutral-600 dark:text-neutral-400 transition-transform ${isOpen ? '' : '-rotate-90'}`} />
              </button>
              {onAddToRoom && (
                <button type="button" onClick={() => onAddToRoom(group.room)} aria-label={`Add laminate to ${group.room}`} className="link shrink-0 min-h-[44px]">
                  Add laminate
                </button>
              )}
            </div>

            {isOpen && (
              <>
                {/* Phone: one row per laminate */}
                <div className="list-card md:hidden">
                  {group.entries.map((laminate) => (
                    <button key={laminate.id} type="button" onClick={() => setOpenLaminate(laminate)} className="row w-full text-left">
                      {anyPhoto && <Thumb laminate={laminate} show={showPhotos} className="w-[46px] h-[46px] max-md:h-[44px] max-md:w-[44px] rounded-xl" />}
                      <span className="flex-1 min-w-0 flex flex-col gap-px">
                        {modelLines(laminate.model_name).map((line, i) => (
                          <span key={i} className="row-title">{line}</span>
                        ))}
                        <span className="row-sub break-words">
                          {[laminate.description, laminate.notes].filter(Boolean).join(', ')}
                        </span>
                      </span>
                      <span className="shrink-0 max-w-[46%] flex flex-col items-end text-right">
                        <span className="row-value break-words">{formatLaminateRate(laminate)}</span>
                        <span className="row-sub font-semibold tabular-nums">{shortDate(laminate.date)}</span>
                      </span>
                    </button>
                  ))}
                </div>

                {/* Computer: tiles */}
                <div className="hidden md:grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-[18px] px-5 pt-1 pb-5">
                  {group.entries.map((laminate) => (
                    <button key={laminate.id} type="button" onClick={() => setOpenLaminate(laminate)} className="group flex flex-col gap-2.5 text-left">
                      {anyPhoto && <Thumb laminate={laminate} show={showPhotos} className="w-full h-[124px] rounded-2xl max-md:rounded-[16px]" />}
                      <span className="w-full flex justify-between gap-2">
                        <span className="min-w-0 flex flex-col">
                          {modelLines(laminate.model_name).map((line, i) => (
                            <span key={i} className="font-semibold break-words group-hover:underline underline-offset-[3px]">{line}</span>
                          ))}
                          <span className="row-sub break-words">
                            {[laminate.description, laminate.notes].filter(Boolean).join(', ')}
                          </span>
                          <span className="row-sub tabular-nums">{formatDate(laminate.date)}</span>
                        </span>
                        <span className="max-w-[46%] text-right font-semibold tabular-nums break-words">{formatLaminateRate(laminate)}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </section>
        )
      })}

      {openLaminate && (
        <LaminateDetail
          laminate={openLaminate}
          siteName={siteName}
          onEdit={can('sites.edit') ? () => { setEditingLaminate(openLaminate); setOpenLaminate(null) } : null}
          onDelete={can('sites.delete') ? () => handleDelete(openLaminate.id) : null}
          onClose={() => setOpenLaminate(null)}
        />
      )}

      {editingLaminate && (
        <EditLaminateModal
          laminate={editingLaminate}
          siteId={siteId}
          onClose={() => setEditingLaminate(null)}
        />
      )}
    </>
  )
}

// First photo once photos are shown; until then a camera marks entries that have one
function Thumb({ laminate, show, className }) {
  const photos = laminatePhotoPaths(laminate)
  return (
    <span className={`shrink-0 grid place-items-center overflow-hidden border border-neutral-950/15 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-800 muted ${className}`}>
      {photos.length > 0 && (show
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={laminatePhotoUrl(photos[0])} alt="" loading="lazy" className="w-full h-full object-cover" />
        : <Camera size={20} aria-label="Has a photo" />)}
    </span>
  )
}
