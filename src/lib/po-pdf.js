// Purchase order PDF (feature 'purchase_orders'), built in the browser with
// jsPDF text (not a screenshot), so it stays sharp and small for WhatsApp.
// Client-only: jspdf is loaded on demand.

import { groupByType, poSupplierName } from '@/lib/purchase-orders'

const fmt = (n) => {
  const v = Number(n) || 0
  return Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/\.?0+$/, '')
}

export function poPdfFilename(po) {
  const supplier = poSupplierName(po).replace(/[^\w]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40)
  return `${po.po_number}${supplier ? `_${supplier}` : ''}.pdf`
}

/**
 * The PO as a jsPDF document.
 *   letterhead: { businessName, address, phone, gstin }
 *   lines: the ticked lines [{ description, productType, quantity }]
 */
export async function buildPOPdf({ letterhead, po, lines, notes }) {
  const { jsPDF } = await import('jspdf')
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const pageW = pdf.internal.pageSize.getWidth()
  const pageH = pdf.internal.pageSize.getHeight()
  const m = 15
  const right = pageW - m
  const contentW = pageW - m * 2
  let y = m + 2

  // Columns: # | Item | Qty
  const colNo = m + 2
  const colItem = m + 14
  const colQty = right - 2
  const itemW = colQty - 24 - colItem

  const tableHeader = () => {
    pdf.setFillColor(240, 240, 240)
    pdf.rect(m, y - 5, contentW, 8, 'F')
    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(10)
    pdf.text('#', colNo, y)
    pdf.text('Item', colItem, y)
    pdf.text('Qty', colQty, y, { align: 'right' })
    pdf.setFont('helvetica', 'normal')
    y += 8
  }
  const ensure = (needed, repeatHeader = true) => {
    if (y + needed <= pageH - m) return
    pdf.addPage()
    y = m + 2
    if (repeatHeader) tableHeader()
  }

  // Letterhead
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(18)
  pdf.text(letterhead?.businessName || 'Business', m, y)
  y += 6
  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(9)
  pdf.setTextColor(90)
  const sub = []
  if (letterhead?.address) sub.push(...pdf.splitTextToSize(letterhead.address, contentW))
  const contact = [letterhead?.phone && `Tel.: ${letterhead.phone}`, letterhead?.gstin && `GSTIN: ${letterhead.gstin}`].filter(Boolean).join('   ')
  if (contact) sub.push(contact)
  for (const s of sub) {
    pdf.text(s, m, y)
    y += 4.5
  }
  pdf.setTextColor(0)
  y += 2

  // Title band
  pdf.setDrawColor(0)
  pdf.setLineWidth(0.4)
  pdf.line(m, y, right, y)
  y += 8
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(14)
  pdf.text('PURCHASE ORDER', m, y)
  pdf.setFontSize(11)
  pdf.text(po.po_number, right, y, { align: 'right' })
  y += 8

  // To / date
  const date = new Date(po.sent_at || Date.now()).toLocaleDateString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata',
  })
  pdf.setFontSize(10)
  pdf.setFont('helvetica', 'normal')
  pdf.text('To:', m, y)
  pdf.setFont('helvetica', 'bold')
  pdf.text(pdf.splitTextToSize(poSupplierName(po), contentW - 70)[0], m + 9, y)
  pdf.setFont('helvetica', 'normal')
  pdf.text(`Date: ${date}`, right, y, { align: 'right' })
  y += 4
  pdf.setLineWidth(0.2)
  pdf.setDrawColor(200)
  pdf.line(m, y, right, y)
  y += 8

  // Items, grouped by product type
  tableHeader()
  let n = 0
  for (const [type, group] of groupByType(lines)) {
    ensure(14)
    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(10)
    pdf.text(type, colItem, y)
    pdf.setFont('helvetica', 'normal')
    y += 6
    for (const l of group) {
      const wrapped = pdf.splitTextToSize(String(l.description || 'Item'), itemW)
      const h = wrapped.length * 4.6 + 2.4
      ensure(h)
      pdf.setFontSize(10)
      pdf.text(String(++n), colNo, y)
      pdf.text(wrapped, colItem, y)
      pdf.setFont('helvetica', 'bold')
      pdf.text(fmt(l.quantity), colQty, y, { align: 'right' })
      pdf.setFont('helvetica', 'normal')
      y += h
      pdf.setDrawColor(230)
      pdf.line(m, y - 3.6, right, y - 3.6)
    }
    y += 1.5
  }

  // Totals
  ensure(18, false)
  pdf.setDrawColor(0)
  pdf.setLineWidth(0.4)
  pdf.line(m, y - 2, right, y - 2)
  y += 4
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(10.5)
  pdf.text(`Total items: ${lines.length}`, m + 2, y)
  pdf.text(`Total quantity: ${fmt(lines.reduce((s, l) => s + Number(l.quantity || 0), 0))}`, colQty, y, { align: 'right' })
  y += 10

  // Note
  if (notes?.trim()) {
    const wrapped = pdf.splitTextToSize(notes.trim(), contentW - 4)
    ensure(wrapped.length * 4.6 + 8, false)
    pdf.setFontSize(10)
    pdf.text('Note', m + 2, y)
    y += 5.5
    pdf.setFont('helvetica', 'normal')
    pdf.text(wrapped, m + 2, y)
  }

  return pdf
}
