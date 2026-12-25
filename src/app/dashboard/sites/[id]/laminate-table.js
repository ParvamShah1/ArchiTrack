'use client'

import { deleteLaminate } from '@/app/actions/laminates'
import { formatDate } from '@/lib/utils'
import { Trash2, Edit, ChevronDown, Plus, Camera } from 'lucide-react'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import EditLaminateModal from './edit-laminate-modal'
import { PhotoViewer, laminatePhotoPaths } from './laminate-photo'
import { formatLaminateRate } from '@/lib/laminate-rate'
import { groupLaminatesByRoom } from '@/lib/laminate-rooms'
import { useCan } from '@/components/permissions-context'

export default function LaminateTable({ siteId, laminates, onAddToRoom }) {
  const router = useRouter()
  const can = useCan()
  const [editingLaminate, setEditingLaminate] = useState(null)
  // Photo being viewed — image bytes download only when this opens
  const [viewingPhoto, setViewingPhoto] = useState(null)

  // Rooms in the order they were added, entries in the order added (same as the PDF)
  const roomGroups = groupLaminatesByRoom(laminates)

  // Rooms are collapsible; a single-room site starts expanded
  const [openRooms, setOpenRooms] = useState(() =>
    new Set(roomGroups.length === 1 ? [roomGroups[0].room] : [])
  )

  function toggleRoom(room) {
    setOpenRooms(prev => {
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
      router.refresh()
    }
  }

  if (laminates.length === 0) {
    return <p className="muted py-6">No laminates yet.</p>
  }

  // "Merino 123, Century 456" → one line per model
  const modelLines = (name) => String(name || '').split(',').map(s => s.trim()).filter(Boolean)
  const photoCount = (laminate) => laminatePhotoPaths(laminate).length

  return (
    <>
      <div className="flex flex-col gap-4">
        {roomGroups.map((group) => {
          const isOpen = openRooms.has(group.room)
          return (
            <section key={group.room} className="flex flex-col gap-2">
              {/* Room heading: tap to show or hide its laminates */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleRoom(group.room)}
                  aria-expanded={isOpen}
                  className="flex-1 min-w-0 flex items-center gap-2 min-h-[44px] text-left rounded-lg hover:bg-neutral-100 dark:hover:bg-white/5 transition-colors"
                >
                  <ChevronDown
                    size={20}
                    className={`shrink-0 text-neutral-600 dark:text-neutral-400 transition-transform ${isOpen ? '' : '-rotate-90'}`}
                  />
                  <span className="section-title truncate">{group.room}</span>
                  <span className="section-title shrink-0 tabular-nums">{group.entries.length}</span>
                </button>
                {onAddToRoom && (
                  <button
                    type="button"
                    onClick={() => onAddToRoom(group.room)}
                    aria-label={`Add laminate to ${group.room}`}
                    className="btn btn-secondary h-11 px-4 text-[15px]"
                  >
                    <Plus size={18} />
                    Add laminate
                  </button>
                )}
              </div>

              {isOpen && (
                <>
                  {/* Phone: one row per laminate */}
                  <div className="list-card md:hidden">
                    {group.entries.map((laminate) => (
                      <div key={laminate.id} className="py-3">
                        <div className="flex items-start gap-3">
                          <div className="flex-1 min-w-0 flex flex-col gap-px">
                            {modelLines(laminate.model_name).map((line, i) => (
                              <p key={i} className="row-title">{line}</p>
                            ))}
                            {laminate.description && <p className="row-sub break-words">{laminate.description}</p>}
                            {laminate.notes && <p className="row-sub break-words">{laminate.notes}</p>}
                          </div>
                          <div className="shrink-0 max-w-[46%] flex flex-col items-end text-right">
                            {formatLaminateRate(laminate) && <p className="row-value break-words">{formatLaminateRate(laminate)}</p>}
                            <p className="row-sub tabular-nums">{formatDate(laminate.date)}</p>
                          </div>
                        </div>
                        {(photoCount(laminate) > 0 || can('sites.edit') || can('sites.delete')) && (
                          <div className="flex items-center gap-1 mt-1 -ml-2.5">
                            {photoCount(laminate) > 0 && (
                              <button
                                type="button"
                                onClick={() => setViewingPhoto(laminate)}
                                className="btn btn-ghost h-11 px-2.5 text-[15px]"
                              >
                                <Camera size={18} />
                                {photoCount(laminate) > 1 ? `Photos (${photoCount(laminate)})` : 'Photo'}
                              </button>
                            )}
                            <span className="flex-1" />
                            {can('sites.edit') && (
                              <button type="button" onClick={() => setEditingLaminate(laminate)} className="btn-icon-plain" aria-label="Edit laminate">
                                <Edit size={20} />
                              </button>
                            )}
                            {can('sites.delete') && (
                              <button
                                type="button"
                                onClick={() => handleDelete(laminate.id)}
                                className="btn-icon-plain text-red-700 dark:text-red-400 -mr-2.5"
                                aria-label="Delete laminate"
                              >
                                <Trash2 size={20} />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Computer: table (no Room column, the heading is the room) */}
                  <div className="hidden md:block card overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="tbl">
                        <thead>
                          <tr>
                            <th>Model</th>
                            <th>Description</th>
                            <th>Date</th>
                            <th className="num">Rate</th>
                            <th>Notes</th>
                            <th><span className="sr-only">Actions</span></th>
                          </tr>
                        </thead>
                        <tbody>
                          {group.entries.map((laminate) => (
                            <tr key={laminate.id}>
                              <td className="font-semibold">
                                {modelLines(laminate.model_name).map((line, i) => (
                                  <p key={i}>{line}</p>
                                ))}
                              </td>
                              <td>{laminate.description}</td>
                              <td className="muted whitespace-nowrap">{formatDate(laminate.date)}</td>
                              <td className="num font-semibold">{formatLaminateRate(laminate) || ''}</td>
                              <td className="muted">{laminate.notes || ''}</td>
                              <td>
                                <div className="flex justify-end gap-1">
                                  {photoCount(laminate) > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => setViewingPhoto(laminate)}
                                      title={photoCount(laminate) > 1 ? `View ${photoCount(laminate)} photos` : 'View photo'}
                                      aria-label={photoCount(laminate) > 1 ? `View ${photoCount(laminate)} photos` : 'View photo'}
                                      className="btn-icon-plain"
                                    >
                                      <Camera size={18} />
                                    </button>
                                  )}
                                  {can('sites.edit') && (
                                    <button type="button" onClick={() => setEditingLaminate(laminate)} className="btn-icon-plain" aria-label="Edit laminate">
                                      <Edit size={18} />
                                    </button>
                                  )}
                                  {can('sites.delete') && (
                                    <button
                                      type="button"
                                      onClick={() => handleDelete(laminate.id)}
                                      className="btn-icon-plain text-red-700 dark:text-red-400"
                                      aria-label="Delete laminate"
                                    >
                                      <Trash2 size={18} />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </section>
          )
        })}
      </div>

      {/* Edit Modal */}
      {editingLaminate && (
        <EditLaminateModal
          laminate={editingLaminate}
          siteId={siteId}
          onClose={() => setEditingLaminate(null)}
        />
      )}

      {/* Photo Viewer — lazy: downloads the image only on open */}
      {viewingPhoto && (
        <PhotoViewer
          paths={laminatePhotoPaths(viewingPhoto)}
          title={`${viewingPhoto.room} — ${viewingPhoto.model_name}`}
          onClose={() => setViewingPhoto(null)}
        />
      )}
    </>
  )
}
