'use client'

import { useState, useEffect } from 'react'
import { Printer, Share2 } from 'lucide-react'
import { discountedRate, rateUnitSuffix } from '@/lib/units'
import { resolveLetterhead } from '@/lib/utils'
import { quotationPhotoUrl } from '../item-photo'

// Fetch a stored photo as a data URL so html2canvas embeds it in the PDF
// regardless of CORS. Null on failure — the print just shows no image.
async function loadPhotoDataUrl(path) {
  try {
    const res = await fetch(quotationPhotoUrl(path))
    if (!res.ok) return null
    const blob = await res.blob()
    return await new Promise((resolve, reject) => {
      const fr = new FileReader()
      fr.onload = () => resolve(fr.result)
      fr.onerror = reject
      fr.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

async function loadCanvasLibs() {
  const [{ jsPDF }, html2canvasMod] = await Promise.all([
    import('jspdf'),
    import('html2canvas'),
  ])
  return { jsPDF, html2canvas: html2canvasMod.default }
}

/**
 * PDF file name (no extension): "<number>_<customer name>_quotation", e.g.
 * "002_Mr. Lalit Kumar_quotation". Characters not allowed in file names are dropped.
 */
function quotationFileName(quotation) {
  const num = String(quotation?.quotation_number || 'quote').trim()
  const customer = String(quotation?.customer_name || '')
    .replace(/[\\/:*?"<>|\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/, '')
    .slice(0, 60)
    .trim()
  return customer ? `${num}_${customer}_quotation` : `${num}_quotation`
}

export default function QuotationPrint({ quotation, tenant }) {
  const [isMobile, setIsMobile] = useState(false)
  const [isSharing, setIsSharing] = useState(false)
  // path → data URL for line photos (only when the quotation includes photos)
  const [photoData, setPhotoData] = useState({})

  useEffect(() => {
    if (!quotation.include_photos) return
    const paths = [...new Set((quotation.quotation_items || []).map(i => i.photo_path).filter(Boolean))]
    if (paths.length === 0) return
    let cancelled = false
    Promise.all(paths.map(async p => [p, await loadPhotoDataUrl(p)])).then(entries => {
      if (cancelled) return
      const next = {}
      for (const [p, url] of entries) if (url) next[p] = url
      setPhotoData(next)
    })
    return () => { cancelled = true }
  }, [quotation.include_photos, quotation.quotation_items])

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768)
    check()
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [])

  // Builds the A5 PDF from the on-page template (clone → canvas → paginate).
  // Shared by Download and Share.
  async function buildPdf() {
    const original = document.querySelector('.print-quotation')
    if (!original) return null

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

    const innerWrapper = clone.firstElementChild
    if (innerWrapper) {
      innerWrapper.style.minHeight = '180mm'
      innerWrapper.style.height = 'auto'
      innerWrapper.style.maxHeight = 'none'
      innerWrapper.style.boxSizing = 'border-box'
      innerWrapper.style.paddingBottom = '4mm'
    }

    document.body.appendChild(clone)

    try {
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))

      const { jsPDF, html2canvas } = await loadCanvasLibs()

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

      const imgWidth = 130
      const xOffset = (148 - imgWidth) / 2
      const yOffset = 5
      const pageContentHeight = 200
      const fullImgHeight = (canvas.height * imgWidth) / canvas.width
      const JPEG_QUALITY = 0.92

      if (fullImgHeight <= pageContentHeight) {
        pdf.addImage(canvas.toDataURL('image/jpeg', JPEG_QUALITY), 'JPEG', xOffset, yOffset, imgWidth, fullImgHeight)
      } else {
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

      return pdf
    } finally {
      if (clone.parentNode) clone.parentNode.removeChild(clone)
    }
  }

  async function generatePDF() {
    const pdf = await buildPdf()
    if (!pdf) return

    const name = quotationFileName(quotation)
    const filename = `${name}.pdf`
    const originalTitle = document.title
    document.title = name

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
  }

  async function handleShareWhatsApp() {
    setIsSharing(true)
    try {
      const pdf = await buildPdf()
      if (!pdf) return

      const filename = `${quotationFileName(quotation)}.pdf`
      const blob = pdf.output('blob')
      const file = new File([blob], filename, { type: 'application/pdf' })

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: filename })
        } catch (err) {
          if (err?.name !== 'AbortError') alert('Sharing failed. Use Download PDF instead.')
        }
      } else {
        alert("Sharing isn't available in this browser. Use Download PDF instead.")
      }
    } finally {
      setIsSharing(false)
    }
  }

  function handlePrint() {
    // "Save as PDF" in the print dialog names the file after the page title
    const originalTitle = document.title
    document.title = quotationFileName(quotation)
    window.addEventListener('afterprint', () => { document.title = originalTitle }, { once: true })
    window.print()
  }

  return (
    <div>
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
      </div>

      <div className="overflow-x-auto print:overflow-visible">
        <QuotationTemplate quotation={quotation} tenant={tenant} photoData={photoData} />
      </div>
    </div>
  )
}

function QuotationTemplate({ quotation, tenant, photoData = {} }) {
  // May print under an alternate shop name (letterhead); blank fields inherit
  // the tenant's, and show_logo=false prints no logo at all.
  const { businessName, address, phone, gstin, logoUrl } = resolveLetterhead(tenant, quotation.letterhead)

  const items = quotation.quotation_items || []
  const hasAnyDiscount = items.some(it => Number(it.discount_value) > 0)
  // Photo column only when the quotation opted in AND at least one line has one
  const showPhotos = !!quotation.include_photos && items.some(it => it.photo_path)
  // "Disc. Rate" (per-unit rate after discount) is opt-in per quotation
  const showDiscRate = hasAnyDiscount && !!quotation.show_discounted_rate
  const labelSpan = 3 + (hasAnyDiscount ? 1 : 0) + (showDiscRate ? 1 : 0) + (showPhotos ? 1 : 0)

  // Round-off: stored total_amount is rounded to the nearest rupee; derive the
  // adjustment from the exact components so we can show a "Round Off" line.
  const lumpsumDiscount = Number(quotation.lumpsum_discount) || 0
  const rawTotal = (Number(quotation.subtotal) || 0)
    + (Number(quotation.transport_charges) || 0)
    + (Number(quotation.labour_charges) || 0)
    + (Number(quotation.cgst_amount) || 0)
    + (Number(quotation.sgst_amount) || 0)
    + (Number(quotation.igst_amount) || 0)
    - lumpsumDiscount
  const roundOff = (Number(quotation.total_amount) || 0) - rawTotal
  const showHeader = tenant?.show_header_on_quotation !== false

  // Custom per-tenant note printed at the bottom (separate from the per-quotation note).
  const receiptNotes = tenant?.receipt_notes?.trim()
  const showNotes = tenant?.show_notes_on_quotation !== false && receiptNotes

  return (
    <div className="print-quotation w-max min-w-full bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 mb-6 print:border-0 print:p-0 print:mb-0 print:rounded-none">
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
          <h1 className="text-lg font-bold text-red-800 dark:text-red-200 mb-1">{businessName}</h1>
          {address && <p className="text-[9px] text-neutral-600 dark:text-neutral-400 leading-tight">{address}</p>}
          {phone && <p className="text-[9px] text-neutral-600 dark:text-neutral-400">Tel.: {phone}</p>}
        </div>
        )}

        <h2 className="text-sm font-bold text-center mb-4">QUOTATION</h2>

        <div className="flex justify-between mb-3 text-xs">
          <div>
            <span className="font-normal">No.</span>{' '}
            <span className="font-bold">{quotation.quotation_number}</span>
          </div>
          <div>
            <span className="font-normal">Date</span>{' '}
            <span className="font-bold">{new Date(quotation.date).toLocaleDateString('en-IN')}</span>
          </div>
        </div>

        <div className="mb-4 text-xs">
          <span className="font-normal">M/s</span>{' '}
          <span className="font-bold">{quotation.customer_name}</span>

          {quotation.customer_info?.gstin && (
            <div className="mt-1">
              <span className="font-normal">GSTIN:</span>{' '}
              <span className="font-bold font-mono">{quotation.customer_info.gstin}</span>
            </div>
          )}

          {quotation.site_address && (
            <div className="mt-1">
              <span className="font-normal">Site:</span>{' '}
              <span className="font-bold">{quotation.site_address}</span>
            </div>
          )}

          {(quotation.phone || quotation.additional_phone) && (
            <div className="mt-1">
              <span className="font-normal">Phone:</span>{' '}
              <span className="font-bold">
                {[quotation.phone, quotation.additional_phone].filter(Boolean).join(', ')}
              </span>
            </div>
          )}
        </div>

        <table className="w-full border-collapse text-[11px] mb-3 flex-1" style={{ height: '100%' }}>
          <thead>
            <tr>
              {showPhotos && (
                <th className="border border-neutral-300 dark:border-neutral-700 px-1 py-1.5 text-center w-[18mm] font-bold">Photo</th>
              )}
              <th className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-left font-bold">Description</th>
              <th className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-center w-[14mm] font-bold">Qty</th>
              <th className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right w-[20mm] font-bold">Rate</th>
              {hasAnyDiscount && (
                <th className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right w-[18mm] font-bold">Disc.</th>
              )}
              {showDiscRate && (
                <th className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right w-[20mm] font-bold">Disc. Rate</th>
              )}
              <th className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right w-[24mm] font-bold">Amount</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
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
                  {showPhotos && (
                    <td className="border border-neutral-300 dark:border-neutral-700 p-1 text-center align-middle">
                      {item.photo_path && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={photoData[item.photo_path] || quotationPhotoUrl(item.photo_path)}
                          alt=""
                          crossOrigin="anonymous"
                          className="w-[16mm] h-[16mm] object-cover mx-auto rounded-sm"
                        />
                      )}
                    </td>
                  )}
                  <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 whitespace-pre-line">{item.description}</td>
                  <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-center">{item.quantity}</td>
                  <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                    {item.rate ? `₹${Number(item.rate).toFixed(2)}${rateUnitSuffix(item.rate_unit)}` : ''}
                  </td>
                  {hasAnyDiscount && (
                    <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">{discLabel}</td>
                  )}
                  {showDiscRate && (
                    <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">{discRateLabel}</td>
                  )}
                  <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                    {item.amount ? `₹${Number(item.amount).toFixed(2)}` : ''}
                  </td>
                </tr>
              )
            })}
            <tr style={{ height: '100%' }}>
              {showPhotos && (
                <td className="border border-neutral-300 dark:border-neutral-700" style={{ padding: 0, lineHeight: 0, fontSize: 0 }}></td>
              )}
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
            <tr>
              <td colSpan={labelSpan} className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right font-bold">Subtotal</td>
              <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right font-semibold">
                {quotation.subtotal ? `₹${Number(quotation.subtotal).toFixed(2)}` : ''}
              </td>
            </tr>
            {/* Transport / Labour come BEFORE GST when tax base includes them */}
            {quotation.tax_includes_charges && quotation.transport_charges > 0 && (
              <tr>
                <td colSpan={labelSpan} className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">Transport</td>
                <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  ₹{Number(quotation.transport_charges || 0).toFixed(2)}
                </td>
              </tr>
            )}
            {quotation.tax_includes_charges && quotation.labour_charges > 0 && (
              <tr>
                <td colSpan={labelSpan} className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">Labour</td>
                <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  ₹{Number(quotation.labour_charges || 0).toFixed(2)}
                </td>
              </tr>
            )}
            {quotation.cgst_percentage > 0 && (
              <tr>
                <td colSpan={labelSpan} className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  CGST ({quotation.cgst_percentage}%)
                </td>
                <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  ₹{Number(quotation.cgst_amount || 0).toFixed(2)}
                </td>
              </tr>
            )}
            {quotation.sgst_percentage > 0 && (
              <tr>
                <td colSpan={labelSpan} className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  SGST ({quotation.sgst_percentage}%)
                </td>
                <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  ₹{Number(quotation.sgst_amount || 0).toFixed(2)}
                </td>
              </tr>
            )}
            {/* IGST (inter-state; replaces CGST + SGST) */}
            {quotation.igst_percentage > 0 && (
              <tr>
                <td colSpan={labelSpan} className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  IGST ({quotation.igst_percentage}%)
                </td>
                <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  ₹{Number(quotation.igst_amount || 0).toFixed(2)}
                </td>
              </tr>
            )}
            {/* Transport / Labour come AFTER GST when flag is off (default) */}
            {!quotation.tax_includes_charges && quotation.transport_charges > 0 && (
              <tr>
                <td colSpan={labelSpan} className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">Transport</td>
                <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  ₹{Number(quotation.transport_charges || 0).toFixed(2)}
                </td>
              </tr>
            )}
            {!quotation.tax_includes_charges && quotation.labour_charges > 0 && (
              <tr>
                <td colSpan={labelSpan} className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">Labour</td>
                <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  ₹{Number(quotation.labour_charges || 0).toFixed(2)}
                </td>
              </tr>
            )}
            {/* Whole-bill discount reduces the subtotal before GST */}
            {lumpsumDiscount > 0 && (
              <tr>
                <td colSpan={labelSpan} className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">Lumpsum Discount</td>
                <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right tabular-nums">
                  − ₹{lumpsumDiscount.toFixed(2)}
                </td>
              </tr>
            )}
            {Math.abs(roundOff) >= 0.01 && (
              <tr>
                <td colSpan={labelSpan} className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">Round Off</td>
                <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  {roundOff >= 0 ? '+' : '−'}₹{Math.abs(roundOff).toFixed(2)}
                </td>
              </tr>
            )}
            <tr className="font-bold">
              <td colSpan={labelSpan} className="border border-neutral-300 dark:border-neutral-700 px-2 py-2 text-right">Total</td>
              <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-2 text-right">
                {quotation.total_amount ? `₹${Number(quotation.total_amount).toFixed(2)}` : ''}
              </td>
            </tr>
          </tbody>
        </table>

        {quotation.notes && (
          <div className="text-[10px] mb-3">
            <span className="font-semibold">Notes:</span> {quotation.notes}
          </div>
        )}

        {showHeader && (
        <div className="flex justify-between text-[10px] mt-4">
          <div>
            {gstin && <p className="font-semibold mb-1">GSTIN No. {gstin}</p>}
            <p className="text-[9px] text-neutral-600 dark:text-neutral-400 leading-tight">
              Quoted prices are subject to confirmation.<br />
              Stock and rates may change.
            </p>
          </div>
          <div className="text-right">
            <p className="font-semibold">For {businessName}</p>
          </div>
        </div>
        )}

        {showNotes && (
          <p className="text-left text-[9px] text-neutral-700 dark:text-neutral-300 mt-3 whitespace-pre-line leading-snug">
            {receiptNotes}
          </p>
        )}
      </div>
    </div>
  )
}
