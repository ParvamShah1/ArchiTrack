'use client'

import { useState, useEffect, useTransition } from 'react'
import { Share } from 'lucide-react'
import { actionBtn } from '../../action-styles'
import { dueText } from '../../figure'
import PaymentFilters from './payment-filters'
import ScreenDialog from './screen-dialog'

export default function DownloadLedgerButton({ customer, challans, payments, returns = [], totalReturned = 0, totalBilled, totalPaid, totalPending, site, sites = [], tenant, openingBalance = null, periodStart = null, periodEnd = null }) {
  const [isOpen, setIsOpen] = useState(false)
  // A new period or site is loading: the figures in the props are still the old ones
  const [isUpdating, startUpdating] = useTransition()
  const [loading, setLoading] = useState(null) // 'download' | 'share' | null
  // File sharing (WhatsApp etc. via the OS share sheet) exists only on some
  // devices — mostly phones. Detected after mount so SSR and hydration match.
  const [canShareFiles, setCanShareFiles] = useState(false)
  useEffect(() => {
    setCanShareFiles(typeof navigator !== 'undefined' && !!navigator.canShare)
  }, [])

  const generateLedger = async (mode) => {
    setLoading(mode)
    try {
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

      const siteLabel = site
        ? `${site.address}${site.flat_number ? `, ${site.flat_number}` : ''}`
        : null

      pdf.setFontSize(12)
      pdf.setFont('helvetica', 'normal')
      pdf.text(siteLabel ? 'Customer Ledger (Site-wise)' : 'Customer Ledger', margin, y)
      y += 10

      // Customer info
      pdf.setFontSize(11)
      pdf.setFont('helvetica', 'bold')
      pdf.text(`Customer: ${customer.name}`, margin, y)
      y += 6
      pdf.setFont('helvetica', 'normal')
      if (siteLabel) {
        pdf.text(`Site: ${siteLabel}`, margin, y)
        y += 6
      }
      if (customer.phone) {
        pdf.text(`Phone: ${customer.phone}`, margin, y)
        y += 6
      }

      const fmtDate = (s) => new Date(s).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })

      const today = fmtDate(new Date())
      pdf.text(`Date: ${today}`, margin, y)
      y += 6

      if (periodStart || periodEnd) {
        pdf.text(`Period: ${periodStart ? fmtDate(periodStart) : 'Beginning'} to ${periodEnd ? fmtDate(periodEnd) : today}`, margin, y)
        y += 6
      }
      y += 4

      // Divider
      pdf.setDrawColor(200)
      pdf.line(margin, y, pageWidth - margin, y)
      y += 8

      const formatAmt = (amt) => `Rs. ${Number(amt).toLocaleString('en-IN')}`
      const formatBalance = (amt) => amt < 0 ? `${formatAmt(Math.abs(amt))} (Credit)` : formatAmt(amt)
      const hasOpening = openingBalance !== null && openingBalance !== undefined

      // Balance carried forward from before the selected period
      if (hasOpening) {
        pdf.setFillColor(245, 245, 245)
        pdf.rect(margin, y - 5, contentWidth, 9, 'F')
        pdf.setFontSize(11)
        pdf.setFont('helvetica', 'bold')
        pdf.text('Opening Balance (Carried Forward)', margin + 2, y)
        if (openingBalance > 0) pdf.setTextColor(220, 120, 0)
        else if (openingBalance < 0) pdf.setTextColor(34, 139, 34)
        pdf.text(formatBalance(openingBalance), pageWidth - margin - 2, y, { align: 'right' })
        pdf.setTextColor(0)
        pdf.setFont('helvetica', 'normal')
        y += 10
      }

      // Challans Table
      if (challans.length > 0) {
        pdf.setFontSize(13)
        pdf.setFont('helvetica', 'bold')
        pdf.text(siteLabel ? 'Challans (This Site)' : 'Challans', margin, y)
        y += 8

        // Table header
        const challanCols = [
          { label: 'Challan #', x: margin, width: 35 },
          { label: 'Date', x: margin + 40, width: 45 },
          { label: 'Amount', x: pageWidth - margin - 40, width: 40, align: 'right' },
        ]

        pdf.setFontSize(10)
        pdf.setFont('helvetica', 'bold')
        pdf.setFillColor(245, 245, 245)
        pdf.rect(margin, y - 4, contentWidth, 8, 'F')
        challanCols.forEach(col => {
          if (col.align === 'right') {
            pdf.text(col.label, col.x + col.width, y, { align: 'right' })
          } else {
            pdf.text(col.label, col.x, y)
          }
        })
        y += 8

        pdf.setFont('helvetica', 'normal')
        // Oldest first (1 → 31); the page itself lists newest first
        const chronological = [...challans].sort((a, b) =>
          String(a.date).localeCompare(String(b.date)) ||
          String(a.challan_number).localeCompare(String(b.challan_number), undefined, { numeric: true })
        )
        chronological.forEach((challan) => {
          checkPageBreak(8)
          const dateStr = new Date(challan.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
          pdf.text(String(challan.challan_number), challanCols[0].x, y)
          pdf.text(dateStr, challanCols[1].x, y)
          pdf.text(formatAmt(challan.total_amount), challanCols[2].x + challanCols[2].width, y, { align: 'right' })
          y += 7
        })

        y += 5
        pdf.setDrawColor(200)
        pdf.line(margin, y, pageWidth - margin, y)
        y += 8
      }

      // Goods returned (credits)
      if (returns.length > 0) {
        checkPageBreak(20)
        pdf.setFontSize(13)
        pdf.setFont('helvetica', 'bold')
        pdf.text(siteLabel ? 'Goods Returned (This Site)' : 'Goods Returned', margin, y)
        y += 8

        const retCols = [
          { label: 'Return #', x: margin },
          { label: 'Date', x: margin + 25 },
          { label: 'Challan #', x: margin + 60 },
          { label: 'Items', x: margin + 85 },
        ]
        pdf.setFontSize(10)
        pdf.setFillColor(245, 245, 245)
        pdf.rect(margin, y - 4, contentWidth, 8, 'F')
        retCols.forEach(col => pdf.text(col.label, col.x, y))
        pdf.text('Credit', pageWidth - margin, y, { align: 'right' })
        y += 8

        pdf.setFont('helvetica', 'normal')
        const chronologicalReturns = [...returns].sort((a, b) => String(a.return_date).localeCompare(String(b.return_date)))
        chronologicalReturns.forEach((ret) => {
          checkPageBreak(8)
          const items = (ret.challan_return_items || [])
            .map(it => `${Number(it.quantity).toLocaleString('en-IN')} x ${it.description}`)
            .join(', ')
          const truncated = items.length > 45 ? items.substring(0, 42) + '...' : items
          pdf.text(String(ret.return_number), retCols[0].x, y)
          pdf.text(fmtDate(ret.return_date), retCols[1].x, y)
          pdf.text(String(ret.challan?.challan_number ?? '-'), retCols[2].x, y)
          pdf.text(truncated || '-', retCols[3].x, y)
          pdf.text(formatAmt(ret.total_amount), pageWidth - margin, y, { align: 'right' })
          y += 7
        })

        y += 5
        pdf.setDrawColor(200)
        pdf.line(margin, y, pageWidth - margin, y)
        y += 8
      }

      // Payment History Table
      if (payments.length > 0) {
        checkPageBreak(20)
        pdf.setFontSize(13)
        pdf.setFont('helvetica', 'bold')
        pdf.text(siteLabel ? 'Payments (This Site)' : 'Payment History', margin, y)
        y += 6
        if (siteLabel) {
          pdf.setFontSize(9)
          pdf.setFont('helvetica', 'italic')
          pdf.setTextColor(120)
          pdf.text('Payments recorded against this site or its challans', margin, y)
          pdf.setTextColor(0)
          y += 5
        }
        y += 2

        const payCols = [
          { label: 'Date', x: margin, width: 35 },
          { label: 'Amount', x: margin + 40, width: 35 },
          { label: 'Method', x: margin + 80, width: 30 },
          { label: 'Notes', x: margin + 115, width: 50 },
        ]

        pdf.setFontSize(10)
        pdf.setFont('helvetica', 'bold')
        pdf.setFillColor(245, 245, 245)
        pdf.rect(margin, y - 4, contentWidth, 8, 'F')
        payCols.forEach(col => pdf.text(col.label, col.x, y))
        y += 8

        pdf.setFont('helvetica', 'normal')
        payments.forEach((payment) => {
          checkPageBreak(8)
          const dateStr = new Date(payment.payment_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
          pdf.text(dateStr, payCols[0].x, y)
          pdf.text(formatAmt(payment.amount), payCols[1].x, y)
          pdf.text(payment.payment_method || '', payCols[2].x, y)
          const notes = payment.notes || '-'
          const truncated = notes.length > 30 ? notes.substring(0, 27) + '...' : notes
          pdf.text(truncated, payCols[3].x, y)
          y += 7
        })
      }

      // Account Summary — right-aligned at bottom
      y += 5
      checkPageBreak((hasOpening ? 45 : 35) + (totalReturned > 0 ? 7 : 0))
      pdf.setDrawColor(200)
      pdf.line(margin, y, pageWidth - margin, y)
      y += 8

      const rightX = pageWidth - margin
      const labelX = rightX - 70

      pdf.setFontSize(13)
      pdf.setFont('helvetica', 'bold')
      pdf.text(siteLabel ? 'Site Summary' : 'Account Summary', rightX, y, { align: 'right' })
      y += 8

      // Site-wise ledger: all figures scoped to this site — paid is the
      // sum of the (already site-filtered) payments shown above.
      const paidShown = siteLabel
        ? payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
        : totalPaid
      // With a period filter the opening balance rolls into the closing figure;
      // otherwise the balance is just the period figures as before.
      const periodPending = siteLabel ? totalBilled - totalReturned - paidShown : totalPending
      const pendingShown = hasOpening ? openingBalance + totalBilled - totalReturned - paidShown : periodPending

      pdf.setFontSize(11)
      pdf.setFont('helvetica', 'normal')

      if (hasOpening) {
        pdf.text('Opening Balance (B/F):', labelX, y)
        pdf.text(formatBalance(openingBalance), rightX, y, { align: 'right' })
        y += 7
      }

      const billedLabel = siteLabel ? 'Billed (This Site):' : hasOpening ? 'Billed (This Period):' : 'Total Billed:'
      pdf.text(billedLabel, labelX, y)
      pdf.text(formatAmt(totalBilled), rightX, y, { align: 'right' })
      y += 7

      if (totalReturned > 0) {
        pdf.text(siteLabel ? 'Returned (This Site):' : hasOpening ? 'Returned (This Period):' : 'Goods Returned:', labelX, y)
        pdf.text(`- ${formatAmt(totalReturned)}`, rightX, y, { align: 'right' })
        y += 7
      }

      const paidLabel = siteLabel ? 'Paid (This Site):' : hasOpening ? 'Paid (This Period):' : 'Total Paid:'
      pdf.text(paidLabel, labelX, y)
      pdf.setTextColor(34, 139, 34)
      pdf.text(formatAmt(paidShown), rightX, y, { align: 'right' })
      pdf.setTextColor(0)
      y += 7

      pdf.setFont('helvetica', 'bold')
      const balanceLabel = hasOpening ? 'Closing Balance:' : siteLabel ? 'Balance (This Site):' : 'Total Pending:'
      pdf.text(balanceLabel, labelX, y)
      if (pendingShown > 0) pdf.setTextColor(220, 120, 0)
      else if (pendingShown < 0) pdf.setTextColor(34, 139, 34)
      pdf.text(formatBalance(pendingShown), rightX, y, { align: 'right' })
      pdf.setTextColor(0)

      const fileSuffix = siteLabel ? `_${siteLabel.replace(/[^\w]+/g, '_').slice(0, 40)}` : ''
      const filename = `Ledger_${customer.name.replace(/\s+/g, '_')}${fileSuffix}.pdf`

      if (mode === 'share') {
        const file = new File([pdf.output('blob')], filename, { type: 'application/pdf' })
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({
              files: [file],
              title: filename,
              text: `${siteLabel ? 'Site ledger' : 'Ledger'} for ${customer.name}`,
            })
          } catch (err) {
            // Closing the share sheet is not an error; anything else falls back to a download
            if (err?.name !== 'AbortError') pdf.save(filename)
          }
          return
        }
      }
      pdf.save(filename)
    } catch (err) {
      console.error('PDF generation failed:', err)
      alert('Failed to generate PDF. Please try again.')
    } finally {
      setLoading(null)
    }
  }

  const busy = !!loading || isUpdating
  const rows = [
    { label: 'Challans', value: challans.length },
    { label: 'Payments', value: payments.length },
    ...(returns.length > 0 ? [{ label: 'Goods returned', value: returns.length }] : []),
    {
      label: `${totalPending < 0 ? 'Advance' : 'Balance'}${periodStart || periodEnd ? ', this period' : ' today'}`,
      value: `₹${Math.abs(totalPending).toLocaleString('en-IN')}`,
      tone: totalPending > 0 ? dueText : totalPending < 0 ? 'status-ok' : '',
    },
  ]

  return (
    <>
      <button type="button" onClick={() => setIsOpen(true)} className={actionBtn}>
        <Share size={18} className="hidden md:block" />
        Share ledger
      </button>

      {isOpen && (
        <ScreenDialog title="Share ledger" sub={customer.name} onClose={() => setIsOpen(false)} disabled={!!loading}>
          <div className="flex flex-col gap-4 -mb-28 md:mb-0">
            <PaymentFilters customerId={customer.id} sites={sites} idPrefix="share-ledger" startTransition={startUpdating} />

            <section className="flex flex-col gap-2.5" aria-busy={isUpdating}>
              <h3 className="section-title">In the PDF</h3>
              <div className={`list-card transition-opacity ${isUpdating ? 'opacity-50' : ''}`}>
                {rows.map(r => (
                  <div key={r.label} className="flex items-center justify-between gap-4 min-h-[48px] max-md:min-h-[44px] py-1.5">
                    <span className="muted">{r.label}</span>
                    <span className={`font-semibold tabular-nums ${r.tone || ''}`}>{r.value}</span>
                  </div>
                ))}
              </div>
            </section>

            {canShareFiles && (
              <button type="button" onClick={() => generateLedger('share')} disabled={busy} className="btn btn-primary h-14 max-md:h-[46px] text-[19px] max-md:text-[15px]">
                {loading === 'share' ? 'Preparing' : 'Share PDF'}
              </button>
            )}
            <button
              type="button"
              onClick={() => generateLedger('download')}
              disabled={busy}
              className={canShareFiles ? 'btn btn-soft h-[50px] max-md:h-[44px] text-[17px] max-md:text-[15px]' : 'btn btn-primary h-14 max-md:h-[46px] text-[19px] max-md:text-[15px]'}
            >
              {loading === 'download' ? 'Preparing' : site ? 'Download site ledger' : 'Download PDF'}
            </button>
          </div>
        </ScreenDialog>
      )}
    </>
  )
}
