'use client'

import { useState, useEffect } from 'react'
import { Download, Share2 } from 'lucide-react'
import { groupLedgerBySite, siteName } from '@/lib/site-ledger'
import { CREDIT_REASONS } from '@/lib/credit-note'
import { DEBIT_REASONS } from '@/lib/debit-note'

// The accounting ledger is the same PDF with invoices and receipts in it
const BOOKS = {
  operations: { title: 'Customer Ledger', bill: 'Challan', bills: 'Challans', returns: 'Goods Returned', returned: 'Returned', returnNo: 'Return #', payments: 'Payments', history: 'Payment History', noSite: undefined, file: 'Ledger' },
  accounting: { title: 'Accounting Ledger', bill: 'Invoice', bills: 'Tax Invoices', returns: 'Credit Notes', returned: 'Credited', returnNo: 'Credit note', payments: 'Receipts', history: 'Receipts',
    noSite: { none: 'Invoices without one site', account: 'Receipts not tied to one site' }, file: 'Accounting_Ledger' },
  supplier: { title: 'Supplier Ledger', bill: 'Bill', bills: 'GST Bills', returns: 'Debit Notes', returned: 'Debited', returnNo: 'Debit note', payments: 'Payments', history: 'Payments', party: 'Supplier', negative: 'Advance', file: 'Supplier_Ledger' },
}

export default function DownloadLedgerButton({ book = 'operations', customer, challans, payments, returns = [], totalReturned = 0, totalBilled, totalPaid, totalPending, site, sites = [], siteWise = false, tenant, openingBalance = null, periodStart = null, periodEnd = null }) {
  const words = BOOKS[book]
  const [loading, setLoading] = useState(null) // 'download' | 'share' | null
  // File sharing (WhatsApp etc. via the OS share sheet) exists only on some
  // devices — mostly phones. Detected after mount so SSR and hydration match.
  const [canShareFiles, setCanShareFiles] = useState(false)
  useEffect(() => {
    setCanShareFiles(typeof navigator !== 'undefined' && !!navigator.canShare)
  }, [])

  // "All Sites (total + site-wise)" also lists every site with its own balance
  const siteGroups = site ? [] : groupLedgerBySite({ sites, challans, returns, payments, names: words.noSite })
  const canSplit = siteGroups.some(g => g.isSite)

  const generateLedger = async (mode) => {
    const splitBySite = canSplit && siteWise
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

      const siteLabel = site ? siteName(site) : null

      pdf.setFontSize(12)
      pdf.setFont('helvetica', 'normal')
      pdf.text(siteLabel || splitBySite ? `${words.title} (Site-wise)` : words.title, margin, y)
      y += 10

      // Customer info
      pdf.setFontSize(11)
      pdf.setFont('helvetica', 'bold')
      pdf.text(`${words.party || 'Customer'}: ${(book !== 'operations' && customer.firm_name) || customer.name}`, margin, y)
      y += 6
      pdf.setFont('helvetica', 'normal')
      if (book !== 'operations' && customer.gstin) {
        pdf.text(`GSTIN: ${customer.gstin}`, margin, y)
        y += 6
      }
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
      const formatBalance = (amt) => amt < 0 ? `${formatAmt(Math.abs(amt))} (${words.negative || 'Credit'})` : formatAmt(amt)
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

      const drawChallans = (challans, title, titleSize = 13) => {
        if (challans.length === 0) return
        checkPageBreak(24)
        pdf.setFontSize(titleSize)
        pdf.setFont('helvetica', 'bold')
        pdf.text(title, margin, y)
        y += 8

        // Table header
        const challanCols = [
          { label: `${words.bill} #`, x: margin, width: 35 },
          { label: 'Date', x: margin + (book === 'supplier' ? 90 : 40), width: 45 },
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
      const drawReturns = (returns, title, titleSize = 13) => {
        if (returns.length === 0) return
        checkPageBreak(24)
        pdf.setFontSize(titleSize)
        pdf.setFont('helvetica', 'bold')
        pdf.text(title, margin, y)
        y += 8

        const withReason = book !== 'operations'
        // A supplier's bill has two numbers, so it needs more room
        const at = book === 'supplier' ? [35, 65, 122] : withReason ? [40, 75, 105] : [25, 60, 85]
        const reasons = book === 'supplier' ? DEBIT_REASONS : CREDIT_REASONS
        const retCols = [
          { label: words.returnNo, x: margin },
          { label: 'Date', x: margin + at[0] },
          { label: `${words.bill} #`, x: margin + at[1] },
          { label: withReason ? 'Reason' : 'Items', x: margin + at[2] },
        ]
        pdf.setFontSize(10)
        pdf.setFillColor(245, 245, 245)
        pdf.rect(margin, y - 4, contentWidth, 8, 'F')
        retCols.forEach(col => pdf.text(col.label, col.x, y))
        pdf.text(book === 'supplier' ? 'Amount' : 'Credit', pageWidth - margin, y, { align: 'right' })
        y += 8

        pdf.setFont('helvetica', 'normal')
        const chronologicalReturns = [...returns].sort((a, b) => String(a.return_date).localeCompare(String(b.return_date)))
        chronologicalReturns.forEach((ret) => {
          checkPageBreak(8)
          const items = reasons[ret.reason_code] || (ret.challan_return_items || [])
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

      const drawPayments = (payments, title, titleSize = 13) => {
        if (payments.length === 0) return
        checkPageBreak(24)
        pdf.setFontSize(titleSize)
        pdf.setFont('helvetica', 'bold')
        pdf.text(title, margin, y)
        y += 6
        if (siteLabel) {
          pdf.setFontSize(9)
          pdf.setFont('helvetica', 'italic')
          pdf.setTextColor(120)
          pdf.text(`${words.payments} recorded against this site or its ${words.bill.toLowerCase()}s`, margin, y)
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

      // Every site with its own balance, adding up to the account balance
      const drawSiteBalances = () => {
        const anyReturned = totalReturned > 0
        const edge = { billed: margin + 95, returned: margin + 119, paid: margin + 144, balance: pageWidth - margin - 2 }
        checkPageBreak(30)
        pdf.setFontSize(13)
        pdf.setFont('helvetica', 'bold')
        pdf.text(hasOpening ? 'This Period by Site' : 'Balance by Site', margin, y)
        y += 8
        pdf.setFontSize(9)
        pdf.setFillColor(245, 245, 245)
        pdf.rect(margin, y - 4, contentWidth, 7, 'F')
        pdf.text('Site', margin + 2, y)
        pdf.text('Billed', edge.billed, y, { align: 'right' })
        if (anyReturned) pdf.text(words.returned, edge.returned, y, { align: 'right' })
        pdf.text('Paid', edge.paid, y, { align: 'right' })
        pdf.text('Balance', edge.balance, y, { align: 'right' })
        y += 8

        const row = (name, { billed, returned, paid, balance }) => {
          const lines = pdf.splitTextToSize(name, 66)
          checkPageBreak(lines.length * 4 + 4)
          pdf.text(lines, margin + 2, y)
          if (billed != null) pdf.text(formatAmt(billed), edge.billed, y, { align: 'right' })
          if (anyReturned && returned != null) pdf.text(formatAmt(returned), edge.returned, y, { align: 'right' })
          if (paid != null) pdf.text(formatAmt(paid), edge.paid, y, { align: 'right' })
          pdf.text(formatBalance(balance), edge.balance, y, { align: 'right' })
          y += lines.length * 4 + 3
        }
        pdf.setFont('helvetica', 'normal')
        if (hasOpening) row('Opening balance (all sites)', { balance: openingBalance })
        siteGroups.forEach(g => row(g.name, g))

        checkPageBreak(12)
        pdf.setDrawColor(200)
        pdf.line(margin, y - 3, pageWidth - margin, y - 3)
        y += 3
        pdf.setFont('helvetica', 'bold')
        const total = (key) => siteGroups.reduce((n, g) => n + g[key], 0)
        row('Total', {
          billed: total('billed'),
          returned: total('returned'),
          paid: total('paid'),
          balance: total('balance') + (hasOpening ? openingBalance : 0),
        })
        y += 6
      }

      const drawSite = (g) => {
        checkPageBreak(40)
        pdf.setFontSize(12)
        pdf.setFont('helvetica', 'bold')
        const balanceText = `${hasOpening ? 'This period' : 'Balance'}: ${formatBalance(g.balance)}`
        // Payments not tied to a site have no balance of their own to show
        const showBalance = g.key !== 'account'
        const lines = pdf.splitTextToSize(g.name, showBalance ? 110 : contentWidth - 4)
        const height = lines.length * 5 + 4
        pdf.setFillColor(230, 230, 230)
        pdf.rect(margin, y - 5, contentWidth, height, 'F')
        pdf.text(lines, margin + 2, y)
        pdf.setFontSize(11)
        if (showBalance) pdf.text(balanceText, pageWidth - margin - 2, y, { align: 'right' })
        y += height + 3
        drawChallans(g.challans, words.bills, 11)
        drawReturns(g.returns, words.returns, 11)
        drawPayments(g.payments, words.payments, 11)
        y += 6
      }

      if (splitBySite) {
        drawSiteBalances()
        siteGroups.forEach(drawSite)
      } else {
        drawChallans(challans, siteLabel ? `${words.bills} (This Site)` : words.bills)
        drawReturns(returns, siteLabel ? `${words.returns} (This Site)` : words.returns)
        drawPayments(payments, siteLabel ? `${words.payments} (This Site)` : words.history)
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
        pdf.text(siteLabel ? `${words.returned} (This Site):` : hasOpening ? `${words.returned} (This Period):` : `${words.returns}:`, labelX, y)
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

      const fileSuffix = siteLabel ? `_${siteLabel.replace(/[^\w]+/g, '_').slice(0, 40)}` : splitBySite ? '_Site_wise' : ''
      const filename = `${words.file}_${customer.name.replace(/\s+/g, '_')}${fileSuffix}.pdf`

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

  return (
    <>
      <button
        onClick={() => generateLedger('download')}
        disabled={!!loading}
        className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-4 py-2.5 bg-brand text-brand-contrast rounded-xl hover:bg-brand-dark disabled:opacity-50 font-medium text-sm transition-colors"
      >
        <Download size={18} />
        {loading === 'download' ? 'Generating...' : site ? 'Download Site Ledger PDF' : 'Download Ledger PDF'}
      </button>
      {canShareFiles && (
        <button
          onClick={() => generateLedger('share')}
          disabled={!!loading}
          className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-4 py-2.5 bg-green-600 hover:bg-green-700 text-white rounded-xl disabled:opacity-50 font-medium text-sm transition-colors"
        >
          <Share2 size={18} />
          {loading === 'share' ? 'Sharing...' : 'Share'}
        </button>
      )}
    </>
  )
}
