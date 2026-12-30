'use client'

import { useEffect, useState } from 'react'
import { Download, Share2 } from 'lucide-react'
import { amountInWords } from '@/lib/gst'
import { formatDate } from '@/lib/utils'
import { money } from '@/lib/accounting-ledger'

// The PDF's built-in font has no ₹ sign
const rs = (n) => `Rs. ${Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

// Laid out like Tally's formal receipt, plus GSTIN and the invoices it is for.
// supplier: a payment voucher for money paid to a supplier.
async function buildPdf(receipt, tenant, supplier) {
  const { jsPDF } = await import('jspdf')
  const pdf = new jsPDF({ unit: 'mm', format: 'a5', orientation: 'landscape' })
  const width = pdf.internal.pageSize.getWidth()
  const height = pdf.internal.pageSize.getHeight()
  const left = 14
  const right = width - 14
  const cancelled = receipt.status === 'cancelled'
  const cheque = receipt.payment_method === 'Cheque'
  let y = 12

  pdf.setFont('helvetica', 'normal').setFontSize(10)
  pdf.text(`No.: ${receipt.receipt_number}`, left, y)
  pdf.text(`Dated: ${formatDate(receipt.receipt_date)}`, right, y, { align: 'right' })
  y += 7

  const centred = (text, size, bold = false) => {
    if (!text) return
    pdf.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size)
    for (const part of pdf.splitTextToSize(String(text).replace(/\s*\n\s*/g, ', '), right - left)) {
      pdf.text(part, width / 2, y, { align: 'center' })
      y += size * 0.45
    }
  }
  centred(tenant?.business_name || tenant?.name, 14, true)
  centred(tenant?.address, 9)
  centred([tenant?.gstin && `GSTIN: ${tenant.gstin}`, tenant?.phone && `Tel.: ${tenant.phone}`, tenant?.email && `E-Mail: ${tenant.email}`].filter(Boolean).join('   '), 9)
  y += 3
  centred(`${supplier ? 'PAYMENT VOUCHER' : 'RECEIPT'}${cancelled ? ' (CANCELLED)' : ''}`, 12, true)
  y += 3

  const line = (label, value) => {
    if (!value) return
    pdf.setFontSize(10)
    const lines = pdf.splitTextToSize(String(value), right - left - 48)
    if (y + lines.length * 5 > height - 24) { pdf.addPage(); y = 16 }
    pdf.setFont('helvetica', 'normal').text(label, left, y)
    pdf.setFont('helvetica', 'bold').text(lines, left + 48, y)
    y += lines.length * 5 + 1.5
  }
  line(supplier ? 'Paid to' : 'Received with thanks from', [
    receipt.party_firm_name || receipt.party_name,
    receipt.party_address,
    receipt.party_gstin && `GSTIN: ${receipt.party_gstin}`,
  ].filter(Boolean).join('\n'))
  line('The sum of', amountInWords(Number(receipt.amount)))
  line('By', [
    receipt.payment_method,
    receipt.reference_no && `no. ${receipt.reference_no}`,
    receipt.instrument_date && `dated ${formatDate(receipt.instrument_date)}`,
    receipt.party_bank && (supplier ? `to ${receipt.party_bank.replace('••', 'A/c ending ')}` : `drawn on ${receipt.party_bank}`),
  ].filter(Boolean).join(' '))
  line(supplier ? 'Paid from' : 'Received in', receipt.bank_label && receipt.bank_label.replace('••', 'A/c ending '))
  const onAccount = money(Number(receipt.amount) - receipt.allocations.reduce((s, a) => s + Number(a.amount), 0))
  if (!cancelled) {
    line('Towards', [
      ...receipt.allocations.map(a => `${supplier ? 'Bill' : 'Invoice'} ${a.invoice?.invoice_number} dated ${formatDate(a.invoice?.invoice_date)} (${rs(a.amount)})`),
      onAccount > 0 && `On account (${rs(onAccount)})`,
    ].filter(Boolean).join(', '))
  }
  line('Remarks', receipt.notes)

  pdf.setFont('helvetica', 'bold').setFontSize(12).text(rs(receipt.amount), left, height - 16)
  pdf.setFont('helvetica', 'normal').setFontSize(9)
  if (supplier) pdf.text("Receiver's Signature", left, height - 10)
  else if (cheque && !cancelled) pdf.text('Subject to realisation', left, height - 10)
  pdf.text(`for ${tenant?.business_name || tenant?.name || ''}`, right, height - 20, { align: 'right' })
  pdf.text('Authorised Signatory', right, height - 10, { align: 'right' })
  return pdf
}

export default function ReceiptPdfButtons({ receipt, tenant, supplier = false }) {
  const [busy, setBusy] = useState(false)
  const [canShare, setCanShare] = useState(false)
  useEffect(() => { setCanShare(!!navigator.canShare) }, [])
  const fileName = `${supplier ? 'Payment' : 'Receipt'}-${receipt.receipt_number.replace(/\//g, '-')}.pdf`

  async function run(share) {
    setBusy(true)
    try {
      const pdf = await buildPdf(receipt, tenant, supplier)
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
