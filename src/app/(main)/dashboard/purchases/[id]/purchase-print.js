'use client'

import { useState } from 'react'
import { BTN_CELL, BTN_GRID } from '@/components/purchases/ui'

async function loadCanvasLibs() {
  const [{ jsPDF }, html2canvasMod] = await Promise.all([
    import('jspdf'),
    import('html2canvas'),
  ])
  return { jsPDF, html2canvas: html2canvasMod.default }
}

// `actions`: extra on-screen buttons (Edit, Creditor) shown beside Download PDF and Print.
// `children`: the bill as it reads on screen; the paper itself stays out of sight until asked for.
// `downloadPrimary` is off when one of those is the screen's main action.
export default function PurchasePrint({ purchase, tenant, actions = null, downloadPrimary = true, children = null }) {
  const [showPaper, setShowPaper] = useState(false)

  async function generatePDF() {
    const original = document.querySelector('.print-purchase')
    if (!original) return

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

      const num = (purchase.purchase_number || '').trim()
      const datePart = (purchase.date || '').replace(/-/g, '')
      const slug = num ? num.replace(/[^a-z0-9]+/gi, '-') : datePart
      const filename = `Purchase-${slug || 'receipt'}.pdf`

      const originalTitle = document.title
      document.title = `Purchase-${slug || 'receipt'}`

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

  function handlePrint() {
    window.print()
  }

  return (
    <div>
      <div className="flex flex-col gap-4 print-hidden">
        <div className={BTN_GRID}>
          <button type="button" onClick={generatePDF} className={downloadPrimary ? 'btn btn-primary min-h-[50px] max-md:min-h-[44px]' : BTN_CELL}>Download PDF</button>
          <button type="button" onClick={handlePrint} className={BTN_CELL}>Print</button>
          {actions}
        </div>
        {children}
        <button type="button" onClick={() => setShowPaper(v => !v)} aria-expanded={showPaper} className={`${BTN_CELL} w-full md:w-auto md:self-start`}>
          {showPaper ? 'Hide the printed bill' : 'See the printed bill'}
        </button>
      </div>

      {/* Always in the page: Print and Download PDF both read it */}
      <div className={`overflow-x-auto mt-4 print:mt-0 print:block print:overflow-visible ${showPaper ? '' : 'hidden'}`}>
        <PurchaseTemplate purchase={purchase} tenant={tenant} />
      </div>
    </div>
  )
}

function PurchaseTemplate({ purchase, tenant }) {
  const businessName = tenant?.business_name || tenant?.name || 'Business Name'
  const address = tenant?.address || ''
  const phone = tenant?.phone || ''
  const gstin = tenant?.gstin || ''
  const logoUrl = tenant?.logo_url || ''

  const creditor = purchase.creditor || {}

  // Ceil-round the total to the next whole rupee and surface the delta as a Round Off line
  const rawTotal = Number(purchase.total_amount) || 0
  const roundedTotal = Math.ceil(rawTotal)
  const roundOff = +(roundedTotal - rawTotal).toFixed(2)

  return (
    <div className="print-purchase text-base w-max min-w-full bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 mb-6 print:border-0 print:p-0 print:mb-0 print:rounded-none">
      <div className="min-w-[130mm] max-w-[140mm] mx-auto flex flex-col min-h-[188mm]">
        {/* Header */}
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

        <h2 className="text-sm font-bold text-center mb-4">PURCHASE RECEIPT</h2>

        {/* Purchase Details */}
        <div className="flex justify-between mb-3 text-xs">
          {purchase.purchase_number ? (
            <div>
              <span className="font-normal">No.</span>{' '}
              <span className="font-bold">{purchase.purchase_number}</span>
            </div>
          ) : <div />}
          <div>
            <span className="font-normal">Date</span>{' '}
            <span className="font-bold">{new Date(purchase.date).toLocaleDateString('en-IN')}</span>
          </div>
        </div>

        <div className="mb-4 text-xs">
          <span className="font-normal">Supplier:</span>{' '}
          <span className="font-bold">{creditor.name || '—'}</span>

          {creditor.phone && (
            <div className="mt-1">
              <span className="font-normal">Phone:</span>{' '}
              <span className="font-bold">{creditor.phone}</span>
            </div>
          )}

          {creditor.gstin && (
            <div className="mt-1">
              <span className="font-normal">GSTIN:</span>{' '}
              <span className="font-bold font-mono">{creditor.gstin}</span>
            </div>
          )}
        </div>

        {/* Items Table */}
        <table className="w-full border-collapse text-[11px] mb-3 flex-1" style={{ height: '100%' }}>
          <thead>
            <tr>
              <th className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-left font-bold">Description</th>
              <th className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-center w-[15mm] font-bold">Qty</th>
              <th className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right w-[22mm] font-bold">Rate</th>
              <th className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right w-[25mm] font-bold">Amount</th>
            </tr>
          </thead>
          <tbody>
            {purchase.items.map((item) => (
              <tr key={item.id}>
                <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 whitespace-pre-line">{item.description}</td>
                <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-center">{item.quantity}</td>
                <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  {item.rate ? `₹${Number(item.rate).toFixed(2)}` : ''}
                </td>
                <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  {item.amount ? `₹${Number(item.amount).toFixed(2)}` : ''}
                </td>
              </tr>
            ))}
            <tr style={{ height: '100%' }}>
              <td className="border border-neutral-300 dark:border-neutral-700" style={{ padding: 0, lineHeight: 0, fontSize: 0 }}></td>
              <td className="border border-neutral-300 dark:border-neutral-700" style={{ padding: 0, lineHeight: 0, fontSize: 0 }}></td>
              <td className="border border-neutral-300 dark:border-neutral-700" style={{ padding: 0, lineHeight: 0, fontSize: 0 }}></td>
              <td className="border border-neutral-300 dark:border-neutral-700" style={{ padding: 0, lineHeight: 0, fontSize: 0 }}></td>
            </tr>
            <tr>
              <td colSpan="3" className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right font-bold">
                Subtotal
              </td>
              <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right font-semibold">
                {purchase.subtotal ? `₹${Number(purchase.subtotal).toFixed(2)}` : ''}
              </td>
            </tr>
            {/* Transport BEFORE GST when tax base includes charges */}
            {purchase.tax_includes_charges && purchase.transport_charges > 0 && (
              <tr>
                <td colSpan="3" className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  Transport
                </td>
                <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  ₹{Number(purchase.transport_charges || 0).toFixed(2)}
                </td>
              </tr>
            )}
            {purchase.cgst_percentage > 0 && (
              <tr>
                <td colSpan="3" className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  CGST ({purchase.cgst_percentage}%)
                </td>
                <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  ₹{Number(purchase.cgst_amount || 0).toFixed(2)}
                </td>
              </tr>
            )}
            {purchase.sgst_percentage > 0 && (
              <tr>
                <td colSpan="3" className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  SGST ({purchase.sgst_percentage}%)
                </td>
                <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  ₹{Number(purchase.sgst_amount || 0).toFixed(2)}
                </td>
              </tr>
            )}
            {/* Transport AFTER GST when flag is off (default) */}
            {!purchase.tax_includes_charges && purchase.transport_charges > 0 && (
              <tr>
                <td colSpan="3" className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  Transport
                </td>
                <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  ₹{Number(purchase.transport_charges || 0).toFixed(2)}
                </td>
              </tr>
            )}
            {roundOff > 0 && (
              <tr>
                <td colSpan="3" className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  Round Off
                </td>
                <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-right">
                  +₹{roundOff.toFixed(2)}
                </td>
              </tr>
            )}
            <tr className="font-bold">
              <td colSpan="3" className="border border-neutral-300 dark:border-neutral-700 px-2 py-2 text-right">
                Total
              </td>
              <td className="border border-neutral-300 dark:border-neutral-700 px-2 py-2 text-right">
                ₹{roundedTotal.toFixed(2)}
              </td>
            </tr>
          </tbody>
        </table>

        {purchase.notes && (
          <div className="text-[10px] mb-3">
            <span className="font-semibold">Notes:</span> {purchase.notes}
          </div>
        )}

        <div className="flex justify-between text-[10px] mt-4">
          <div>
            {gstin && (
              <p className="font-semibold mb-1">GSTIN No. {gstin}</p>
            )}
            <p className="text-[9px] text-neutral-600 dark:text-neutral-400 leading-tight">
              Internal record of items purchased from supplier.
            </p>
          </div>
          <div className="text-right">
            <p className="font-semibold">For {businessName}</p>
          </div>
        </div>
      </div>
    </div>
  )
}
