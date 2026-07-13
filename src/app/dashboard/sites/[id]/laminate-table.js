'use client'

import { deleteLaminate } from '@/app/actions/laminates'
import { formatDate } from '@/lib/utils'
import { Trash2, Edit } from 'lucide-react'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import EditLaminateModal from './edit-laminate-modal'

export default function LaminateTable({ siteId, laminates }) {
  const router = useRouter()
  const [editingLaminate, setEditingLaminate] = useState(null)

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

  // Group entries by room (in order of first appearance) for the mobile view
  const roomGroups = []
  const roomIndex = new Map()
  for (const laminate of laminates) {
    if (!roomIndex.has(laminate.room)) {
      roomIndex.set(laminate.room, roomGroups.length)
      roomGroups.push({ room: laminate.room, entries: [] })
    }
    roomGroups[roomIndex.get(laminate.room)].entries.push(laminate)
  }

  return (
    <>
      {/* Mobile: grouped by room, one sub-card per entry — no sideways scrolling */}
      <div className="md:hidden space-y-5">
        {roomGroups.map((group) => (
          <div key={group.room}>
            <span className="inline-flex px-2.5 py-1 bg-brand/10 text-brand border border-brand/20 text-sm font-semibold rounded-lg">
              {group.room}
            </span>
            <div className="mt-2 space-y-2">
              {group.entries.map((laminate) => (
                <div
                  key={laminate.id}
                  className="bg-neutral-50 dark:bg-white/[0.03] border border-neutral-200 dark:border-white/10 rounded-xl p-3 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 font-medium text-neutral-900 dark:text-neutral-100">
                      {modelLines(laminate.model_name).map((line, i) => (
                        <p key={i}>{line}</p>
                      ))}
                    </div>
                    <div className="flex gap-1 flex-shrink-0 -mt-1 -mr-1">
                      <button
                        onClick={() => setEditingLaminate(laminate)}
                        className="inline-flex items-center justify-center w-11 h-11 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg transition-colors"
                        aria-label="Edit entry"
                      >
                        <Edit size={18} />
                      </button>
                      <button
                        onClick={() => handleDelete(laminate.id)}
                        className="inline-flex items-center justify-center w-11 h-11 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg transition-colors"
                        aria-label="Delete entry"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  </div>
                  {laminate.description && (
                    <p className="text-sm text-neutral-700 dark:text-neutral-300">{laminate.description}</p>
                  )}
                  {laminate.notes && (
                    <p className="text-sm text-neutral-500 dark:text-neutral-400">{laminate.notes}</p>
                  )}
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">{formatDate(laminate.date)}</p>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Desktop: table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full">
          <thead className="bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800">
            <tr>
              <th className="text-left px-4 py-3 text-sm font-semibold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">Room</th>
              <th className="text-left px-4 py-3 text-sm font-semibold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">Model</th>
              <th className="text-left px-4 py-3 text-sm font-semibold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">Description</th>
              <th className="text-left px-4 py-3 text-sm font-semibold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">Date</th>
              <th className="text-left px-4 py-3 text-sm font-semibold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">Notes</th>
              <th className="text-right px-4 py-3 text-sm font-semibold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {laminates.map((laminate) => (
              <tr key={laminate.id} className="hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors">
                <td className="px-4 py-3">
                  <span className="inline-flex px-2 py-1 bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 text-sm font-medium rounded-lg">
                    {laminate.room}
                  </span>
                </td>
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
                <td className="px-4 py-3">
                  <p className="text-sm text-neutral-500 dark:text-neutral-400">{laminate.notes || '—'}</p>
                </td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-2">
                    <button
                      onClick={() => setEditingLaminate(laminate)}
                      className="p-2.5 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg transition-colors"
                    >
                      <Edit size={16} />
                    </button>
                    <button
                      onClick={() => handleDelete(laminate.id)}
                      className="p-2.5 text-red-600 dark:text-red-400 hover:bg-red-50 rounded-lg transition-colors"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Edit Modal */}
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
