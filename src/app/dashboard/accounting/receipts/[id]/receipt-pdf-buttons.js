'use client'

import { useEffect, useState } from 'react'
import { Download, Share2 } from 'lucide-react'
import { amountInWords } from '@/lib/gst'
import { formatDate } from '@/lib/utils'
import { money } from '@/lib/accounting-ledger'

// The PDF's built-in font has no ₹ sign
const rs = (n) => `Rs. ${Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

async function buildPdf(receipt, tenant) {
  const { jsPDF } = await import('jspdf')
  const pdf = new jsPDF({ unit: 'mm', format: 'a5', orientation: 'landscape' })
  const width = pdf.internal.pageSize.getWidth()
  const height = pdf.internal.pageSize.getHeight()
  const left = 14
  const right = width - 14
  let y = 16
  const line = (label, value) => {
    const lines = pdf.splitTextToSize(String(value), right - left - 42)
    if (y + lines.length * 5 > height - 28) { pdf.addPage(); y = 16 }
    pdf.setFont('helvetica', 'normal').text(label, left, y)
    pdf.setFont('helvetica', 'bold').text(lines, left + 42, y)
    y += lines.length * 5 + 2
  }

  pdf.setFont('helvetica', 'bold').setFontSize(14)
  pdf.text(tenant?.business_name || tenant?.name || '', left, y)
  pdf.setFontSize(12).text(receipt.status === 'cancelled' ? 'RECEIPT (CANCELLED)' : 'RECEIPT', right, y, { align: 'right' })
  y += 5
  pdf.setFont('helvetica', 'normal').setFontSize(9)
  if (tenant?.gstin) { pdf.text(`GSTIN: ${tenant.gstin}`, left, y); y += 4 }
  pdf.line(left, y, right, y)
  y += 7

  pdf.setFontSize(10)
  line('Receipt no.', receipt.receipt_number)
  line('Date', formatDate(receipt.receipt_date))
  line('Received from', [receipt.party_firm_name || receipt.party_name, receipt.party_gstin && `GSTIN ${receipt.party_gstin}`].filter(Boolean).join(', '))
  line('Amount', rs(receipt.amount))
  line('In words', amountInWords(Number(receipt.amount)))
  line('Paid by', [receipt.payment_method, receipt.reference_no].filter(Boolean).join(', '))
  const matched = receipt.allocations.reduce((s, a) => s + Number(a.amount), 0)
  const onAccount = money(Number(receipt.amount) - matched)
  if (receipt.status !== 'cancelled') {
    line('For', [
      ...receipt.allocations.map(a => `Invoice ${a.invoice?.invoice_number} (${rs(a.amount)})`),
      onAccount > 0 && `On account (${rs(onAccount)})`,
    ].filter(Boolean).join(', '))
  }
  pdf.setFont('helvetica', 'normal').text('Authorised signatory', right, height - 12, { align: 'right' })
  return pdf
}

export default function ReceiptPdfButtons({ receipt, tenant }) {
  const [busy, setBusy] = useState(false)
  const [canShare, setCanShare] = useState(false)
  useEffect(() => { setCanShare(!!navigator.canShare) }, [])
  const fileName = `Receipt-${receipt.receipt_number.replace(/\//g, '-')}.pdf`

  async function run(share) {
    setBusy(true)
    try {
      const pdf = await buildPdf(receipt, tenant)
      const file = new File([pdf.output('blob')], fileName, { type: 'application/pdf' })
      if (share && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: fileName })
        } catch (err) {
          if (err?.name !== 'AbortError') pdf.save(fileName)
        }
      } else pdf.save(fileName)
    } catch (err) {
      console.error('Receipt PDF failed:', err)
      alert('The PDF could not be made. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button type="button" onClick={() => run(false)} disabled={busy}
        className="flex items-center gap-2 px-5 py-2.5 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium transition-colors disabled:opacity-50">
        <Download size={18} /> Download PDF
      </button>
      {canShare && (
        <button type="button" onClick={() => run(true)} disabled={busy}
          className="flex items-center gap-2 px-5 py-2.5 bg-green-600 hover:bg-green-700 text-white rounded-xl font-medium transition-colors disabled:opacity-50">
          <Share2 size={18} /> Share
        </button>
      )}
    </>
  )
}
