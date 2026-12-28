'use client'

import { useState, useEffect } from 'react'
import { Printer, Share2 } from 'lucide-react'
import { discountedRate, rateUnitSuffix } from '@/lib/units'
import { resolveLetterhead } from '@/lib/utils'
import { deliveredQty, printedLines } from '@/lib/pending-items'
import { formatQty } from '@/lib/stock-levels'

// html2canvas + jspdf are only used for the mobile Share path
// (which needs a Blob to hand to navigator.share). Loaded on demand.
async function loadCanvasLibs() {
  const [{ jsPDF }, html2canvasMod] = await Promise.all([
    import('jspdf'),
    import('html2canvas'),
  ])
  return { jsPDF, html2canvas: html2canvasMod.default }
}

async function renderChallanCanvasForShare(html2canvas) {
  const element = document.querySelector('.print-challan')
  if (!element) return null

  const orig = {
    border: element.style.border,
    borderRadius: element.style.borderRadius,
    padding: element.style.padding,
    margin: element.style.margin,
    width: element.style.width,
    maxWidth: element.style.maxWidth,
  }
  element.style.border = 'none'
  element.style.borderRadius = '0'
  element.style.padding = '0'
  element.style.margin = '0'
  element.style.width = '130mm'
  element.style.maxWidth = '130mm'

  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))

  try {
    return await html2canvas(element, {
      scale: 3,
      useCORS: true,
      logging: false,
      backgroundColor: '#ffffff',
      width: element.scrollWidth,
      height: element.scrollHeight,
      onclone: (clonedDoc) => {
        clonedDoc.documentElement.classList.remove('dark')
        const style = clonedDoc.createElement('style')
        style.textContent = `
          .print-challan { background: #ffffff !important; color: #000000 !important; }
          .print-challan, .print-challan * {
            color: #000000 !important;
            background-color: transparent !important;
            border-color: #cccccc !important;
          }
        `
        clonedDoc.head.appendChild(style)
      },
    })
  } finally {
    Object.assign(element.style, orig)
  }
}

function buildSharePDF(jsPDF, canvas) {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a5' })
  const naturalImgWidth = 132
  const naturalImgHeight = (canvas.height * naturalImgWidth) / canvas.width
  const pageContentHeight = 200
  let finalWidth = naturalImgWidth
  let finalHeight = naturalImgHeight
  if (naturalImgHeight > pageContentHeight) {
    const scale = pageContentHeight / naturalImgHeight
    finalHeight = pageContentHeight
    finalWidth = naturalImgWidth * scale
  }
  const xOffset = (148 - finalWidth) / 2
  pdf.addImage(canvas.toDataURL('image/png'), 'PNG', xOffset, 5, finalWidth, finalHeight)
  return pdf
}

export default function ChallanPrint({ challan, tenant }) {
  const [isMobile, setIsMobile] = useState(false)
  const [isSharing, setIsSharing] = useState(false)
  // Blank out every rate/amount on the printed copy (for handwritten pricing).
  // Print, PDF and Share all render from the live template, so this one flag
  // covers all three outputs.
  const [hideRates, setHideRates] = useState(false)

  // Settings → "Print 2 copies of every challan"
  const twoCopies = tenant?.print_two_challan_copies === true && !challan.is_walkin

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768)
    check()
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [])

  async function generatePDF() {
    const original = document.querySelector('.print-challan')
    if (!original) return

    // Hidden off-screen clone — visible challan never changes.
    const clone = original.cloneNode(true)
    clone.classList.add('pdf-clone')
    Object.assign(clone.style, {
      position: 'absolute',
      left: '-10000px',
      top: '0',
      zIndex: '-1',
      border: 'none',
      borderRadius: '0',
      padding: '0',
      margin: '0',
      width: '130mm',
      maxWidth: '130mm',
      background: '#ffffff',
      color: '#000000',
    })

    // Inner wrapper: enforce a MIN height so short challans still fill an A5
    // page nicely, but do NOT cap maxHeight — long challans with many items
    // need to grow past 180mm so pagination can split them across pages.
    const innerWrapper = clone.firstElementChild
    if (innerWrapper) {
      innerWrapper.style.minHeight = '180mm'
      innerWrapper.style.height = 'auto'
      innerWrapper.style.maxHeight = 'none'
      innerWrapper.style.boxSizing = 'border-box'
      innerWrapper.style.paddingBottom = '4mm'   // breathing room under the watermark
    }

    document.body.appendChild(clone)

    try {
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))

      const { jsPDF, html2canvas } = await loadCanvasLibs()

      // Capture the clone at its full rendered height (whatever that is —
      // 180mm for a 2-item challan, 350mm for a 25-item one). Pagination below
      // splits whatever we get into A5 pages.
      const canvas = await html2canvas(clone, {
        scale: 3,
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff',
        width: clone.scrollWidth,
        height: clone.scrollHeight,
        onclone: (clonedDoc) => {
          clonedDoc.documentElement.classList.remove('dark')
          const style = clonedDoc.createElement('style')
          style.textContent = `
            .pdf-clone { background: #ffffff !important; color: #000000 !important; }
            .pdf-clone, .pdf-clone * {
              color: #000000 !important;
              background-color: transparent !important;
              border-color: #cccccc !important;
            }
          `
          clonedDoc.head.appendChild(style)
        },
      })

      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a5' })
      // Deliberately NOT calling pdf.setProperties() — Chrome was using the
      // metadata title as the download filename and canonicalising it.

      const imgWidth = 130
      const xOffset = (148 - imgWidth) / 2  // 9mm
      const yOffset = 5                      // mm — top margin
      const pageContentHeight = 200          // A5 (210mm) minus 5mm top + 5mm bottom
      const fullImgHeight = (canvas.height * imgWidth) / canvas.width

      // JPEG at quality 0.92 keeps text crisp and shrinks the file from ~10MB to ~1MB
      const JPEG_QUALITY = 0.92

      for (let copy = 0; copy < (twoCopies ? 2 : 1); copy += 1) {
      if (copy > 0) pdf.addPage()
      if (fullImgHeight <= pageContentHeight) {
        pdf.addImage(canvas.toDataURL('image/jpeg', JPEG_QUALITY), 'JPEG', xOffset, yOffset, imgWidth, fullImgHeight)
      } else {
        // Long challan — slice the captured canvas into A5-page-sized chunks.
        const pxPerMm = canvas.width / imgWidth
        const sliceHeightPx = Math.floor(pageContentHeight * pxPerMm)
        let sourceYPx = 0
        let isFirst = true

        while (sourceYPx < canvas.height) {
          const thisSlicePx = Math.min(sliceHeightPx, canvas.height - sourceYPx)
          const thisSliceMm = thisSlicePx / pxPerMm

          const pageCanvas = document.createElement('canvas')
          pageCanvas.width = canvas.width
          pageCanvas.height = thisSlicePx
          const ctx = pageCanvas.getContext('2d')
          ctx.fillStyle = '#ffffff'
          ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height)
          ctx.drawImage(canvas, 0, sourceYPx, canvas.width, thisSlicePx, 0, 0, canvas.width, thisSlicePx)

          if (!isFirst) pdf.addPage()
          pdf.addImage(pageCanvas.toDataURL('image/jpeg', JPEG_QUALITY), 'JPEG', xOffset, yOffset, imgWidth, thisSliceMm)

          sourceYPx += thisSlicePx
          isFirst = false
        }
      }
      }

      // Use a hyphen-based filename — Chrome's filename canonicalisation seems
      // to strip after underscores ("Challan_007" → "Challan"), so hyphens are
      // safer. Also append the document number for uniqueness across challans.
      const num = challan.challan_number || 'invoice'
      const filename = `Challan-${num}.pdf`

      // Hijack document.title for the duration of the click — some Chrome
      // versions pull the suggested filename from document.title for PDF blobs.
      const originalTitle = document.title
      document.title = `Challan-${num}`

      try {
        const blob = pdf.output('blob')
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = filename
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        setTimeout(() => URL.revokeObjectURL(url), 5_000)
      } finally {
        setTimeout(() => { document.title = originalTitle }, 2_000)
      }
    } finally {
      if (clone.parentNode) clone.parentNode.removeChild(clone)
    }
  }

  async function handleShareWhatsApp() {
    setIsSharing(true)
    try {
      const { jsPDF, html2canvas } = await loadCanvasLibs()
      const canvas = await renderChallanCanvasForShare(html2canvas)
      if (!canvas) return

      const fromName = tenant?.business_name || tenant?.name || 'Business'
      const docLabel = challan.is_walkin ? 'Receipt' : 'Challan'
      const shareText = `*From:* ${fromName}\n*To:* ${challan.customer_name}\n${docLabel} #${challan.challan_number}`
      const title = `${docLabel} ${challan.challan_number}`

      // Prefer PDF (proper document). If the browser can't share PDFs (Samsung
      // Internet, Mi Browser etc. throw on application/pdf), fall back to JPEG
      // — same canvas, same content, just a more widely supported MIME type.
      async function tryShare(file) {
        if (!navigator.canShare || !navigator.canShare({ files: [file] })) return false
        try {
          await navigator.share({ files: [file], title, text: shareText })
          return true
        } catch (err) {
          if (err.name === 'AbortError') return 'aborted'
          return false
        }
      }

      // 1. Try PDF
      const pdf = buildSharePDF(jsPDF, canvas)
      const pdfBlob = pdf.output('blob')
      const pdfFile = new File([pdfBlob], `${docLabel}_${challan.challan_number}.pdf`, { type: 'application/pdf' })
      const pdfResult = await tryShare(pdfFile)
      if (pdfResult === true || pdfResult === 'aborted') return

      // 2. Fall back to JPEG
      const jpegBlob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.92))
      if (jpegBlob) {
        const jpegFile = new File([jpegBlob], `${docLabel}_${challan.challan_number}.jpg`, { type: 'image/jpeg' })
        const imgResult = await tryShare(jpegFile)
        if (imgResult === true || imgResult === 'aborted') return
      }

      alert('Sharing isn\'t available in this browser. Use Download PDF instead.')
    } catch (err) {
      if (err.name === 'AbortError') return
      alert('Sharing failed. Try Download PDF instead.')
    } finally {
      setIsSharing(false)
    }
  }

  function handlePrint() {
    window.print()
  }

  return (
    <div>
      {/* Action Buttons */}
      <div className="mb-6 print-hidden">
        <div className="flex gap-3 mb-3 flex-wrap">
          <button
            onClick={generatePDF}
            className="flex items-center gap-2 px-5 py-2.5 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium transition-colors"
          >
            <Printer size={20} />
            Download PDF
          </button>
          <button
            onClick={handlePrint}
            className="flex items-center gap-2 px-5 py-2.5 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium transition-colors"
          >
            <Printer size={20} />
            Print
          </button>
          {isMobile && (
            <button
              onClick={handleShareWhatsApp}
              disabled={isSharing}
              className="flex items-center gap-2 px-5 py-2.5 bg-green-600 hover:bg-green-700 text-white rounded-xl font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Share2 size={20} />
              {isSharing ? 'Sharing...' : 'Share'}
            </button>
          )}
        </div>
        <label
          className={`inline-flex items-center gap-3 px-4 py-3 rounded-xl border-2 font-medium cursor-pointer select-none transition-colors ${
            hideRates
              ? 'border-brand bg-brand/10 text-neutral-900 dark:text-white'
              : 'border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 hover:border-brand/60'
          }`}
        >
          <input
            type="checkbox"
            checked={hideRates}
            onChange={(e) => setHideRates(e.target.checked)}
            className="w-5 h-5 accent-brand"
          />
          Blank Rates &amp; Amounts
        </label>
      </div>

      {/* Screen-only horizontal scroll so the fixed-width (mm) template never clips on phones */}
      <div className="overflow-x-auto print:overflow-visible">
        <ChallanTemplate challan={challan} tenant={tenant} hideRates={hideRates} />
        {twoCopies && (
          <div className="hidden print:block break-before-page">
            <ChallanTemplate challan={challan} tenant={tenant} hideRates={hideRates} />
          </div>
        )}
      </div>
    </div>
  )
}

// Separate component for challan template. Exported so the combined-PDF
// feature on the customer payments page can render the exact same layout.
export function ChallanTemplate({ challan, tenant, hideRates = false }) {
  // A challan may print under an alternate shop name (letterhead); blank
  // letterhead fields inherit the tenant's, and show_logo=false prints no logo.
  const { businessName, address, phone, gstin, logoUrl } = resolveLetterhead(tenant, challan.letterhead)

  // Per-tenant flag: walkin receipts and regular challans share this template
  // but each has its own toggle.
  const showHeader = challan.is_walkin
    ? tenant?.show_header_on_walkin_receipt !== false
    : tenant?.show_header_on_challan !== false

  // Custom per-tenant note printed at the bottom; each doc type has its own toggle.
  const notesEnabled = challan.is_walkin
    ? tenant?.show_notes_on_walkin_receipt !== false
    : tenant?.show_notes_on_challan !== false
  const receiptNotes = tenant?.receipt_notes?.trim()
  const showNotes = notesEnabled && receiptNotes

  const { lines } = printedLines(challan.challan_items)
  const totalQty = lines.reduce((sum, it) => sum + (Number(it.quantity) || 0), 0)
  const showTotalQty = !challan.is_walkin && lines.length > 0

  // Only show the discount column when at least one item actually has a discount.
  const hasAnyDiscount = (challan.challan_items || []).some(it => Number(it.discount_value) > 0)
  // "Disc. Rate" (per-unit rate after discount) is opt-in per challan
  const showDiscRate = hasAnyDiscount && !!challan.show_discounted_rate
  const labelSpan = 3 + (hasAnyDiscount ? 1 : 0) + (showDiscRate ? 1 : 0)

  // Round-off: stored total_amount is rounded to the nearest rupee; derive the
  // adjustment from the exact components so we can show a "Round Off" line.
  const lumpsumDiscount = Number(challan.lumpsum_discount) || 0
  const rawTotal = (Number(challan.subtotal) || 0)
    + (Number(challan.transport_charges) || 0)
    + (Number(challan.labour_charges) || 0)
    + (Number(challan.cgst_amount) || 0)
    + (Number(challan.sgst_amount) || 0)
    + (Number(challan.igst_amount) || 0)
    - lumpsumDiscount
  const roundOff = (Number(challan.total_amount) || 0) - rawTotal

  // With hideRates on, every monetary value prints blank (columns stay for handwriting)
  const money = (text) => (hideRates ? '' : text)


  return (
    <div className="print-challan w-max min-w-full bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 mb-6 print:border-0 print:p-0 print:mb-0 print:rounded-none">
      <div className="min-w-[130mm] max-w-[140mm] mx-auto flex flex-col min-h-[188mm]">
        {/* Header */}
        {showHeader && (
        <div className="text-center mb-4">
          {logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt=""
              crossOrigin="anonymous"
              className="mx-auto mb-2 max-h-[18mm] max-w-[40mm] object-contain"
            />
          )}
          <h1 className="text-lg font-bold text-red-800 dark:text-red-200 mb-1">
            {businessName}
          </h1>
          {address && (
            <p className="text-[9px] text-neutral-600 dark:text-neutral-400 leading-tight">
              {address}
            </p>
          )}
          {phone && (
            <p className="text-[9px] text-neutral-600 dark:text-neutral-400">Tel.: {phone}</p>
          )}
        </div>
        )}

        <h2 className="text-sm font-bold text-center mb-4">
          {challan.is_walkin ? 'RECEIPT' : 'DELIVERY CHALLAN'}
        </h2>

        {/* Challan Details */}
        <div className="flex justify-between mb-3 text-xs">
          <div>
            <span className="font-normal">No.</span>{' '}
            <span className="font-bold">{challan.challan_number}</span>
          </div>
          <div>
            <span className="font-normal">Date</span>{' '}
            <span className="font-bold">{new Date(challan.date).toLocaleDateString('en-IN')}</span>
          </div>
        </div>

        <div className="mb-4 text-xs">
          <span className="font-normal">M/s</span>{' '}
          <span className="font-bold">{challan.customer_name}</span>

          {challan.customer_info?.gstin && (
            <div className="mt-1">
              <span className="font-normal">GSTIN:</span>{' '}
              <span className="font-bold font-mono">{challan.customer_info.gstin}</span>
            </div>
          )}

          {challan.site_address && (
            <div className="mt-1">
              <span className="font-normal">Site:</span>{' '}
              <span className="font-bold">
                {challan.site_address_in_hindi && challan.site_address_hi
                  ? challan.site_address_hi
                  : challan.site_address}
              </span>
            </div>
          )}

          {(challan.phone || challan.additional_phone) && (
            <div className="mt-1">
              <span className="font-normal">Phone:</span>{' '}
              <span className="font-bold">
                {[challan.phone, challan.additional_phone].filter(Boolean).join(', ')}
              </span>
            </div>
          )}

          {challan.salesperson && tenant?.show_salesperson_on_challan !== false && (
            <div className="mt-1">
              <span className="font-normal">Salesperson:</span>{' '}
              <span className="font-bold">{challan.salesperson}</span>
            </div>
          )}
        </div>

        {/* Items Table — flex-1 + height:100% makes the table stretch to fill the
            wrapper, so the spacer row inside can absorb any unused vertical space. */}
        <table className="w-full border-collapse text-[11px] mb-3 flex-1" style={{ height: '100%' }}>
          <thead>
            <tr>
              <th className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-left font-bold">Description</th>
              <th className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-center w-[15mm] font-bold">Qty</th>
              <th className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right w-[22mm] font-bold">Rate</th>
              {hasAnyDiscount && (
                <th className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right w-[18mm] font-bold">Disc.</th>
              )}
              {showDiscRate && (
                <th className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right w-[22mm] font-bold">Disc. Rate</th>
              )}
              <th className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right w-[25mm] font-bold">Amount</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((item) => {
              const discLabel = Number(item.discount_value) > 0
                ? (item.discount_type === 'percentage'
                    ? `${Number(item.discount_value).toFixed(2)}%`
                    : `₹${Number(item.discount_value).toFixed(2)}`)
                : ''
              const discRateLabel = showDiscRate && discLabel && item.rate
                ? `₹${discountedRate(item.rate, item.discount_type, item.discount_value).toFixed(2)}${rateUnitSuffix(item.rate_unit)}`
                : ''
              return (
              <tr key={item.id}>
                <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 whitespace-pre-line">
                  {item.description}
                  {Number(item.pending_quantity) > 0 && (
                    <div className="mt-0.5 text-[10px] font-bold">
                      Ordered {item.quantity} · Delivered {deliveredQty(item)} · Pending {Number(item.pending_quantity)}
                    </div>
                  )}
                </td>
                <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-center">{item.quantity}</td>
                <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  {money(item.rate ? `₹${item.rate.toFixed(2)}${rateUnitSuffix(item.rate_unit)}` : '')}
                </td>
                {hasAnyDiscount && (
                  <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">{money(discLabel)}</td>
                )}
                {showDiscRate && (
                  <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">{money(discRateLabel)}</td>
                )}
                <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  {money(item.amount ? `₹${item.amount.toFixed(2)}` : '')}
                </td>
              </tr>
              )
            })}
            {/* Spacer — single row that stretches to consume any unused space
                inside the table. Cells are kept content-less (line-height 0)
                so the row collapses to 0px when items already fill the page. */}
            <tr style={{ height: '100%' }}>
              <td className="border border-neutral-300 dark:border-neutral-700" style={{ padding: 0, lineHeight: 0, fontSize: 0 }}></td>
              <td className="border border-neutral-300 dark:border-neutral-700" style={{ padding: 0, lineHeight: 0, fontSize: 0 }}></td>
              <td className="border border-neutral-300 dark:border-neutral-700" style={{ padding: 0, lineHeight: 0, fontSize: 0 }}></td>
              {hasAnyDiscount && (
                <td className="border border-neutral-300 dark:border-neutral-700" style={{ padding: 0, lineHeight: 0, fontSize: 0 }}></td>
              )}
              {showDiscRate && (
                <td className="border border-neutral-300 dark:border-neutral-700" style={{ padding: 0, lineHeight: 0, fontSize: 0 }}></td>
              )}
              <td className="border border-neutral-300 dark:border-neutral-700" style={{ padding: 0, lineHeight: 0, fontSize: 0 }}></td>
            </tr>
            {/* Subtotal */}
            <tr>
              {showTotalQty && (
                <>
                  <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right font-bold">Total Qty</td>
                  <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-center font-bold">{formatQty(totalQty)}</td>
                </>
              )}
              <td colSpan={showTotalQty ? labelSpan - 2 : labelSpan} className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right font-bold">
                Subtotal
              </td>
              <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right font-semibold">
                {money(challan.subtotal ? `₹${challan.subtotal.toFixed(2)}` : '')}
              </td>
            </tr>
            {/* Transport / Labour appear BEFORE GST when flag is on so the tax base reads correctly */}
            {challan.tax_includes_charges && challan.transport_charges > 0 && (
              <tr>
                <td colSpan={labelSpan} className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  Transport
                </td>
                <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  {money(`₹${(challan.transport_charges || 0).toFixed(2)}`)}
                </td>
              </tr>
            )}
            {challan.tax_includes_charges && challan.labour_charges > 0 && (
              <tr>
                <td colSpan={labelSpan} className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  Labour
                </td>
                <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  {money(`₹${(challan.labour_charges || 0).toFixed(2)}`)}
                </td>
              </tr>
            )}
            {/* CGST */}
            {challan.cgst_percentage > 0 && (
              <tr>
                <td colSpan={labelSpan} className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  CGST ({challan.cgst_percentage}%)
                </td>
                <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  {money(`₹${(challan.cgst_amount || 0).toFixed(2)}`)}
                </td>
              </tr>
            )}
            {/* SGST */}
            {challan.sgst_percentage > 0 && (
              <tr>
                <td colSpan={labelSpan} className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  SGST ({challan.sgst_percentage}%)
                </td>
                <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  {money(`₹${(challan.sgst_amount || 0).toFixed(2)}`)}
                </td>
              </tr>
            )}
            {/* IGST (inter-state; replaces CGST + SGST) */}
            {challan.igst_percentage > 0 && (
              <tr>
                <td colSpan={labelSpan} className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  IGST ({challan.igst_percentage}%)
                </td>
                <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  {money(`₹${(challan.igst_amount || 0).toFixed(2)}`)}
                </td>
              </tr>
            )}
            {/* Transport / Labour appear AFTER GST when flag is off (default) */}
            {!challan.tax_includes_charges && challan.transport_charges > 0 && (
              <tr>
                <td colSpan={labelSpan} className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  Transport
                </td>
                <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  {money(`₹${(challan.transport_charges || 0).toFixed(2)}`)}
                </td>
              </tr>
            )}
            {!challan.tax_includes_charges && challan.labour_charges > 0 && (
              <tr>
                <td colSpan={labelSpan} className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  Labour
                </td>
                <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  {money(`₹${(challan.labour_charges || 0).toFixed(2)}`)}
                </td>
              </tr>
            )}
            {/* Whole-bill discount reduces the subtotal before GST */}
            {lumpsumDiscount > 0 && (
              <tr>
                <td colSpan={labelSpan} className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  Lumpsum Discount
                </td>
                <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  {money(`− ₹${lumpsumDiscount.toFixed(2)}`)}
                </td>
              </tr>
            )}
            {/* Round Off — nearest-rupee adjustment on the grand total */}
            {Math.abs(roundOff) >= 0.01 && (
              <tr>
                <td colSpan={labelSpan} className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  Round Off
                </td>
                <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  {money(`${roundOff >= 0 ? '+' : '−'}₹${Math.abs(roundOff).toFixed(2)}`)}
                </td>
              </tr>
            )}
            {/* Total */}
            <tr className="font-bold">
              <td colSpan={labelSpan} className="border border-neutral-300 dark:border-neutral-700 px-2 py-2 text-right">
                Total
              </td>
              <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-2 text-right">
                {money(challan.total_amount ? `₹${challan.total_amount.toFixed(2)}` : '')}
              </td>
            </tr>
            {Number(challan.advance_paid) > 0 && (
              <>
                <tr>
                  <td colSpan={labelSpan} className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                    Paid{challan.advance_payment_method ? ` (${challan.advance_payment_method})` : ''}
                  </td>
                  <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                    {money(`₹${Number(challan.advance_paid).toFixed(2)}`)}
                  </td>
                </tr>
                <tr className="font-bold">
                  <td colSpan={labelSpan} className="border border-neutral-300 dark:border-neutral-700 px-2 py-2 text-right">
                    Pending
                  </td>
                  <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-2 text-right">
                    {money(`₹${Math.max(0, Number(challan.total_amount || 0) - Number(challan.advance_paid || 0)).toFixed(2)}`)}
                  </td>
                </tr>
              </>
            )}
          </tbody>
        </table>

        {/* Footer sits right below the table; spacer row above keeps the table tall enough to fill the A5 page */}
        {showHeader && (
        <div className="flex justify-between text-[10px] mt-4">
          <div>
            {gstin && (
              <p className="font-semibold mb-1">GSTIN No. {gstin}</p>
            )}
            <p className="text-[9px] text-neutral-600 dark:text-neutral-400 leading-tight">
              Bill will be made on confirmation of this<br />
              memo and approval of goods.
            </p>
            {showNotes && (
              <p className="text-left text-[9px] text-neutral-700 dark:text-neutral-300 mt-1 whitespace-pre-line leading-snug">
                {receiptNotes}
              </p>
            )}
          </div>
          <div className="text-right">
            <p className="font-semibold">For {businessName}</p>
            {/* Space for the receiver to sign, with a line + label below */}
            <div className="mt-12 inline-block text-center">
              <div className="border-t border-black dark:border-neutral-400 w-40"></div>
              <p className="mt-1 text-[9px]">Receiver Signature</p>
            </div>
          </div>
        </div>
        )}

        {showNotes && !showHeader && (
          <p className="text-left text-[9px] text-neutral-700 dark:text-neutral-300 mt-3 whitespace-pre-line leading-snug">
            {receiptNotes}
          </p>
        )}
      </div>
    </div>
  )
}
