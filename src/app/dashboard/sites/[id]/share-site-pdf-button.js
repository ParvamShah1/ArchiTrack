'use client'

import { useState } from 'react'
import { Download, Share2, FileText, X } from 'lucide-react'
import Modal from '@/components/modal'
import { formatDate } from '@/lib/utils'
import { laminatePhotoUrl, laminatePhotoPaths } from './laminate-photo'

const COLUMNS = [
  { key: 'room', label: 'Room', weight: 1 },
  { key: 'model_name', label: 'Model', weight: 1.3 },
  { key: 'description', label: 'Description', weight: 1.8 },
  { key: 'rate', label: 'Rate', weight: 0.8 },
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

  const hasAnyPhoto = (site.laminate_entries || []).some(l => laminatePhotoPaths(l).length > 0)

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
    if (key === 'rate') return laminate.rate != null ? `Rs ${Number(laminate.rate).toLocaleString('en-IN')}` : '—'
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
    if (site.address) {
      pdf.text(`Address: ${site.address}`, margin, y)
      y += 6
    }
    if (site.customer?.name) {
      pdf.text(`Customer: ${site.customer.name}${site.customer.phone ? ` (${site.customer.phone})` : ''}`, margin, y)
      y += 6
    }
    if (site.owner_name || site.owner_phone) {
      pdf.text(`Site Owner: ${[site.owner_name, site.owner_phone].filter(Boolean).join(' - ')}`, margin, y)
      y += 6
    }
    const today = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    pdf.text(`Date: ${today}`, margin, y)
    y += 8

    pdf.setDrawColor(200)
    pdf.line(margin, y, pageWidth - margin, y)
    y += 8

    // Laminate table with selected columns
    const cols = COLUMNS.filter(c => selected.has(c.key))
    const totalWeight = cols.reduce((sum, c) => sum + c.weight, 0)
    let x = margin
    const layout = cols.map(c => {
      const col = { ...c, x, width: (contentWidth * c.weight) / totalWeight }
      x += col.width
      return col
    })

    pdf.setFontSize(13)
    pdf.setFont('helvetica', 'bold')
    pdf.text('Laminate Entries', margin, y)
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

    drawHeaderRow()

    const laminates = site.laminate_entries || []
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

    laminates.forEach(laminate => {
      const cellLines = layout.map(col =>
        pdf.splitTextToSize(cellValue(laminate, col.key), col.width - 3)
      )
      const rowHeight = Math.max(...cellLines.map(lines => lines.length)) * 5 + 2

      if (y + rowHeight > pageHeight - margin) {
        pdf.addPage()
        y = margin
        drawHeaderRow()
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
            pdf.addPage()
            y = margin
          }
          let px = margin + 1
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

    checkPageBreak(10)
    pdf.setFontSize(10)
    pdf.setTextColor(120)
    pdf.text(`Total entries: ${laminates.length}`, margin, y + 2)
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
              {COLUMNS.map(col => (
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

            <div className="flex gap-3">
              <button
                onClick={handleDownload}
                disabled={!!busy}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium transition-colors disabled:opacity-50"
              >
                <Download size={18} />
                {busy === 'download' ? 'Generating...' : 'Download PDF'}
              </button>
              <button
                onClick={handleShare}
                disabled={!!busy}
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
