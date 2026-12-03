'use client'

import { useState } from 'react'
import AddLaminateForm from './add-laminate-form'
import LaminateTable from './laminate-table'
import { groupLaminatesByRoom } from '@/lib/laminate-rooms'

// Connects the room list and the add form: "Add laminate to <room>" opens the
// form with that room pre-selected. Rooms are derived from existing entries.
export default function LaminatesSection({ siteId, laminates }) {
  const [openWithRoom, setOpenWithRoom] = useState(null)

  // In the order the rooms were added (same order as the list and the PDF)
  const rooms = groupLaminatesByRoom(laminates.filter(l => l.room?.trim())).map(g => g.room)

  return (
    <>
      <AddLaminateForm siteId={siteId} existingRooms={rooms} openWithRoom={openWithRoom} />
      <div className="mt-6">
        <LaminateTable
          siteId={siteId}
          laminates={laminates}
          onAddToRoom={(room) => setOpenWithRoom({ room, nonce: Date.now() })}
        />
      </div>
    </>
  )
}
