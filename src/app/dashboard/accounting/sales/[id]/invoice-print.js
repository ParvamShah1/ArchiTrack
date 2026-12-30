'use client'

import { useState, useEffect } from 'react'
import { Printer, Share2 } from 'lucide-react'
import { CREDIT_REASONS } from '@/lib/credit-note'
import { DEBIT_REASONS } from '@/lib/debit-note'
import { amountInWords, stateNameFromCode } from '@/lib/gst'

async function loadCanvasLibs() {
  const [{ jsPDF }, html2canvasMod] = await Promise.all([
    import('jspdf'),
    import('html2canvas'),
  ])
  return { jsPDF, html2canvas: html2canvasMod.default }
}

// The three copies CGST Rule 48 asks for when goods are sold
const COPIES = ['Original for Recipient', 'Duplicate for Transporter', 'Triplicate for Supplier']

// `bill`: print a supplier's GST bill as our purchase voucher; `tenant` is then the supplier
// `creditNote`: print that credit note instead, with its lines and amounts in `invoice`
// `debitNote`: print that debit note, with the supplier as the buyer and the bill's number in `invoice`
export default function InvoicePrint({ invoice, tenant, creditNote = null, bill = null, debitNote = null }) {
  const [isMobile, setIsMobile] = useState(false)
  const [isSharing, setIsSharing] = useState(false)
  const [copy, setCopy] = useState(COPIES[0])

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768)
    check()
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [])

  // Renders the on-page template to an A4 PDF (clone → canvas → paginate)
  async function buildPdf() {
    const original = document.querySelector('.print-invoice')
    if (!original) return null

    const clone = original.cloneNode(true)
    clone.classList.add('pdf-clone')
    Object.assign(clone.style, {
      position: 'absolute', left: '-10000px', top: '0', zIndex: '-1',
      border: 'none', borderRadius: '0', padding: '0', margin: '0',
      width: '190mm', maxWidth: '190mm', background: '#ffffff', color: '#000000',
    })
    document.body.appendChild(clone)

    try {
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
      const { jsPDF, html2canvas } = await loadCanvasLibs()

      const canvas = await html2canvas(clone, {
        scale: 3, useCORS: true, logging: false, backgroundColor: '#ffffff',
        width: clone.scrollWidth, height: clone.scrollHeight,
        onclone: (doc) => {
          doc.documentElement.classList.remove('dark')
          const style = doc.createElement('style')
          style.textContent = `
            .pdf-clone { background:#fff !important; color:#000 !important; }
            .pdf-clone, .pdf-clone * { color:#000 !important; background-color:transparent !important; border-color:#000 !important; }
          `
          doc.head.appendChild(style)
        },
      })

      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
      const imgWidth = 190
      const xOffset = (210 - imgWidth) / 2
      const yOffset = 10
      const pageContentHeight = 277
      const fullHeight = (canvas.height * imgWidth) / canvas.width
      const Q = 0.92

      if (fullHeight <= pageContentHeight) {
        pdf.addImage(canvas.toDataURL('image/jpeg', Q), 'JPEG', xOffset, yOffset, imgWidth, fullHeight)
      } else {
        const pxPerMm = canvas.width / imgWidth
        const slicePx = Math.floor(pageContentHeight * pxPerMm)
        let y = 0, first = true
        while (y < canvas.height) {
          const h = Math.min(slicePx, canvas.height - y)
          const page = document.createElement('canvas')
          page.width = canvas.width
          page.height = h
          const ctx = page.getContext('2d')
          ctx.fillStyle = '#ffffff'
          ctx.fillRect(0, 0, page.width, page.height)
          ctx.drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h)
          if (!first) pdf.addPage()
          pdf.addImage(page.toDataURL('image/jpeg', Q), 'JPEG', xOffset, yOffset, imgWidth, h / pxPerMm)
          y += h
          first = false
        }
      }
      return pdf
    } finally {
      if (clone.parentNode) clone.parentNode.removeChild(clone)
    }
  }

  const fileName = `${bill ? 'Purchase' : debitNote ? 'Debit-Note' : creditNote ? 'Credit-Note' : 'Invoice'}-${String(bill?.entry_number || (debitNote || creditNote)?.note_number || invoice.invoice_number).replace(/\//g, '-')}.pdf`

  async function handleDownload() {
    const pdf = await buildPdf()
    if (pdf) pdf.save(fileName)
  }

  async function handleShare() {
    setIsSharing(true)
    try {
      const pdf = await buildPdf()
      if (!pdf) return
      const file = new File([pdf.output('blob')], fileName, { type: 'application/pdf' })
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: fileName })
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

  return (
    <div>
      <div className="mb-6 print-hidden flex gap-3 flex-wrap">
        {!creditNote && !debitNote && !bill && (
          <select value={copy} onChange={e => setCopy(e.target.value)} aria-label="Copy to print"
            className="px-4 py-2.5 text-base bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-white/10 rounded-xl">
            {COPIES.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        )}
        <button onClick={handleDownload}
          className="flex items-center gap-2 px-5 py-2.5 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium transition-colors">
          <Printer size={20} /> Download PDF
        </button>
        <button onClick={() => window.print()}
          className="flex items-center gap-2 px-5 py-2.5 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium transition-colors">
          <Printer size={20} /> Print
        </button>
        {isMobile && (
          <button onClick={handleShare} disabled={isSharing}
            className="flex items-center gap-2 px-5 py-2.5 bg-green-600 hover:bg-green-700 text-white rounded-xl font-medium transition-colors disabled:opacity-50">
            <Share2 size={20} /> {isSharing ? 'Sharing...' : 'Share'}
          </button>
        )}
      </div>

      <div className="overflow-x-auto print:overflow-visible">
        <InvoiceTemplate invoice={invoice} tenant={tenant} creditNote={creditNote} debitNote={debitNote} bill={bill} copy={copy} />
      </div>
    </div>
  )
}

// Black & white Tally-style tax invoice — no colours, no backgrounds.
function InvoiceTemplate({ invoice, tenant, creditNote, debitNote, bill, copy }) {
  const sellerState = tenant?.state_code || tenant?.gstin?.slice(0, 2)
  const taxSide = bill || debitNote ? 'Input' : 'Output'
  const ownName = bill ? invoice.buyer_name : tenant?.business_name || tenant?.name || ''
  const items = invoice.sales_invoice_items || []
  const igst = invoice.is_igst
  const bank = invoice.bank_details
  const ship = invoice.ship_to

  // HSN/SAC summary rows, grouped by code + rate
  const byHsn = new Map()
  for (const it of items) {
    const key = `${it.hsn_sac}|${Number(it.gst_rate)}`
    const row = byHsn.get(key) || {
      hsn_sac: it.hsn_sac, gst_rate: Number(it.gst_rate),
      taxable_value: 0, cgst_amount: 0, sgst_amount: 0, igst_amount: 0,
    }
    row.taxable_value += Number(it.taxable_value) || 0
    row.cgst_amount += Number(it.cgst_amount) || 0
    row.sgst_amount += Number(it.sgst_amount) || 0
    row.igst_amount += Number(it.igst_amount) || 0
    byHsn.set(key, row)
  }
  const hsnRows = [...byHsn.values()]
  const totalTax = Number(invoice.cgst_amount) + Number(invoice.sgst_amount) + Number(invoice.igst_amount)
  // Adding sq.ft to pieces means nothing: total only when every line has one unit
  const totalQty = new Set(items.map(i => i.unit)).size === 1 && items[0].quantity !== null
    ? `${Math.round(items.reduce((s, i) => s + (Number(i.quantity) || 0), 0) * 1000) / 1000} ${items[0].unit}`
    : ''
  const hasDiscount = items.some(i => Number(i.discount_percent) > 0)
  const span = hasDiscount ? 6 : 5

  const fmt = (n) => Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const fmtRate = (n) => Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
  const dt = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '')

  const cell = 'border border-black px-1.5 py-1 align-top'
  const label = 'text-[8px] leading-tight'

  // Header info pairs (right block), Tally layout
  const headerPairs = bill ? [
    ['Voucher No.', bill.entry_number, 'Dated', dt(bill.entry_date)],
    ['Supplier Invoice No.', bill.supplier_invoice_no, 'Supplier Invoice Date', dt(bill.supplier_invoice_date)],
    ['Order No.', bill.details.order_no, 'Receipt Note No.', bill.details.receipt_note_no],
    ['Mode/Terms of Payment', bill.details.payment_terms, 'Due Date', dt(bill.due_date)],
    ['Dispatched through', bill.details.despatched_through, 'Carrier LR No.', bill.details.lr_no],
    ['e-Way Bill No.', bill.details.eway_bill_no, 'Vehicle No.', bill.details.vehicle_no],
    ['Other Reference(s)', bill.details.other_references, 'Input Tax Credit', totalTax > 0 ? (bill.itc_eligible ? 'Eligible' : 'Not eligible') : ''],
  ] : debitNote ? [
    ['Debit Note No.', debitNote.note_number, 'Dated', dt(debitNote.note_date)],
    ['Original Invoice No.', invoice.invoice_number, 'Original Invoice Date', dt(invoice.invoice_date)],
    ["Supplier's Credit Note No.", debitNote.supplier_note_no, 'Dated', dt(debitNote.supplier_note_date)],
    ['Reason', DEBIT_REASONS[debitNote.reason_code], 'Our Voucher No.', debitNote.bill.entry_number],
  ] : creditNote ? [
    ['Credit Note No.', creditNote.note_number, 'Dated', dt(creditNote.note_date)],
    ['Against Invoice No.', invoice.invoice_number, 'Invoice Date', dt(invoice.invoice_date)],
    ['Reason', CREDIT_REASONS[creditNote.reason_code], "Buyer's Debit Note No.", creditNote.buyer_debit_note_no],
  ] : [
    ['Invoice No.', invoice.invoice_number, 'Dated', dt(invoice.invoice_date)],
    ['Delivery Note', invoice.delivery_note, 'Mode/Terms of Payment', invoice.payment_terms],
    ["Supplier's Ref.", invoice.supplier_ref, 'Other Reference(s)', invoice.other_references],
    ["Buyer's Order No.", invoice.buyer_order_no, 'Dated', dt(invoice.buyer_order_date)],
    ['Despatch Document No.', invoice.despatch_doc_no, 'Delivery Note Date', dt(invoice.delivery_note_date)],
    ['Despatched through', invoice.despatched_through, 'Destination', invoice.destination],
    ['e-Way Bill No.', invoice.eway_bill_no, 'Vehicle No.', invoice.vehicle_no],
  ]

  return (
    <div className="print-invoice w-max min-w-full bg-white text-black p-4 print:p-0">
      <div className="min-w-[180mm] max-w-[190mm] mx-auto text-[10px] leading-snug">
        <p className="text-center font-bold text-[13px] mb-1">
          {bill ? 'Purchase Voucher' : debitNote ? 'Debit Note' : creditNote ? 'Credit Note' : 'Tax Invoice'}{invoice.status === 'cancelled' ? ' (CANCELLED)' : ''}
        </p>
        {!creditNote && !debitNote && !bill && <p className="text-right italic text-[9px] leading-none mb-2">({copy.toUpperCase()})</p>}

        <table className="w-full border-collapse border border-black">
          <tbody>
            {/* Seller + header pairs */}
            <tr>
              <td className={`${cell} w-1/2`} rowSpan={ship ? 1 : 2}>
                {bill && <div className={label}>Supplier (Bill from)</div>}
                <p className="font-bold text-[11px]">{tenant?.business_name || tenant?.name || ''}</p>
                {tenant?.address && <p className="whitespace-pre-line">{tenant.address}</p>}
                {tenant?.gstin && <p>GSTIN/UIN: {tenant.gstin}</p>}
                {bill && !tenant.gstin && <p>{bill.supplier_details?.pan ? `PAN : ${bill.supplier_details.pan}` : 'GSTIN/UIN : Unregistered'}</p>}
                {stateNameFromCode(sellerState) && (
                  <p>State Name : {stateNameFromCode(sellerState)}, Code : {sellerState}</p>
                )}
                {tenant?.phone && <p>Tel.: {tenant.phone}</p>}
                {tenant?.email && <p>E-Mail: {tenant.email}</p>}
              </td>
              <td className={`${cell} p-0`} colSpan={2}>
                <table className="w-full border-collapse">
                  <tbody>
                    {headerPairs.map(([l1, v1, l2, v2], i) => (
                      <tr key={i}>
                        <td className="border-b border-r border-black px-1.5 py-1 w-1/2 align-top">
                          <div className={label}>{l1}</div>
                          <div className="font-semibold">{v1 || ' '}</div>
                        </td>
                        <td className="border-b border-black px-1.5 py-1 align-top">
                          <div className={label}>{l2}</div>
                          <div className="font-semibold">{v2 || ' '}</div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </td>
            </tr>

            {/* Ship to + buyer */}
            <tr>
              {ship && (
                <td className={`${cell} w-1/2`}>
                  <div className={label}>Consignee (Ship to)</div>
                  <p className="font-bold text-[11px]">{ship.name}</p>
                  <p>{ship.address}</p>
                  {(ship.city || ship.pincode) && <p>{[ship.city, ship.pincode].filter(Boolean).join(' - ')}</p>}
                  {ship.gstin && <p>GSTIN/UIN : {ship.gstin}</p>}
                  <p>State Name : {stateNameFromCode(ship.state_code)}, Code : {ship.state_code}</p>
                </td>
              )}
              <td className={`${cell} p-0`} colSpan={2}>
                <div className="px-1.5 py-1 min-h-[22mm]">
                  <div className={label}>{debitNote ? 'Supplier' : 'Buyer (Bill to)'}</div>
                  <p className="font-bold text-[11px]">{invoice.buyer_firm_name || invoice.buyer_name}</p>
                  {invoice.buyer_address_line1 && <p>{invoice.buyer_address_line1}</p>}
                  {invoice.buyer_address_line2 && <p>{invoice.buyer_address_line2}</p>}
                  {(invoice.buyer_city || invoice.buyer_pincode) && (
                    <p>{[invoice.buyer_city, invoice.buyer_pincode].filter(Boolean).join(' - ')}</p>
                  )}
                  {invoice.buyer_gstin && <p>GSTIN/UIN : {invoice.buyer_gstin}</p>}
                  {!invoice.buyer_gstin && invoice.buyer_pan && <p>PAN : {invoice.buyer_pan}</p>}
                  {!invoice.buyer_gstin && !invoice.buyer_pan && <p>GSTIN/UIN : Unregistered</p>}
                  <p>
                    State Name : {invoice.buyer_state || stateNameFromCode(invoice.buyer_state_code) || ''}
                    {invoice.buyer_state_code ? `, Code : ${invoice.buyer_state_code}` : ''}
                  </p>
                  {!ship && !debitNote && !invoice.buyer_gstin && (
                    <p>Delivery Address : {invoice.destination || [invoice.buyer_address_line1, invoice.buyer_address_line2, invoice.buyer_city, invoice.buyer_pincode].filter(Boolean).join(', ')}</p>
                  )}
                  <p>Place of Supply : {stateNameFromCode(invoice.place_of_supply_code) || ''}</p>
                </div>
              </td>
            </tr>
          </tbody>
        </table>

        {/* Items */}
        <table className="w-full border-collapse border border-black border-t-0">
          <thead>
            <tr>
              <th className={`${cell} w-[8mm] text-center font-bold`}>Sl<br />No</th>
              <th className={`${cell} text-center font-bold`}>Description of Goods</th>
              <th className={`${cell} w-[18mm] text-center font-bold`}>HSN/SAC</th>
              <th className={`${cell} w-[22mm] text-center font-bold`}>Quantity</th>
              <th className={`${cell} w-[20mm] text-center font-bold`}>Rate</th>
              <th className={`${cell} w-[12mm] text-center font-bold`}>per</th>
              {hasDiscount && <th className={`${cell} w-[14mm] text-center font-bold`}>Disc. %</th>}
              <th className={`${cell} w-[26mm] text-center font-bold`}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {items.map(it => (
              <tr key={it.id}>
                <td className={`${cell} text-center`}>{it.sl_no}</td>
                <td className={`${cell} font-semibold`}>{it.description}</td>
                <td className={`${cell} text-center`}>{it.hsn_sac}</td>
                <td className={`${cell} text-right`}>{it.quantity !== null && `${Number(it.quantity)} ${it.unit}`}</td>
                <td className={`${cell} text-right`}>{it.rate !== null && fmtRate(it.rate)}</td>
                <td className={`${cell} text-center`}>{it.unit}</td>
                {hasDiscount && <td className={`${cell} text-right`}>{Number(it.discount_percent) > 0 ? fmt(it.discount_percent) : ''}</td>}
                <td className={`${cell} text-right font-semibold`}>{fmt(it.taxable_value)}</td>
              </tr>
            ))}

            {/* spacer so the table fills the page */}
            <tr style={{ height: '18mm' }}>
              <td className={cell}></td><td className={cell}></td><td className={cell}></td>
              <td className={cell}></td><td className={cell}></td><td className={cell}></td><td className={cell}></td>
              {hasDiscount && <td className={cell}></td>}
            </tr>

            {/* tax lines */}
            {igst ? (
              <tr>
                <td className={cell}></td>
                <td className={`${cell} text-right italic`} colSpan={span}>{taxSide} IGST</td>
                <td className={`${cell} text-right`}>{fmt(invoice.igst_amount)}</td>
              </tr>
            ) : (
              <>
                <tr>
                  <td className={cell}></td>
                  <td className={`${cell} text-right italic`} colSpan={span}>{taxSide} CGST</td>
                  <td className={`${cell} text-right`}>{fmt(invoice.cgst_amount)}</td>
                </tr>
                <tr>
                  <td className={cell}></td>
                  <td className={`${cell} text-right italic`} colSpan={span}>{taxSide} SGST</td>
                  <td className={`${cell} text-right`}>{fmt(invoice.sgst_amount)}</td>
                </tr>
              </>
            )}
            {Math.abs(Number(invoice.round_off)) >= 0.01 && (
              <tr>
                <td className={cell}></td>
                <td className={`${cell} text-right italic`} colSpan={span}>Round Off</td>
                <td className={`${cell} text-right`}>{fmt(invoice.round_off)}</td>
              </tr>
            )}

            <tr className="font-bold">
              <td className={cell}></td>
              <td className={`${cell} text-right`} colSpan={2}>Total</td>
              <td className={`${cell} text-right`}>{totalQty}</td>
              <td className={cell}></td><td className={cell}></td>{hasDiscount && <td className={cell}></td>}
              <td className={`${cell} text-right`}>₹ {fmt(invoice.total_amount)}</td>
            </tr>
          </tbody>
        </table>

        {/* Amount in words */}
        <div className="border border-black border-t-0 px-1.5 py-1">
          <span className={label}>{bill || debitNote ? 'Amount (in words)' : creditNote ? 'Amount Credited (in words)' : 'Amount Chargeable (in words)'}</span>
          <span className="float-right text-[8px] italic">E. &amp; O.E</span>
          <p className="font-bold">{amountInWords(invoice.total_amount)}</p>
        </div>

        {/* HSN/SAC summary */}
        <table className="w-full border-collapse border border-black border-t-0">
          <thead>
            <tr>
              <th className={`${cell} text-center font-bold`} rowSpan={2}>HSN/SAC</th>
              <th className={`${cell} text-center font-bold`} rowSpan={2}>Taxable<br />Value</th>
              {igst ? (
                <th className={`${cell} text-center font-bold`} colSpan={2}>Integrated Tax</th>
              ) : (
                <>
                  <th className={`${cell} text-center font-bold`} colSpan={2}>Central Tax</th>
                  <th className={`${cell} text-center font-bold`} colSpan={2}>State Tax</th>
                </>
              )}
              <th className={`${cell} text-center font-bold`} rowSpan={2}>Total<br />Tax Amount</th>
            </tr>
            <tr>
              <th className={`${cell} text-center font-bold`}>Rate</th>
              <th className={`${cell} text-center font-bold`}>Amount</th>
              {!igst && (
                <>
                  <th className={`${cell} text-center font-bold`}>Rate</th>
                  <th className={`${cell} text-center font-bold`}>Amount</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {hsnRows.map((r, i) => (
              <tr key={i}>
                <td className={cell}>{r.hsn_sac}</td>
                <td className={`${cell} text-right`}>{fmt(r.taxable_value)}</td>
                {igst ? (
                  <>
                    <td className={`${cell} text-center`}>{r.gst_rate}%</td>
                    <td className={`${cell} text-right`}>{fmt(r.igst_amount)}</td>
                  </>
                ) : (
                  <>
                    <td className={`${cell} text-center`}>{r.gst_rate / 2}%</td>
                    <td className={`${cell} text-right`}>{fmt(r.cgst_amount)}</td>
                    <td className={`${cell} text-center`}>{r.gst_rate / 2}%</td>
                    <td className={`${cell} text-right`}>{fmt(r.sgst_amount)}</td>
                  </>
                )}
                <td className={`${cell} text-right`}>
                  {fmt(igst ? r.igst_amount : r.cgst_amount + r.sgst_amount)}
                </td>
              </tr>
            ))}
            <tr className="font-bold">
              <td className={`${cell} text-right`}>Total</td>
              <td className={`${cell} text-right`}>{fmt(invoice.taxable_value)}</td>
              {igst ? (
                <>
                  <td className={cell}></td>
                  <td className={`${cell} text-right`}>{fmt(invoice.igst_amount)}</td>
                </>
              ) : (
                <>
                  <td className={cell}></td>
                  <td className={`${cell} text-right`}>{fmt(invoice.cgst_amount)}</td>
                  <td className={cell}></td>
                  <td className={`${cell} text-right`}>{fmt(invoice.sgst_amount)}</td>
                </>
              )}
              <td className={`${cell} text-right`}>{fmt(totalTax)}</td>
            </tr>
          </tbody>
        </table>

        {/* Tax amount in words */}
        <div className="border border-black border-t-0 px-1.5 py-1">
          <span className={label}>Tax Amount (in words) : </span>
          <span className="font-bold">{amountInWords(totalTax)}</span>
        </div>

        {!creditNote && !debitNote && !bill && (
          <div className="border border-black border-t-0 px-1.5 py-1">
            <span className={label}>Tax payable on reverse charge : </span>
            <span className="font-semibold">No</span>
          </div>
        )}

        {(creditNote || debitNote || bill)?.notes && (
          <div className="border border-black border-t-0 px-1.5 py-1">
            <span className={label}>Remarks : </span>
            <span className="font-semibold">{(creditNote || debitNote || bill).notes}</span>
          </div>
        )}

        {/* Bank details */}
        {bank && (
          <div className="border border-black border-t-0 px-1.5 py-1">
            <p className={label}>Bank Details</p>
            {bank.account_holder && <p>A/c Holder : <span className="font-semibold">{bank.account_holder}</span></p>}
            <p>Bank : <span className="font-semibold">{bank.bank_name}</span>, Branch : <span className="font-semibold">{bank.branch}</span></p>
            <p>A/c No. : <span className="font-semibold">{bank.account_number}</span>, IFSC : <span className="font-semibold">{bank.ifsc}</span></p>
          </div>
        )}

        {/* Declaration + signatory */}
        <div className="border border-black border-t-0 flex">
          <div className="w-1/2 px-1.5 py-1 border-r border-black">
            {!bill && <p className={`${label} underline`}>Declaration</p>}
            <p className="text-[8px] leading-tight mt-0.5">
              {bill ? "Our record of the supplier's bill. Not a tax invoice." : creditNote || debitNote
                ? `We declare that all particulars of this ${debitNote ? 'debit' : 'credit'} note are true and correct.`
                : 'We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.'}
            </p>
            {invoice.terms_of_delivery && (
              <p className="text-[8px] mt-1">Terms of Delivery: {invoice.terms_of_delivery}</p>
            )}
          </div>
          <div className="w-1/2 px-1.5 py-1 text-right flex flex-col justify-between min-h-[22mm]">
            <p className="font-semibold">for {ownName}</p>
            <p className="text-[8px]">Authorised Signatory</p>
          </div>
        </div>

        <p className="text-center text-[8px] mt-1">This is a Computer Generated {bill ? 'Voucher' : debitNote ? 'Debit Note' : creditNote ? 'Credit Note' : 'Invoice'}</p>
      </div>
    </div>
  )
}
