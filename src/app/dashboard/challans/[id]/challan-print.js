'use client'

import { useState, useEffect } from 'react'
import { Printer, Share2 } from 'lucide-react'
import { jsPDF } from 'jspdf'
import html2canvas from 'html2canvas'

function buildPDF(canvas, imgWidth, pdfWidth, pdfHeight, xOffset, yOffset) {
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a5'
  })

  const imgHeight = (canvas.height * imgWidth) / canvas.width

  if (imgHeight <= pdfHeight - 10) {
    const imgData = canvas.toDataURL('image/png')
    pdf.addImage(imgData, 'PNG', xOffset, yOffset, imgWidth, imgHeight)
  } else {
    const pageContentHeight = pdfHeight - 10
    const scaleFactor = canvas.width / imgWidth
    const pageCanvasHeight = pageContentHeight * scaleFactor
    let remainingHeight = canvas.height
    let sourceY = 0

    while (remainingHeight > 0) {
      const sliceHeight = Math.min(pageCanvasHeight, remainingHeight)
      const pageCanvas = document.createElement('canvas')
      pageCanvas.width = canvas.width
      pageCanvas.height = sliceHeight
      const ctx = pageCanvas.getContext('2d')
      ctx.drawImage(canvas, 0, sourceY, canvas.width, sliceHeight, 0, 0, canvas.width, sliceHeight)

      const pageImgData = pageCanvas.toDataURL('image/png')
      const pageImgHeight = (sliceHeight * imgWidth) / canvas.width

      if (sourceY > 0) {
        pdf.addPage()
      }
      pdf.addImage(pageImgData, 'PNG', xOffset, yOffset, imgWidth, pageImgHeight)

      sourceY += sliceHeight
      remainingHeight -= sliceHeight
    }
  }

  return pdf
}

async function renderChallanCanvas() {
  const element = document.querySelector('.print-challan')
  if (!element) return null

  const origStyles = {
    border: element.style.border,
    borderRadius: element.style.borderRadius,
    padding: element.style.padding,
    margin: element.style.margin,
    width: element.style.width,
    maxWidth: element.style.maxWidth
  }

  element.style.border = 'none'
  element.style.borderRadius = '0'
  element.style.padding = '0'
  element.style.margin = '0'
  element.style.width = '130mm'
  element.style.maxWidth = '130mm'

  await new Promise(resolve => setTimeout(resolve, 100))

  const canvas = await html2canvas(element, {
    scale: 3,
    useCORS: true,
    logging: false,
    backgroundColor: '#ffffff',
    width: element.scrollWidth,
    height: element.scrollHeight
  })

  Object.assign(element.style, origStyles)

  return canvas
}

export default function ChallanPrint({ challan, tenant, logoDataUrl }) {
  const [isMobile, setIsMobile] = useState(false)
  const [isSharing, setIsSharing] = useState(false)

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768)
    check()
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [])

  async function generatePDF() {
    const canvas = await renderChallanCanvas()
    if (!canvas) return

    const pdf = buildPDF(canvas, 130, 148, 210, (148 - 130) / 2, 5)
    pdf.save(`Challan_${challan.challan_number}.pdf`)
  }

  async function handleShareWhatsApp() {
    setIsSharing(true)
    try {
      const canvas = await renderChallanCanvas()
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
      const pdf = buildPDF(canvas, 130, 148, 210, (148 - 130) / 2, 5)
      const pdfBlob = pdf.output('blob')
      const pdfFile = new File([pdfBlob], `Challan_${challan.challan_number}.pdf`, { type: 'application/pdf' })
      const pdfResult = await tryShare(pdfFile)
      if (pdfResult === true || pdfResult === 'aborted') return

      // 2. Fall back to JPEG
      const jpegBlob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.92))
      if (jpegBlob) {
        const jpegFile = new File([jpegBlob], `Challan_${challan.challan_number}.jpg`, { type: 'image/jpeg' })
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
            className="flex items-center gap-2 px-5 py-2.5 bg-brand hover:bg-brand-dark text-white rounded-xl font-medium transition-colors"
          >
            <Printer size={20} />
            Download PDF
          </button>
          <button
            onClick={handlePrint}
            className="flex items-center gap-2 px-5 py-2.5 bg-neutral-100 hover:bg-neutral-200 rounded-xl font-medium transition-colors"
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

      <ChallanTemplate challan={challan} tenant={tenant} logoDataUrl={logoDataUrl} />
    </div>
  )
}

// Separate component for challan template
function ChallanTemplate({ challan, tenant, logoDataUrl }) {
  const businessName = tenant?.business_name || tenant?.name || 'Business Name'
  const tagline = tenant?.tagline || ''
  const address = tenant?.address || ''
  const phone = tenant?.phone || ''
  const gstin = tenant?.gstin || ''
  const logoUrl = logoDataUrl || ''

  return (
    <div className="print-challan bg-white border border-neutral-200 rounded-xl p-6 mb-6 print:border-0 print:p-0 print:mb-0 print:rounded-none">
      <div className="max-w-[140mm] mx-auto">
        {/* Header */}
        <div className="text-center mb-4">
          {logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt={`${businessName} logo`}
              className="mx-auto mb-2 h-12 w-auto object-contain"
            />
          )}
          <h1 className="text-lg font-bold text-red-800 mb-1">
            {businessName}
          </h1>
          {tagline && (
            <p className="text-[10px] mb-1 leading-tight">
              {tagline}
            </p>
          )}
          {address && (
            <p className="text-[9px] text-neutral-600 leading-tight">
              {address}
            </p>
          )}
          {phone && (
            <p className="text-[9px] text-neutral-600">Tel.: {phone}</p>
          )}
        </div>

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

          {challan.site_address && (
            <div className="mt-1">
              <span className="font-normal">Site:</span>{' '}
              <span className="font-bold">{challan.site_address}</span>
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
        </div>

        {/* Items Table */}
        <table className="w-full border-collapse text-[11px] mb-3">
          <thead>
            <tr className="bg-neutral-100">
              <th className="border border-neutral-300 px-2 py-1.5 text-left font-bold">Description</th>
              <th className="border border-neutral-300 px-2 py-1.5 text-center w-[15mm] font-bold">Qty</th>
              <th className="border border-neutral-300 px-2 py-1.5 text-right w-[22mm] font-bold">Rate</th>
              <th className="border border-neutral-300 px-2 py-1.5 text-right w-[25mm] font-bold">Amount</th>
            </tr>
          </thead>
          <tbody>
            {challan.challan_items.map((item) => (
              <tr key={item.id}>
                <td className="border border-neutral-300 px-2 py-1.5">{item.description}</td>
                <td className="border border-neutral-300 px-2 py-1.5 text-center">{item.quantity}</td>
                <td className="border border-neutral-300 px-2 py-1.5 text-right">
                  {item.rate ? `₹${item.rate.toFixed(2)}` : ''}
                </td>
                <td className="border border-neutral-300 px-2 py-1.5 text-right">
                  {item.amount ? `₹${item.amount.toFixed(2)}` : ''}
                </td>
              </tr>
            ))}
            {/* Subtotal */}
            <tr className="bg-neutral-50">
              <td colSpan="3" className="border border-neutral-300 px-2 py-1.5 text-right font-bold">
                Subtotal
              </td>
              <td className="border border-neutral-300 px-2 py-1.5 text-right font-semibold">
                {challan.subtotal ? `₹${challan.subtotal.toFixed(2)}` : ''}
              </td>
            </tr>
            {/* CGST */}
            {challan.cgst_percentage > 0 && (
              <tr>
                <td colSpan="3" className="border border-neutral-300 px-2 py-1.5 text-right">
                  CGST ({challan.cgst_percentage}%)
                </td>
                <td className="border border-neutral-300 px-2 py-1.5 text-right">
                  ₹{(challan.cgst_amount || 0).toFixed(2)}
                </td>
              </tr>
            )}
            {/* SGST */}
            {challan.sgst_percentage > 0 && (
              <tr>
                <td colSpan="3" className="border border-neutral-300 px-2 py-1.5 text-right">
                  SGST ({challan.sgst_percentage}%)
                </td>
                <td className="border border-neutral-300 px-2 py-1.5 text-right">
                  ₹{(challan.sgst_amount || 0).toFixed(2)}
                </td>
              </tr>
            )}
            {/* Transport */}
            {challan.transport_charges > 0 && (
              <tr>
                <td colSpan="3" className="border border-neutral-300 px-2 py-1.5 text-right">
                  Transport
                </td>
                <td className="border border-neutral-300 px-2 py-1.5 text-right">
                  ₹{(challan.transport_charges || 0).toFixed(2)}
                </td>
              </tr>
            )}
            {/* Labour Charges */}
            {challan.labour_charges > 0 && (
              <tr>
                <td colSpan="3" className="border border-neutral-300 px-2 py-1.5 text-right">
                  Labour
                </td>
                <td className="border border-neutral-300 px-2 py-1.5 text-right">
                  ₹{(challan.labour_charges || 0).toFixed(2)}
                </td>
              </tr>
            )}
            {/* Total */}
            <tr className="bg-neutral-100 font-bold">
              <td colSpan="3" className="border border-neutral-300 px-2 py-2 text-right">
                Total
              </td>
              <td className="border border-neutral-300 px-2 py-2 text-right">
                {challan.total_amount ? `₹${challan.total_amount.toFixed(2)}` : ''}
              </td>
            </tr>
          </tbody>
        </table>

        {/* Footer */}
        <div className="flex justify-between text-[10px] mt-4">
          <div>
            {gstin && (
              <p className="font-semibold mb-1">GSTIN No. {gstin}</p>
            )}
            <p className="text-[9px] text-neutral-600 leading-tight">
              Bill will be made on confirmation of this<br />
              memo and approval of goods.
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
