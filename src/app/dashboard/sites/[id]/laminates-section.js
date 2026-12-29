'use client'

import { useState } from 'react'
import AddLaminateForm from './add-laminate-form'
import LaminateTable from './laminate-table'
import { groupLaminatesByRoom } from '@/lib/laminate-rooms'
import { useCan } from '@/components/permissions-context'

// Connects the room list and the add form: "Add laminate to <room>" opens the
// form with that room pre-selected. Rooms are derived from existing entries.
export default function LaminatesSection({ siteId, laminates }) {
  const [openWithRoom, setOpenWithRoom] = useState(null)
  const can = useCan()

  // In the order the rooms were added (same order as the list and the PDF)
  const rooms = groupLaminatesByRoom(laminates.filter(l => l.room?.trim())).map(g => g.room)

  return (
    <>
      {can('sites.create') && <AddLaminateForm siteId={siteId} existingRooms={rooms} openWithRoom={openWithRoom} />}
      <div className="mt-6">
        <LaminateTable
          siteId={siteId}
          laminates={laminates}
          onAddToRoom={can('sites.create') ? (room) => setOpenWithRoom({ room, nonce: Date.now() }) : undefined}
        />
      </div>
    </>
  )
}
