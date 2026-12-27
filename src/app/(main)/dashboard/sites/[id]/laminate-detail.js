'use client'

import { useState } from 'react'
import PhoneScreen from '../phone-screen'
import SearchButton from '@/components/ui/phone-search'
import { FactRow, gridBtn, btnGrid } from '../ui'
import { PhotoViewer, laminatePhotoPaths, laminatePhotoUrl } from './laminate-photo'
import { formatLaminateRate } from '@/lib/laminate-rate'
import { shortDate } from '@/app/(main)/dashboard/challans/challan-figures'

// One laminate: photo, facts, Edit and Delete. Only the first photo loads
// here; the rest load one by one in the viewer.
export default function LaminateDetail({ laminate, siteName, onEdit, onDelete, onClose }) {
  const [viewing, setViewing] = useState(false)
  const photos = laminatePhotoPaths(laminate)
  const facts = [
    ['Rate', formatLaminateRate(laminate)],
    ['Description', laminate.description],
    ['Date', shortDate(laminate.date)],
    ['Notes', laminate.notes],
  ].filter(([, value]) => value)

  return (
    <>
      <PhoneScreen
        onClose={onClose}
        keepOpen={viewing}
        title={laminate.model_name}
        sub={[laminate.room, siteName].filter(Boolean).join(', ')}
        actions={<SearchButton />}
      >
        {photos.length > 0 && (
          <button
            type="button"
            onClick={() => setViewing(true)}
            aria-label={photos.length > 1 ? `Open ${photos.length} photos` : 'Open photo'}
            className="relative block w-full h-[190px] md:h-64 rounded-2xl max-md:rounded-[16px] overflow-hidden border border-neutral-950/15 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-800"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={laminatePhotoUrl(photos[0])} alt="" className="w-full h-full object-cover" />
            {photos.length > 1 && (
              <span className="absolute right-3 bottom-3 px-3 py-1 rounded-full bg-black/60 text-white text-[15px] max-md:text-[13px] font-semibold">
                {photos.length} photos
              </span>
            )}
          </button>
        )}
        <div className="list-card">
          {facts.map(([label, value]) => (
            <FactRow key={label} label={label} value={value} />
          ))}
        </div>
        {(onEdit || onDelete) && (
          <div className={btnGrid}>
            {onEdit && <button type="button" onClick={onEdit} className={gridBtn}>Edit</button>}
            {onDelete && (
              <button type="button" onClick={onDelete} className={`${gridBtn} !text-red-700 dark:!text-red-400`}>Delete</button>
            )}
          </div>
        )}
      </PhoneScreen>
      {viewing && (
        <PhotoViewer paths={photos} title={`${laminate.room}, ${laminate.model_name}`} onClose={() => setViewing(false)} />
      )}
    </>
  )
}
