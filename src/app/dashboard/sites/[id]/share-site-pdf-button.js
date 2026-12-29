'use client'

import { useState, useMemo, useRef, useEffect } from 'react'
import { Download, Share2, FileText, X, ChevronDown, ChevronUp, Search } from 'lucide-react'
import Modal from '@/components/modal'
import { formatDate } from '@/lib/utils'
import { laminatePhotoUrl, laminatePhotoPaths } from './laminate-photo'
import { formatLaminateDiscount, formatLaminateRate } from '@/lib/laminate-rate'
import { groupLaminatesByRoom, orderLaminates } from '@/lib/laminate-rooms'

const COLUMNS = [
  { key: 'room', label: 'Room', weight: 1 },
  { key: 'model_name', label: 'Model', weight: 1.3 },
  { key: 'description', label: 'Description', weight: 1.8 },
  { key: 'rate', label: 'Rate', weight: 1 },
  { key: 'discount', label: 'Discount', weight: 0.9 },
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

export default function ShareSitePdfButton({ site, tenant }) {
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState(() => new Set(COLUMNS.map(c => c.key)))
  // Off by default — embedding photos downloads each one (egress)
  const [includePhotos, setIncludePhotos] = useState(false)
  const [busy, setBusy] = useState(null) // 'download' | 'share' | null

  // Product filter. Tracked as the set of DESELECTED ids so everything is
  // included by default (and any entry added later is included too) — the
  // untouched modal produces exactly the full PDF as before.
  const [deselected, setDeselected] = useState(() => new Set())
  const [productsOpen, setProductsOpen] = useState(false)
  const [search, setSearch] = useState('')

  // The Products section sits at the bottom of a scrolling modal, so expanding
  // it used to render the list below the fold. Bring the whole section into
  // view (only as far as needed) once it has rendered.
  const productsRef = useRef(null)
  useEffect(() => {
    if (!productsOpen) return
    const frame = requestAnimationFrame(() => {
      productsRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    })
    return () => cancelAnimationFrame(frame)
  }, [productsOpen])

  const allEntries = useMemo(() => site.laminate_entries || [], [site.laminate_entries])
  const chosenEntries = useMemo(() => allEntries.filter(l => !deselected.has(l.id)), [allEntries, deselected])
  // Discount is offered only when a chosen entry has one
  const columns = COLUMNS.filter(c => c.key !== 'discount' || chosenEntries.some(l => formatLaminateDiscount(l)))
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
        if (columns.filter(c => next.has(c.key)).length === 1) return next // keep at least one column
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
    if (key === 'discount') return formatLaminateDiscount(laminate, 'Rs ') || '—'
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
      ...columns.filter(c => selected.has(c.key) && c.key !== 'room'),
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
      <button
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 px-4 py-2 bg-brand hover:bg-brand-dark text-brand-contrast rounded-lg transition-colors"
      >
        <FileText size={16} />
        Share / PDF
      </button>

      {open && (
        <Modal onClose={() => setOpen(false)} panelClassName="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl w-full max-w-md p-6 max-h-[90dvh] overflow-y-auto">
            <div className="flex justify-between items-center mb-1">
              <h3 className="text-lg font-bold text-neutral-900 dark:text-neutral-100">Export Site Details</h3>
              <button
                onClick={() => setOpen(false)}
                className="p-2 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg transition-colors"
              >
                <X size={18} />
              </button>
            </div>
            <p className="text-sm text-neutral-500 dark:text-neutral-400 mb-4">
              Choose which columns to include in the PDF.
            </p>

            <div className="space-y-2 mb-6">
              {columns.map(col => (
                <label
                  key={col.key}
                  className="flex items-center gap-3 px-3 py-2.5 border border-neutral-200 dark:border-neutral-800 rounded-xl cursor-pointer hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={selected.has(col.key)}
                    onChange={() => toggleColumn(col.key)}
                    className="w-4 h-4 accent-[var(--color-brand)]"
                  />
                  <span className="text-sm font-medium text-neutral-800 dark:text-neutral-200">{col.label}</span>
                </label>
              ))}

              {hasAnyPhoto && (
                <label className="flex items-center gap-3 px-3 py-2.5 border border-neutral-200 dark:border-neutral-800 rounded-xl cursor-pointer hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors">
                  <input
                    type="checkbox"
                    checked={includePhotos}
                    onChange={() => setIncludePhotos(v => !v)}
                    className="w-4 h-4 accent-[var(--color-brand)]"
                  />
                  <span className="text-sm font-medium text-neutral-800 dark:text-neutral-200">
                    Photos
                    <span className="block text-xs font-normal text-neutral-500 dark:text-neutral-400">Embeds each entry&rsquo;s photo in the PDF (larger file)</span>
                  </span>
                </label>
              )}
            </div>

            {allEntries.length > 0 && (
              <div ref={productsRef} className={`border rounded-xl mb-6 scroll-mb-4 ${noneChosen ? 'border-red-300 dark:border-red-500/50' : 'border-neutral-200 dark:border-neutral-800'}`}>
                <button
                  type="button"
                  onClick={() => setProductsOpen(v => !v)}
                  className="w-full flex items-center justify-between gap-3 px-3 py-2.5 min-h-[44px] text-left hover:bg-neutral-50 dark:hover:bg-white/5 rounded-xl transition-colors"
                >
                  <span className="text-sm font-medium text-neutral-800 dark:text-neutral-200">
                    Products
                    <span className="block text-xs font-normal text-neutral-500 dark:text-neutral-400">
                      {noneChosen
                        ? <span className="text-red-600 dark:text-red-400">Select at least one product</span>
                        : isSubset ? 'Only the ticked products go in the PDF' : 'All products go in the PDF'}
                    </span>
                  </span>
                  <span className="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
                    {chosenEntries.length} of {allEntries.length} selected
                    {productsOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </span>
                </button>

                {productsOpen && (
                  <div className="border-t border-neutral-200 dark:border-neutral-800 px-3 pb-3">
                    <div className="flex items-center justify-between gap-3 py-2">
                      <label className="flex items-center gap-3 cursor-pointer min-h-[36px]">
                        <input
                          type="checkbox"
                          checked={!isSubset}
                          onChange={() => (isSubset ? selectAllEntries() : clearEntries())}
                          className="w-4 h-4 accent-[var(--color-brand)]"
                        />
                        <span className="text-sm font-medium text-neutral-800 dark:text-neutral-200">Select all</span>
                      </label>
                      {chosenEntries.length > 0 && (
                        <button type="button" onClick={clearEntries} className="text-xs text-brand hover:underline min-h-[36px] px-1">
                          Clear
                        </button>
                      )}
                    </div>

                    {allEntries.length > 8 && (
                      <div className="relative mb-2">
                        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                        <input
                          type="text"
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                          placeholder="Search model or room..."
                          className="w-full pl-9 pr-3 py-2 text-base sm:text-sm bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand"
                        />
                      </div>
                    )}

                    <div className="max-h-56 overflow-y-auto -mx-1 px-1 space-y-1">
                      {visibleEntries.length === 0 && (
                        <p className="text-sm text-neutral-500 dark:text-neutral-400 italic py-2">No products match.</p>
                      )}
                      {visibleEntries.map(l => {
                        const thumb = laminatePhotoPaths(l)[0]
                        return (
                          <label
                            key={l.id}
                            className="flex items-center gap-3 px-2 py-1.5 min-h-[44px] rounded-lg cursor-pointer hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors"
                          >
                            <input
                              type="checkbox"
                              checked={!deselected.has(l.id)}
                              onChange={() => toggleEntry(l.id)}
                              className="w-4 h-4 accent-[var(--color-brand)] flex-shrink-0"
                            />
                            {thumb ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={laminatePhotoUrl(thumb)} alt="" className="w-8 h-8 rounded object-cover flex-shrink-0 border border-neutral-200 dark:border-neutral-700" />
                            ) : (
                              <span className="w-8 h-8 rounded bg-neutral-100 dark:bg-white/5 flex-shrink-0" />
                            )}
                            <span className="min-w-0 text-sm">
                              <span className="font-medium text-neutral-800 dark:text-neutral-200 truncate block">{l.model_name || 'Untitled'}</span>
                              {l.room && <span className="text-xs text-neutral-500 dark:text-neutral-400 truncate block">{l.room}</span>}
                            </span>
                          </label>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex gap-3">
              <button
                onClick={handleDownload}
                disabled={!!busy || noneChosen}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium transition-colors disabled:opacity-50"
              >
                <Download size={18} />
                {busy === 'download' ? 'Generating...' : isSubset && !noneChosen ? `Download (${chosenEntries.length} of ${allEntries.length})` : 'Download PDF'}
              </button>
              <button
                onClick={handleShare}
                disabled={!!busy || noneChosen}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-green-600 hover:bg-green-700 text-white rounded-xl font-medium transition-colors disabled:opacity-50"
              >
                <Share2 size={18} />
                {busy === 'share' ? 'Sharing...' : 'Share'}
              </button>
            </div>
        </Modal>
      )}
    </>
  )
}
