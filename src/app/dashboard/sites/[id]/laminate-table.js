'use client'

import { deleteLaminate } from '@/app/actions/laminates'
import { formatDate } from '@/lib/utils'
import { Trash2, Edit, ChevronDown, Plus, Camera, Search } from 'lucide-react'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import EditLaminateModal from './edit-laminate-modal'
import { PhotoViewer, laminatePhotoPaths } from './laminate-photo'
import { formatLaminateDiscount, formatLaminateRate } from '@/lib/laminate-rate'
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
  const hasAnyDiscount = laminates.some(l => formatLaminateDiscount(l))

  // Every typed word has to appear somewhere in the entry
  const [search, setSearch] = useState('')
  const words = search.toLowerCase().split(/\s+/).filter(Boolean)
  const shownGroups = !words.length ? roomGroups : roomGroups
    .map(g => ({
      ...g,
      entries: g.entries.filter(l => {
        const text = [g.room, l.model_name, l.description, l.notes].filter(Boolean).join(' ').toLowerCase()
        return words.every(w => text.includes(w))
      }),
    }))
    .filter(g => g.entries.length > 0)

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
    return (
      <div className="text-center py-8 text-neutral-600 dark:text-neutral-400">
        No laminate entries yet. Add your first entry above.
      </div>
    )
  }

  // "Merino 123, Century 456" → one line per model
  const modelLines = (name) => String(name || '').split(',').map(s => s.trim()).filter(Boolean)

  return (
    <>
      {laminates.length > 1 && (
        <div className="relative mb-4">
          <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search model, room or description"
            aria-label="Search selections"
            className="w-full pl-11 pr-4 py-3 text-base bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
          />
        </div>
      )}

      {words.length > 0 && shownGroups.length === 0 && (
        <p className="text-center py-8 text-neutral-600 dark:text-neutral-400">
          Nothing matches &quot;{search.trim()}&quot;.
        </p>
      )}

      <div className="space-y-3">
        {shownGroups.map((group) => {
          // Rooms with a match stay open while searching
          const isOpen = words.length > 0 || openRooms.has(group.room)
          return (
            <div key={group.room} className="border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-hidden">
              {/* Room header — tap to expand/collapse */}
              <button
                type="button"
                onClick={() => toggleRoom(group.room)}
                aria-expanded={isOpen}
                className="w-full flex items-center justify-between gap-3 px-4 py-3.5 bg-neutral-50 dark:bg-white/[0.03] hover:bg-neutral-100 dark:hover:bg-white/[0.06] transition-colors text-left"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span className="font-semibold text-neutral-900 dark:text-neutral-100 truncate">{group.room}</span>
                  <span className="flex-shrink-0 text-xs font-medium px-2 py-0.5 rounded-full bg-brand/10 text-brand border border-brand/20">
                    {group.entries.length} {group.entries.length === 1 ? 'entry' : 'entries'}
                  </span>
                </span>
                <ChevronDown
                  size={18}
                  className={`flex-shrink-0 text-neutral-500 dark:text-neutral-400 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {isOpen && (
                <div className="border-t border-neutral-200 dark:border-neutral-800">
                  {/* Mobile: sub-card per entry */}
                  <div className="md:hidden divide-y divide-neutral-200 dark:divide-neutral-800">
                    {group.entries.map((laminate) => (
                      <div key={laminate.id} className="p-3 space-y-1.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 font-medium text-neutral-900 dark:text-neutral-100">
                            {modelLines(laminate.model_name).map((line, i) => (
                              <p key={i}>{line}</p>
                            ))}
                          </div>
                          <div className="flex gap-1 flex-shrink-0 -mt-1 -mr-1">
                            {can('sites.edit') && (
                            <button
                              onClick={() => setEditingLaminate(laminate)}
                              className="inline-flex items-center justify-center w-11 h-11 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg transition-colors"
                              aria-label="Edit entry"
                            >
                              <Edit size={18} />
                            </button>
                            )}
                            {can('sites.delete') && (
                            <button
                              onClick={() => handleDelete(laminate.id)}
                              className="inline-flex items-center justify-center w-11 h-11 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg transition-colors"
                              aria-label="Delete entry"
                            >
                              <Trash2 size={18} />
                            </button>
                            )}
                          </div>
                        </div>
                        {laminate.description && (
                          <p className="text-sm text-neutral-700 dark:text-neutral-300">{laminate.description}</p>
                        )}
                        {laminate.notes && (
                          <p className="text-sm text-neutral-500 dark:text-neutral-400">{laminate.notes}</p>
                        )}
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-xs text-neutral-500 dark:text-neutral-400">
                            {formatDate(laminate.date)}
                            {formatLaminateRate(laminate) && <span> · Rate {formatLaminateRate(laminate)}</span>}
                            {formatLaminateDiscount(laminate) && <span> · Discount {formatLaminateDiscount(laminate)}</span>}
                          </p>
                          {laminatePhotoPaths(laminate).length > 0 && (
                            <button
                              type="button"
                              onClick={() => setViewingPhoto(laminate)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 border border-neutral-300 dark:border-neutral-600 rounded-lg hover:bg-neutral-100 dark:hover:bg-white/10 transition-colors"
                            >
                              <Camera size={14} />
                              {laminatePhotoPaths(laminate).length > 1 ? `Photos (${laminatePhotoPaths(laminate).length})` : 'Photo'}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Desktop: table (no Room column — the accordion is the room) */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800">
                        <tr>
                          <th className="text-left px-4 py-3 text-sm font-semibold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">Model</th>
                          <th className="text-left px-4 py-3 text-sm font-semibold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">Description</th>
                          <th className="text-left px-4 py-3 text-sm font-semibold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">Date</th>
                          <th className="text-right px-4 py-3 text-sm font-semibold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">Rate</th>
                          {hasAnyDiscount && (
                            <th className="text-right px-4 py-3 text-sm font-semibold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">Discount</th>
                          )}
                          <th className="text-left px-4 py-3 text-sm font-semibold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">Notes</th>
                          <th className="text-right px-4 py-3 text-sm font-semibold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                        {group.entries.map((laminate) => (
                          <tr key={laminate.id} className="hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors">
                            <td className="px-4 py-3">
                              <div className="font-medium text-neutral-900 dark:text-neutral-100">
                                {modelLines(laminate.model_name).map((line, i) => (
                                  <p key={i}>{line}</p>
                                ))}
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <p className="text-neutral-700 dark:text-neutral-300 text-sm">{laminate.description}</p>
                            </td>
                            <td className="px-4 py-3">
                              <p className="text-sm text-neutral-600 dark:text-neutral-400">{formatDate(laminate.date)}</p>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <p className="text-sm text-neutral-600 dark:text-neutral-400 tabular-nums">
                                {formatLaminateRate(laminate) || '—'}
                              </p>
                            </td>
                            {hasAnyDiscount && (
                              <td className="px-4 py-3 text-right">
                                <p className="text-sm text-neutral-600 dark:text-neutral-400 tabular-nums">
                                  {formatLaminateDiscount(laminate) || '—'}
                                </p>
                              </td>
                            )}
                            <td className="px-4 py-3">
                              <p className="text-sm text-neutral-500 dark:text-neutral-400">{laminate.notes || '—'}</p>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex justify-end gap-2">
                                {laminatePhotoPaths(laminate).length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setViewingPhoto(laminate)}
                                    title={laminatePhotoPaths(laminate).length > 1 ? `View ${laminatePhotoPaths(laminate).length} photos` : 'View photo'}
                                    className="p-2.5 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg transition-colors"
                                  >
                                    <Camera size={16} />
                                  </button>
                                )}
                                {can('sites.edit') && (
                                <button
                                  onClick={() => setEditingLaminate(laminate)}
                                  className="p-2.5 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg transition-colors"
                                >
                                  <Edit size={16} />
                                </button>
                                )}
                                {can('sites.delete') && (
                                <button
                                  onClick={() => handleDelete(laminate.id)}
                                  className="p-2.5 text-red-600 dark:text-red-400 hover:bg-red-50 rounded-lg transition-colors"
                                >
                                  <Trash2 size={16} />
                                </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Quick-add into this room */}
                  {onAddToRoom && (
                    <div className="px-3 py-2 border-t border-neutral-200 dark:border-neutral-800">
                      <button
                        type="button"
                        onClick={() => onAddToRoom(group.room)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-brand hover:bg-brand/10 rounded-lg transition-colors"
                      >
                        <Plus size={16} />
                        Add laminate to {group.room}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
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
