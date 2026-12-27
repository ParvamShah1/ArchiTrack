'use client'

import { useState, useMemo } from 'react'
import { ChevronDown, ChevronUp, Search } from 'lucide-react'
import PhoneScreen from '../phone-screen'
import { ToggleCard } from '../ui'
import { formatDate } from '@/lib/utils'
import { laminatePhotoUrl, laminatePhotoPaths } from './laminate-photo'
import { formatLaminateRate } from '@/lib/laminate-rate'
import { groupLaminatesByRoom, orderLaminates } from '@/lib/laminate-rooms'

const COLUMNS = [
  { key: 'room', label: 'Room', weight: 1 },
  { key: 'model_name', label: 'Model', weight: 1.3 },
  { key: 'description', label: 'Description', weight: 1.8 },
  { key: 'rate', label: 'Rate', weight: 1 },
  { key: 'date', label: 'Date', weight: 0.9 },
  { key: 'notes', label: 'Notes', weight: 1.6 },
]

// Fetch a stored photo and return it as a JPEG data URL with dimensions
// (jsPDF needs both). Returns null on any failure — the PDF just skips it.
async function loadPhotoForPdf(path) {
  try {
    const res = await fetch(laminatePhotoUrl(path))
    if (!res.ok) return null
    const blob = await res.blob()
    const dataUrl = await new Promise((resolve, reject) => {
      const fr = new FileReader()
      fr.onload = () => resolve(fr.result)
      fr.onerror = reject
      fr.readAsDataURL(blob)
    })
    const dims = await new Promise((resolve) => {
      const img = new Image()
      img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight })
      img.onerror = () => resolve(null)
      img.src = dataUrl
    })
    if (!dims) return null
    return { dataUrl, ...dims }
  } catch {
    return null
  }
}

export default function ShareSitePdfButton({ site, tenant, className = 'btn btn-secondary', children = 'Share PDF' }) {
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState(() => new Set(COLUMNS.map(c => c.key)))
  // Off by default — embedding photos downloads each one (egress)
  const [includePhotos, setIncludePhotos] = useState(false)
  const [busy, setBusy] = useState(null) // 'download' | 'share' | null

  // Product filter. Tracked as the set of DESELECTED ids so everything is
  // included by default (and any entry added later is included too) — the
  // untouched modal produces exactly the full PDF as before.
  const [deselected, setDeselected] = useState(() => new Set())
  const [productsOpen, setProductsOpen] = useState(true)
  const [search, setSearch] = useState('')

  const allEntries = useMemo(() => site.laminate_entries || [], [site.laminate_entries])
  const chosenEntries = useMemo(() => allEntries.filter(l => !deselected.has(l.id)), [allEntries, deselected])
  const isSubset = chosenEntries.length < allEntries.length
  const noneChosen = allEntries.length > 0 && chosenEntries.length === 0
  const visibleEntries = useMemo(() => {
    const q = search.trim().toLowerCase()
    const ordered = orderLaminates(allEntries)
    if (!q) return ordered
    return ordered.filter(l => `${l.model_name || ''} ${l.room || ''}`.toLowerCase().includes(q))
  }, [allEntries, search])

  function toggleEntry(id) {
    setDeselected(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  function selectAllEntries() { setDeselected(new Set()) }
  function clearEntries() { setDeselected(new Set(allEntries.map(l => l.id))) }

  const hasAnyPhoto = chosenEntries.some(l => laminatePhotoPaths(l).length > 0)

  function toggleColumn(key) {
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(key)) {
        if (next.size === 1) return next // keep at least one column
        next.delete(key)
      } else {
        next.add(key)
      }
      return next
    })
  }

  function cellValue(laminate, key) {
    if (key === 'date') return laminate.date ? formatDate(laminate.date) : '—'
    // "Rs" instead of ₹ — jsPDF's built-in fonts have no rupee glyph
    if (key === 'rate') return formatLaminateRate(laminate, 'Rs ') || '—'
    return laminate[key] ? String(laminate[key]) : '—'
  }

  async function buildPdf() {
    const { jsPDF } = await import('jspdf')
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
    const pageWidth = pdf.internal.pageSize.getWidth()
    const pageHeight = pdf.internal.pageSize.getHeight()
    const margin = 15
    const contentWidth = pageWidth - margin * 2
    let y = margin

    const checkPageBreak = (needed) => {
      if (y + needed > pageHeight - margin) {
        pdf.addPage()
        y = margin
      }
    }

    // Header
    pdf.setFontSize(18)
    pdf.setFont('helvetica', 'bold')
    pdf.text(tenant?.business_name || tenant?.name || 'Business', margin, y)
    y += 8

    pdf.setFontSize(12)
    pdf.setFont('helvetica', 'normal')
    pdf.text('Site Details', margin, y)
    y += 10

    pdf.setFontSize(11)
    pdf.setFont('helvetica', 'bold')
    pdf.text(`Site: ${site.flat_number || ''}`, margin, y)
    y += 6
    pdf.setFont('helvetica', 'normal')
    // Header lines may contain line breaks (addresses often do) or run past
    // the page width; print them wrapped and move down by as many lines as
    // were actually drawn so nothing overlaps.
    const lineH = 5.5
    const drawWrapped = (text) => {
      const lines = pdf.splitTextToSize(String(text).replace(/\r/g, ''), contentWidth)
      pdf.text(lines, margin, y)
      y += lines.length * lineH + 0.5
    }
    if (site.address) drawWrapped(`Address: ${site.address}`)
    if (site.customer?.name) {
      drawWrapped(`Customer: ${site.customer.name}${site.customer.phone ? ` (${site.customer.phone})` : ''}`)
    }
    if (site.owner_name || site.owner_phone) {
      drawWrapped(`Site Owner: ${[site.owner_name, site.owner_phone].filter(Boolean).join(' - ')}`)
    }
    const today = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    pdf.text(`Date: ${today}`, margin, y)
    y += 8

    pdf.setDrawColor(200)
    pdf.line(margin, y, pageWidth - margin, y)
    y += 8

    // Selection list: one section per room (rooms in the order they were
    // added, entries in the order added — same as the site page). With the
    // Room column ticked each room gets a heading band and the column itself
    // is dropped (the heading says it); unticked, rows keep the same order
    // without room names. A # column numbers the entries through the list.
    const showRooms = selected.has('room')
    const cols = [
      { key: '#', label: '#', weight: 0.35 },
      ...COLUMNS.filter(c => selected.has(c.key) && c.key !== 'room'),
    ]
    const totalWeight = cols.reduce((sum, c) => sum + c.weight, 0)
    let x = margin
    const layout = cols.map(c => {
      const col = { ...c, x, width: (contentWidth * c.weight) / totalWeight }
      x += col.width
      return col
    })

    pdf.setFontSize(13)
    pdf.setFont('helvetica', 'bold')
    pdf.text('Selection List', margin, y)
    y += 8

    const drawHeaderRow = () => {
      pdf.setFontSize(10)
      pdf.setFont('helvetica', 'bold')
      pdf.setFillColor(245, 245, 245)
      pdf.rect(margin, y - 4, contentWidth, 8, 'F')
      layout.forEach(col => pdf.text(col.label, col.x + 1, y))
      y += 8
      pdf.setFont('helvetica', 'normal')
    }
    const roomBandH = 9
    const drawRoomBand = (group, contd) => {
      pdf.setFillColor(30, 30, 30)
      pdf.rect(margin, y - 5.5, contentWidth, roomBandH - 1, 'F')
      pdf.setTextColor(255)
      pdf.setFontSize(11)
      pdf.setFont('helvetica', 'bold')
      pdf.text(`${group.room}${contd ? ' (contd.)' : ''}`, margin + 2, y)
      pdf.setFontSize(9)
      pdf.setFont('helvetica', 'normal')
      pdf.text(`${group.entries.length} item${group.entries.length === 1 ? '' : 's'}`, pageWidth - margin - 2, y, { align: 'right' })
      pdf.setTextColor(0)
      y += roomBandH
    }
    const newPage = () => {
      pdf.addPage()
      y = margin
      drawHeaderRow()
    }

    // Only the products chosen in the modal (all of them unless narrowed)
    const groups = groupLaminatesByRoom(chosenEntries)
    const laminates = groups.flatMap(g => g.entries)

    drawHeaderRow()
    if (laminates.length === 0) {
      pdf.text('No laminate entries.', margin, y)
      y += 7
    }

    // Prefetch photos in parallel when requested
    const photoMap = new Map()
    if (includePhotos) {
      await Promise.all(
        laminates
          .filter(l => laminatePhotoPaths(l).length > 0)
          .map(async l => {
            const photos = (await Promise.all(laminatePhotoPaths(l).map(loadPhotoForPdf))).filter(Boolean)
            if (photos.length) photoMap.set(l.id, photos)
          })
      )
    }

    const rowLines = (laminate, n) => layout.map(col =>
      pdf.splitTextToSize(col.key === '#' ? String(n) : cellValue(laminate, col.key), col.width - 3)
    )
    const heightOf = (lines) => Math.max(...lines.map(l => l.length)) * 5 + 2

    let n = 0
    groups.forEach((group, gi) => {
      if (showRooms) {
        // Keep the heading with at least its first row
        pdf.setFontSize(10)
        const firstH = heightOf(rowLines(group.entries[0], n + 1))
        if (y + roomBandH + firstH > pageHeight - margin) newPage()
        else if (gi > 0) y += 2
        drawRoomBand(group, false)
      }

      group.entries.forEach(laminate => {
        pdf.setFontSize(10)
        pdf.setFont('helvetica', 'normal')
        const cellLines = rowLines(laminate, ++n)
        const rowHeight = heightOf(cellLines)

        if (y + rowHeight > pageHeight - margin) {
          newPage()
          if (showRooms) drawRoomBand(group, true)
          pdf.setFontSize(10)
          pdf.setFont('helvetica', 'normal')
        }

        layout.forEach((col, i) => pdf.text(cellLines[i], col.x + 1, y))
        y += rowHeight

        // Photos below the row — side by side (~40mm wide each), wrapping into
        // multiple rows when an entry has more than fit across the page
        const entryPhotos = photoMap.get(laminate.id) || []
        if (entryPhotos.length > 0) {
          const slotW = 40
          const gap = 4
          const perRow = Math.max(1, Math.floor((contentWidth + gap) / (slotW + gap)))
          for (let i = 0; i < entryPhotos.length; i += perRow) {
            const row = entryPhotos.slice(i, i + perRow).map(photo => {
              let imgW = slotW
              let imgH = (photo.h * imgW) / photo.w
              if (imgH > 50) {
                imgH = 50
                imgW = (photo.w * imgH) / photo.h
              }
              return { photo, imgW, imgH }
            })
            const rowH = Math.max(...row.map(r => r.imgH))
            if (y + rowH > pageHeight - margin) {
              newPage()
              if (showRooms) drawRoomBand(group, true)
            }
            let px = layout[1] ? layout[1].x + 1 : margin + 1
            for (const r of row) {
              pdf.addImage(r.photo.dataUrl, 'JPEG', px, y - 2, r.imgW, r.imgH)
              px += slotW + gap
            }
            y += rowH + 4
          }
        }

        pdf.setDrawColor(235)
        pdf.line(margin, y - 3, pageWidth - margin, y - 3)
      })
    })

    checkPageBreak(10)
    pdf.setFontSize(10)
    pdf.setTextColor(120)
    pdf.text(`Total entries: ${laminates.length}${showRooms ? ` in ${groups.length} room${groups.length === 1 ? '' : 's'}` : ''}`, margin, y + 2)
    pdf.setTextColor(0)

    return pdf
  }

  const fileName = `Site_${(site.flat_number || 'details').replace(/[^\w]+/g, '_')}.pdf`

  async function handleDownload() {
    setBusy('download')
    try {
      const pdf = await buildPdf()
      pdf.save(fileName)
      setOpen(false)
    } catch (err) {
      console.error('PDF generation failed:', err)
      alert('Failed to generate PDF. Please try again.')
    } finally {
      setBusy(null)
    }
  }

  async function handleShare() {
    setBusy('share')
    try {
      const pdf = await buildPdf()
      const blob = pdf.output('blob')
      const file = new File([blob], fileName, { type: 'application/pdf' })

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: `Site ${site.flat_number || ''}`,
            text: `Site details for ${site.customer?.name || ''}`.trim(),
          })
          setOpen(false)
          return
        } catch (err) {
          if (err.name === 'AbortError') return
        }
      }

      alert('Sharing isn\'t available in this browser. Use Download PDF instead.')
    } catch (err) {
      console.error('Share failed:', err)
      alert('Sharing failed. Try Download PDF instead.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        {children}
      </button>

      {open && (
        <PhoneScreen
          onClose={() => setOpen(false)}
          title="Share site PDF"
          sub={site.flat_number}
          footer={
            <>
              <button
                type="button"
                onClick={handleShare}
                disabled={!!busy || noneChosen}
                className="btn btn-primary btn-lg w-full"
              >
                {busy === 'share' ? 'Sharing...' : 'Share PDF'}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                disabled={!!busy || noneChosen}
                className="btn btn-soft h-[50px] max-md:h-[44px] text-[17px] max-md:text-[15px] w-full"
              >
                {busy === 'download' ? 'Generating...' : isSubset && !noneChosen ? `Download (${chosenEntries.length} of ${allEntries.length})` : 'Download PDF'}
              </button>
            </>
          }
        >
          <p className="muted">Choose what goes in the PDF.</p>

          {hasAnyPhoto && (
            <ToggleCard title="Photos" hint="Makes the file larger" checked={includePhotos} onChange={() => setIncludePhotos(v => !v)} />
          )}
          {COLUMNS.map(col => (
            <ToggleCard key={col.key} title={col.label} checked={selected.has(col.key)} onChange={() => toggleColumn(col.key)} />
          ))}

          {allEntries.length > 0 && (
            <div className="flex flex-col gap-4">
              <div>
                <button
                  type="button"
                  onClick={() => setProductsOpen(v => !v)}
                  aria-expanded={productsOpen}
                  className="w-full flex items-center justify-between gap-3 min-h-[44px] text-left muted"
                >
                  <span>Laminates to include</span>
                  <span className="flex items-center gap-1.5 text-[15px] max-md:text-[13px] whitespace-nowrap tabular-nums">
                    {chosenEntries.length} of {allEntries.length}
                    {productsOpen ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                  </span>
                </button>
                {noneChosen && <p className="status-bad">Choose at least one</p>}
              </div>

              {productsOpen && (
                <>
                  {allEntries.length > 1 && (
                    <div className="flex gap-5 -my-3">
                      <button type="button" onClick={selectAllEntries} disabled={!isSubset} className="link min-h-[44px] disabled:opacity-50">
                        Select all
                      </button>
                      <button type="button" onClick={clearEntries} disabled={noneChosen} className="link min-h-[44px] disabled:opacity-50">
                        Clear
                      </button>
                    </div>
                  )}

                  {allEntries.length > 8 && (
                    <label className="search">
                      <Search size={20} />
                      <input
                        type="search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Model or room"
                        aria-label="Search laminates"
                      />
                    </label>
                  )}

                  {visibleEntries.length === 0 && <p className="muted">No laminates match.</p>}
                  {visibleEntries.map(l => (
                    <ToggleCard
                      key={l.id}
                      title={[l.model_name || 'Untitled', l.room].filter(Boolean).join(', ')}
                      checked={!deselected.has(l.id)}
                      onChange={() => toggleEntry(l.id)}
                    />
                  ))}
                </>
              )}
            </div>
          )}
        </PhoneScreen>
      )}
    </>
  )
}
