'use client'

import { useState } from 'react'
import AddLaminateForm from './add-laminate-form'
import LaminateTable from './laminate-table'

// Connects the room list and the add form: "Add laminate to <room>" opens the
// form with that room pre-selected. Rooms are derived from existing entries.
export default function LaminatesSection({ siteId, laminates }) {
  const [openWithRoom, setOpenWithRoom] = useState(null)

  const rooms = []
  for (const l of laminates) {
    if (l.room && !rooms.includes(l.room)) rooms.push(l.room)
  }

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
