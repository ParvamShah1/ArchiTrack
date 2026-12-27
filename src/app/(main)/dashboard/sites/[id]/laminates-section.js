'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Plus, Share } from 'lucide-react'
import AddLaminateForm from './add-laminate-form'
import LaminateTable from './laminate-table'
import ShareSitePdfButton from './share-site-pdf-button'
import DeleteSiteButton from './delete-site-button'
import ScreenHeader from '@/components/ui/screen-header'
import { DocIcon } from '@/components/ui/hub'
import SearchButton from '@/components/ui/phone-search'
import { FactRow, gridBtn, btnGrid, headerBtn } from '../ui'
import { groupLaminatesByRoom } from '@/lib/laminate-rooms'
import { useCan } from '@/components/permissions-context'

// One site: header and buttons, facts, then the rooms with their laminates.
// Links that are null are for pages this member may not open.
export default function LaminatesSection({ site, tenant, backHref, editHref, challanHref, customerHref }) {
  // null = closed, '' = a new room, otherwise the room to add to
  const [addingTo, setAddingTo] = useState(null)
  const can = useCan()
  const canAdd = can('sites.create')
  const laminates = site.laminate_entries || []

  // In the order the rooms were added (same order as the list and the PDF)
  const rooms = groupLaminatesByRoom(laminates.filter(l => l.room?.trim())).map(g => g.room)
  const counts = `${rooms.length} ${rooms.length === 1 ? 'room' : 'rooms'}, ${laminates.length} ${laminates.length === 1 ? 'laminate' : 'laminates'}`

  const facts = [
    ['Address', site.address],
    ['Site owner', [site.owner_name, site.owner_phone].filter(Boolean).join(', ')],
    ['Salesperson', site.salesperson],
    ['Customer phone', site.customer?.phone],
    ['Other details', site.additional_details],
  ].filter(([, value]) => value)

  return (
    <div className="min-w-0 flex flex-col gap-4 md:gap-[18px]">
      {/* Phone: header and two buttons to a row */}
      <div className="md:hidden">
        <ScreenHeader
          back={backHref}
          backLabel={site.customer?.name ? `Back to ${site.customer.name}'s sites` : 'Back to sites'}
          title={site.flat_number}
          sub={site.customer?.name}
        >
          <SearchButton />
          {canAdd && (
            <button type="button" onClick={() => setAddingTo('')} className={headerBtn}>
              <Plus size={20} />
              Add
            </button>
          )}
        </ScreenHeader>
        <div className={btnGrid}>
          <ShareSitePdfButton site={site} tenant={tenant} className={gridBtn} />
          {challanHref && <Link href={challanHref} className={gridBtn}>Make challan</Link>}
          {editHref && <Link href={editHref} className={gridBtn}>Edit site</Link>}
          {customerHref && <Link href={customerHref} className={gridBtn}>Customer</Link>}
        </div>
      </div>

      {/* Computer: title with the buttons beside it */}
      <div className="hidden md:flex flex-wrap items-center justify-between gap-3.5">
        <div className="min-w-0">
          <h2 className="text-2xl max-md:text-[20px] font-semibold leading-tight break-words">{site.flat_number}</h2>
          <p className="page-sub tabular-nums">{[site.customer?.name, counts].filter(Boolean).join(', ')}</p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <ShareSitePdfButton site={site} tenant={tenant}>
            <Share size={18} />
            Share PDF
          </ShareSitePdfButton>
          {canAdd && (
            <button type="button" onClick={() => setAddingTo('')} className="btn btn-secondary">
              <Plus size={20} />
              Add room
            </button>
          )}
          {challanHref && (
            <Link href={challanHref} className="btn btn-secondary">
              <DocIcon size={18} strokeWidth={2} />
              Make challan
            </Link>
          )}
        </div>
      </div>

      {facts.length > 0 && (
        <div className="list-card md:hidden">
          {facts.map(([label, value]) => <FactRow key={label} label={label} value={value} />)}
        </div>
      )}
      {(facts.length > 0 || editHref || customerHref) && (
        <div className="hidden md:flex card items-start justify-between gap-6 px-5 py-4">
          <dl className="min-w-0 flex flex-wrap gap-x-10 gap-y-3">
            {facts.map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="row-sub">{label}</dt>
                <dd className="font-semibold break-words whitespace-pre-line tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="shrink-0 flex gap-5">
            {customerHref && <Link href={customerHref} className="link">Customer</Link>}
            {editHref && <Link href={editHref} className="link">Edit site</Link>}
          </div>
        </div>
      )}

      <LaminateTable
        siteId={site.id}
        siteName={site.flat_number}
        laminates={laminates}
        onAddToRoom={canAdd ? setAddingTo : undefined}
      />

      {can('sites.delete') && (
        <DeleteSiteButton siteId={site.id} flatNumber={site.flat_number} backHref={backHref} />
      )}

      {addingTo !== null && (
        <AddLaminateForm
          siteId={site.id}
          siteName={site.flat_number}
          existingRooms={rooms}
          room={addingTo}
          onClose={() => setAddingTo(null)}
        />
      )}
    </div>
  )
}
