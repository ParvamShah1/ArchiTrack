'use client'

import { useState } from 'react'
import { flushSync } from 'react-dom'
import Link from 'next/link'
import { FileDown, Share2, ListChecks, X, ChevronRight } from 'lucide-react'
import { formatDate } from '@/lib/utils'
import { getChallansByIds } from '@/app/actions/challans'
import { ChallanTemplate } from '@/app/dashboard/challans/[id]/challan-print'

async function loadCanvasLibs() {
  const [{ jsPDF }, html2canvasMod] = await Promise.all([
    import('jspdf'),
    import('html2canvas'),
  ])
  return { jsPDF, html2canvas: html2canvasMod.default }
}

// A5 page geometry shared with the single-challan PDF
const IMG_WIDTH_MM = 130
const X_OFFSET_MM = (148 - IMG_WIDTH_MM) / 2
const Y_OFFSET_MM = 5
const PAGE_CONTENT_MM = 200
const JPEG_QUALITY = 0.92

export default function CustomerChallans({ challans, customerId, customerName, tenant }) {
  const [selectMode, setSelectMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState([])
  const [fullChallans, setFullChallans] = useState(null)
  const [isGenerating, setIsGenerating] = useState(false)

  function exitSelectMode() {
    setSelectMode(false)
    setSelectedIds([])
  }

  const allSelected = challans.length > 0 && selectedIds.length === challans.length

  function toggle(id) {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])
  }

  function toggleAll() {
    setSelectedIds(allSelected ? [] : challans.map(c => c.id))
  }

  async function captureNode(el, html2canvas) {
    // Wait for any images (tenant logo) inside the node
    await Promise.all(Array.from(el.querySelectorAll('img')).map(img =>
      img.complete ? null : new Promise(res => { img.onload = img.onerror = res })
    ))
    return html2canvas(el, {
      scale: 3,
      useCORS: true,
      logging: false,
      backgroundColor: '#ffffff',
      width: el.scrollWidth,
      height: el.scrollHeight,
      onclone: (clonedDoc) => {
        clonedDoc.documentElement.classList.remove('dark')
        const style = clonedDoc.createElement('style')
        style.textContent = `
          .pdf-render { background: #ffffff !important; color: #000000 !important; }
          .pdf-render, .pdf-render * {
            color: #000000 !important;
            background-color: transparent !important;
            border-color: #cccccc !important;
          }
        `
        clonedDoc.head.appendChild(style)
      },
    })
  }

  // Slice a captured canvas into A5 pages and append them to the pdf.
  // Returns the updated isFirstPage flag.
  function appendCanvasAsPages(pdf, canvas, isFirstPage) {
    const fullImgHeight = (canvas.height * IMG_WIDTH_MM) / canvas.width
    if (fullImgHeight <= PAGE_CONTENT_MM) {
      if (!isFirstPage) pdf.addPage()
      pdf.addImage(canvas.toDataURL('image/jpeg', JPEG_QUALITY), 'JPEG', X_OFFSET_MM, Y_OFFSET_MM, IMG_WIDTH_MM, fullImgHeight)
      return false
    }
    const pxPerMm = canvas.width / IMG_WIDTH_MM
    const sliceHeightPx = Math.floor(PAGE_CONTENT_MM * pxPerMm)
    let sourceYPx = 0
    while (sourceYPx < canvas.height) {
      const thisSlicePx = Math.min(sliceHeightPx, canvas.height - sourceYPx)
      const pageCanvas = document.createElement('canvas')
      pageCanvas.width = canvas.width
      pageCanvas.height = thisSlicePx
      const ctx = pageCanvas.getContext('2d')
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height)
      ctx.drawImage(canvas, 0, sourceYPx, canvas.width, thisSlicePx, 0, 0, canvas.width, thisSlicePx)
      if (!isFirstPage) pdf.addPage()
      pdf.addImage(pageCanvas.toDataURL('image/jpeg', JPEG_QUALITY), 'JPEG', X_OFFSET_MM, Y_OFFSET_MM, IMG_WIDTH_MM, thisSlicePx / pxPerMm)
      sourceYPx += thisSlicePx
      isFirstPage = false
    }
    return false
  }

  async function buildCombinedPDF() {
    const data = await getChallansByIds(selectedIds)
    if (!Array.isArray(data) || data.length === 0) {
      alert('Could not load the selected challans. Please try again.')
      return null
    }

    // Mount the hidden templates synchronously so we can capture them
    flushSync(() => setFullChallans(data))
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))

    const container = document.getElementById('combined-pdf-source')
    if (!container) return null

    const { jsPDF, html2canvas } = await loadCanvasLibs()
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a5' })
    let isFirstPage = true

    // One challan after another, exactly like the single-challan PDF
    for (const el of container.querySelectorAll('.print-challan')) {
      el.style.border = 'none'
      el.style.borderRadius = '0'
      el.style.padding = '0'
      el.style.margin = '0'
      el.style.width = '130mm'
      el.style.maxWidth = '130mm'
      el.style.minWidth = '130mm'
      const inner = el.firstElementChild
      if (inner) {
        inner.style.minHeight = '180mm'
        inner.style.height = 'auto'
        inner.style.maxHeight = 'none'
        inner.style.boxSizing = 'border-box'
        inner.style.paddingBottom = '4mm'
      }
      const canvas = await captureNode(el, html2canvas)
      isFirstPage = appendCanvasAsPages(pdf, canvas, isFirstPage)
    }

    // Final page: summary with the grand total
    const summaryEl = document.getElementById('combined-pdf-summary')
    if (summaryEl) {
      const canvas = await captureNode(summaryEl, html2canvas)
      appendCanvasAsPages(pdf, canvas, false)
    }

    return pdf
  }

  async function handleCombined(share) {
    if (selectedIds.length === 0 || isGenerating) return
    setIsGenerating(true)
    try {
      const pdf = await buildCombinedPDF()
      if (!pdf) return

      const safeName = String(customerName || 'customer').trim().replace(/\s+/g, '-')
      const filename = `Challans-Combined-${safeName}.pdf`

      if (share) {
        const blob = pdf.output('blob')
        const file = new File([blob], filename, { type: 'application/pdf' })
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({ files: [file], title: filename })
          } catch (err) {
            if (err?.name !== 'AbortError') pdf.save(filename)
          }
        } else {
          pdf.save(filename)
        }
      } else {
        pdf.save(filename)
      }
    } finally {
      setFullChallans(null)
      setIsGenerating(false)
    }
  }

  const selectedChallans = challans.filter(c => selectedIds.includes(c.id))
  const selectedTotal = selectedChallans.reduce((sum, c) => sum + (parseFloat(c.total_amount) || 0), 0)
  const grandTotal = (fullChallans || []).reduce((sum, c) => sum + (Number(c.total_amount) || 0), 0)
  const canShareFiles = typeof navigator !== 'undefined' && !!navigator.canShare

  return (
    <>
      <section className="flex flex-col gap-2.5">
      {/* Heading, with the way into (and out of) combining challans */}
      <div className="flex items-center justify-between gap-3 min-h-[40px]">
        <h2 className="section-title">Challans</h2>
        {!selectMode ? (
          <button type="button" onClick={() => setSelectMode(true)} className="btn btn-secondary btn-sm">
            <ListChecks size={18} />
            Combine challans
          </button>
        ) : (
          <button type="button" onClick={exitSelectMode} disabled={isGenerating} className="btn btn-ghost btn-sm">
            <X size={18} />
            Cancel
          </button>
        )}
      </div>

      {selectMode && (
        <div className="card p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center justify-between gap-4">
            <label className="flex items-center gap-3 min-h-[44px] cursor-pointer text-[17px] font-semibold">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={toggleAll}
                className="w-5 h-5 accent-brand"
              />
              Select all
            </label>
            <span className="muted tabular-nums">
              {selectedIds.length} {selectedIds.length === 1 ? 'challan' : 'challans'}, ₹{selectedTotal.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="flex gap-2.5">
            {canShareFiles && (
              <button
                type="button"
                onClick={() => handleCombined(true)}
                disabled={isGenerating || selectedIds.length === 0}
                className="btn btn-primary flex-1 md:flex-none"
              >
                <Share2 size={18} />
                {isGenerating ? 'Preparing' : 'Share one PDF'}
              </button>
            )}
            <button
              type="button"
              onClick={() => handleCombined(false)}
              disabled={isGenerating || selectedIds.length === 0}
              className={`btn flex-1 md:flex-none ${canShareFiles ? 'btn-secondary' : 'btn-primary'}`}
            >
              <FileDown size={18} />
              {isGenerating && !canShareFiles ? 'Preparing' : 'Download PDF'}
            </button>
          </div>
        </div>
      )}

      {/* Phone: rows */}
      <div className="list-card md:hidden">
        {challans.map((challan) => {
          const href = `/dashboard/challans/${challan.id}?from=/dashboard/customers/${customerId}/payments`
          const body = (
            <>
              <span className="flex-1 min-w-0 flex flex-col gap-px">
                <span className="row-title">#{challan.challan_number}</span>
                <span className="row-sub">{formatDate(challan.date)}</span>
              </span>
              <span className="row-value shrink-0">₹{parseFloat(challan.total_amount).toLocaleString('en-IN')}</span>
            </>
          )
          return selectMode ? (
            <div key={challan.id} className="row">
              <label className="flex-1 min-w-0 flex items-center gap-3 min-h-[44px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedIds.includes(challan.id)}
                  onChange={() => toggle(challan.id)}
                  className="w-5 h-5 shrink-0 accent-brand"
                />
                {body}
              </label>
              <Link href={href} className="link shrink-0 min-h-[44px] inline-flex items-center px-1">View</Link>
            </div>
          ) : (
            <Link key={challan.id} href={href} className="row">
              {body}
              <ChevronRight size={20} className="shrink-0 muted" />
            </Link>
          )
        })}
      </div>

      {/* Computer: table */}
      <div className="card overflow-hidden hidden md:block">
        <div className="overflow-x-auto">
        <table className="tbl">
          <thead>
            <tr>
              {selectMode && <th className="w-10"><span className="sr-only">Select</span></th>}
              <th>Challan</th>
              <th>Date</th>
              <th className="num">Amount</th>
              <th><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {challans.map((challan) => (
              <tr key={challan.id}>
                {selectMode && (
                  <td>
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(challan.id)}
                      onChange={() => toggle(challan.id)}
                      className="w-5 h-5 accent-brand align-middle"
                      aria-label={`Select challan ${challan.challan_number}`}
                    />
                  </td>
                )}
                <td className="font-semibold">#{challan.challan_number}</td>
                <td className="whitespace-nowrap">{formatDate(challan.date)}</td>
                <td className="num font-semibold">₹{parseFloat(challan.total_amount).toLocaleString('en-IN')}</td>
                <td className="num">
                  <Link
                    href={`/dashboard/challans/${challan.id}?from=/dashboard/customers/${customerId}/payments`}
                    className="link"
                  >
                    View
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>
      </section>

      {/* Hidden render source for the combined PDF */}
      {fullChallans && (
        <div id="combined-pdf-source" aria-hidden="true" style={{ position: 'absolute', left: '-10000px', top: 0, zIndex: -1 }}>
          {fullChallans.map(ch => (
            <div key={ch.id} className="pdf-render">
              <ChallanTemplate challan={ch} tenant={tenant} />
            </div>
          ))}
          {/* Summary page */}
          <div
            id="combined-pdf-summary"
            className="pdf-render bg-white text-black"
            style={{ width: '130mm', boxSizing: 'border-box', padding: '10mm 6mm' }}
          >
            <div className="text-center mb-4">
              <p className="text-[14px] font-bold">{tenant?.business_name || tenant?.name || ''}</p>
              <p className="text-[12px] font-semibold mt-1">Challan Summary</p>
              <p className="text-[11px] mt-1">M/s {customerName}</p>
            </div>
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr>
                  <th className="border border-neutral-300 px-2 py-1.5 text-left font-bold">Challan No.</th>
                  <th className="border border-neutral-300 px-2 py-1.5 text-left w-[30mm] font-bold">Date</th>
                  <th className="border border-neutral-300 px-2 py-1.5 text-right w-[30mm] font-bold">Amount</th>
                </tr>
              </thead>
              <tbody>
                {fullChallans.map(ch => (
                  <tr key={ch.id}>
                    <td className="border border-neutral-300 px-2 py-1.5">#{ch.challan_number}</td>
                    <td className="border border-neutral-300 px-2 py-1.5">{formatDate(ch.date)}</td>
                    <td className="border border-neutral-300 px-2 py-1.5 text-right">₹{(Number(ch.total_amount) || 0).toFixed(2)}</td>
                  </tr>
                ))}
                <tr className="font-bold">
                  <td colSpan={2} className="border border-neutral-300 px-2 py-2 text-right">
                    Total ({fullChallans.length} challan{fullChallans.length > 1 ? 's' : ''})
                  </td>
                  <td className="border border-neutral-300 px-2 py-2 text-right">₹{grandTotal.toFixed(2)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  )
}
