'use client'

import { useState } from 'react'
import { FileDown } from 'lucide-react'
import Modal from '@/classic/components/modal'
import { getInventoryDims } from '@/lib/inventory-dims'

/**
 * "Export PDF" button + company picker modal for the per-product inventory
 * page. Generates a stock report PDF client-side with one section per
 * selected company, laid out with the same axes as the on-screen grid
 * (via getInventoryDims).
 */
export default function ExportStockButton({ companies, measurements, thicknesses, grades, productType, tenant, warehouseName = null }) {
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState(new Set())
  const [generating, setGenerating] = useState(false)

  const allSelected = selected.size === companies.length && companies.length > 0

  const openModal = () => {
    setSelected(new Set(companies.map(c => c.id)))
    setOpen(true)
  }

  const toggleCompany = (id) => {
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleAll = () => {
    setSelected(allSelected ? new Set() : new Set(companies.map(c => c.id)))
  }

  const handleDownload = async () => {
    setGenerating(true)
    try {
      const chosen = companies.filter(c => selected.has(c.id))
      const { jsPDF } = await import('jspdf')
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
      const pageWidth = pdf.internal.pageSize.getWidth()
      const pageHeight = pdf.internal.pageSize.getHeight()
      const margin = 14
      const contentWidth = pageWidth - margin * 2
      let y = margin

      const checkPageBreak = (needed) => {
        if (y + needed > pageHeight - margin) {
          pdf.addPage()
          y = margin
        }
      }

      const fitText = (text, maxWidth) => {
        let s = String(text)
        while (s.length > 1 && pdf.getTextWidth(s) > maxWidth) {
          s = s.slice(0, -1)
        }
        return s
      }

      // Report header
      pdf.setFontSize(18)
      pdf.setFont('helvetica', 'bold')
      pdf.text(tenant?.business_name || tenant?.name || 'Business', margin, y)
      y += 8

      pdf.setFontSize(12)
      pdf.setFont('helvetica', 'normal')
      pdf.text(`${productType} Stock Report${warehouseName ? ` (${warehouseName})` : ''}`, margin, y)
      y += 6

      const today = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
      pdf.setFontSize(10)
      pdf.setTextColor(120)
      pdf.text(`Date: ${today}  |  ${chosen.length} ${chosen.length === 1 ? 'company' : 'companies'}`, margin, y)
      pdf.setTextColor(0)
      y += 6

      pdf.setDrawColor(200)
      pdf.line(margin, y, pageWidth - margin, y)
      y += 8

      const rowH = 7

      chosen.forEach((company, companyIdx) => {
        const items = company.items || []
        const dims = getInventoryDims(items, { measurements, thicknesses, grades })
        const companyTotal = items.reduce((sum, i) => sum + (Number(i.quantity) || 0), 0)

        checkPageBreak(30)
        if (companyIdx > 0) y += 2

        // Company heading with its total stock
        pdf.setFontSize(13)
        pdf.setFont('helvetica', 'bold')
        pdf.text(company.name, margin, y)
        pdf.setFontSize(10)
        pdf.setFont('helvetica', 'normal')
        pdf.text(`Total: ${companyTotal} pcs`, pageWidth - margin, y, { align: 'right' })
        y += 7

        if (dims.length === 0 || items.length === 0) {
          pdf.setFontSize(10)
          pdf.setTextColor(120)
          pdf.text('No inventory items', margin, y)
          pdf.setTextColor(0)
          y += 10
          return
        }

        const qtyByKey = {}
        items.forEach(item => {
          qtyByKey[dims.map(d => item[d.field] || '').join('|')] = Number(item.quantity) || 0
        })

        if (dims.length === 1) {
          // Single dimension → two-column list (value, quantity)
          const axis = dims[0]
          const valueW = contentWidth * 0.6
          const drawHeader = () => {
            pdf.setFontSize(10)
            pdf.setFont('helvetica', 'bold')
            pdf.setFillColor(245, 245, 245)
            pdf.rect(margin, y - 4.5, contentWidth, rowH, 'F')
            pdf.text(axis.label, margin + 2, y)
            pdf.text('Quantity', pageWidth - margin - 2, y, { align: 'right' })
            y += rowH
          }
          drawHeader()
          pdf.setFont('helvetica', 'normal')
          axis.values.forEach(val => {
            if (y + rowH > pageHeight - margin) {
              pdf.addPage()
              y = margin
              drawHeader()
              pdf.setFont('helvetica', 'normal')
            }
            const qty = qtyByKey[val] || 0
            pdf.text(fitText(val, valueW), margin + 2, y)
            if (qty === 0) pdf.setTextColor(170)
            pdf.text(String(qty), pageWidth - margin - 2, y, { align: 'right' })
            pdf.setTextColor(0)
            y += rowH
          })
        } else {
          // Two dimensions → matrix table matching the on-screen grid,
          // plus a per-row Total column and a bottom Total row.
          const rowAxis = dims[0]
          const colAxis = dims[1]
          const labelW = Math.min(34, contentWidth * 0.25)
          const totalW = 16
          const colW = (contentWidth - labelW - totalW) / colAxis.values.length
          const fontSize = colW >= 15 ? 9 : colW >= 11 ? 8 : 7
          const colCenter = (i) => margin + labelW + colW * i + colW / 2

          const drawHeader = () => {
            pdf.setFontSize(fontSize)
            pdf.setFont('helvetica', 'bold')
            pdf.setFillColor(245, 245, 245)
            pdf.rect(margin, y - 4.5, contentWidth, rowH, 'F')
            pdf.text(fitText(rowAxis.label, labelW - 3), margin + 2, y)
            colAxis.values.forEach((col, i) => {
              pdf.text(fitText(col, colW - 1.5), colCenter(i), y, { align: 'center' })
            })
            pdf.text('Total', pageWidth - margin - 2, y, { align: 'right' })
            y += rowH
          }
          drawHeader()

          pdf.setFont('helvetica', 'normal')
          rowAxis.values.forEach(row => {
            if (y + rowH > pageHeight - margin) {
              pdf.addPage()
              y = margin
              drawHeader()
              pdf.setFont('helvetica', 'normal')
            }
            let rowTotal = 0
            pdf.text(fitText(row, labelW - 3), margin + 2, y)
            colAxis.values.forEach((col, i) => {
              const qty = qtyByKey[`${row}|${col}`] || 0
              rowTotal += qty
              if (qty === 0) pdf.setTextColor(170)
              pdf.text(String(qty), colCenter(i), y, { align: 'center' })
              pdf.setTextColor(0)
            })
            pdf.setFont('helvetica', 'bold')
            pdf.text(String(rowTotal), pageWidth - margin - 2, y, { align: 'right' })
            pdf.setFont('helvetica', 'normal')
            y += rowH
          })

          // Column totals row
          checkPageBreak(rowH + 2)
          pdf.setDrawColor(200)
          pdf.line(margin, y - 4.5, pageWidth - margin, y - 4.5)
          pdf.setFont('helvetica', 'bold')
          pdf.text('Total', margin + 2, y)
          colAxis.values.forEach((col, i) => {
            const colTotal = rowAxis.values.reduce((sum, row) => sum + (qtyByKey[`${row}|${col}`] || 0), 0)
            pdf.text(String(colTotal), colCenter(i), y, { align: 'center' })
          })
          pdf.text(String(companyTotal), pageWidth - margin - 2, y, { align: 'right' })
          pdf.setFont('helvetica', 'normal')
          y += rowH
        }

        y += 6
      })

      // Grand total across selected companies
      const grandTotal = chosen.reduce(
        (sum, c) => sum + (c.items || []).reduce((s, i) => s + (Number(i.quantity) || 0), 0),
        0
      )
      checkPageBreak(14)
      pdf.setDrawColor(200)
      pdf.line(margin, y, pageWidth - margin, y)
      y += 7
      pdf.setFontSize(12)
      pdf.setFont('helvetica', 'bold')
      pdf.text(`Grand Total: ${grandTotal} pcs`, pageWidth - margin, y, { align: 'right' })

      const dateStamp = new Date().toISOString().slice(0, 10)
      pdf.save(`${productType.replace(/\s+/g, '_')}${warehouseName ? '_' + warehouseName.replace(/\s+/g, '_') : ''}_Stock_${dateStamp}.pdf`)
      setOpen(false)
    } catch (err) {
      console.error('Stock PDF generation failed:', err)
      alert('Failed to generate PDF. Please try again.')
    } finally {
      setGenerating(false)
    }
  }

  return (
    <>
      <button
        onClick={openModal}
        className="flex items-center justify-center gap-2 px-5 py-2.5 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium transition-colors w-full md:w-auto"
      >
        <FileDown size={20} />
        Export PDF
      </button>

      {open && (
        <Modal onClose={() => !generating && setOpen(false)}>
          <h2 className="text-xl font-bold text-neutral-900 dark:text-neutral-100 mb-1">
            Export Stock PDF
          </h2>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mb-4">
            Choose the companies to include in the {productType.toLowerCase()} stock report{warehouseName ? ` for ${warehouseName}` : ''}
          </p>

          <label className="flex items-center gap-3 px-3 py-2.5 rounded-lg bg-neutral-50 dark:bg-neutral-800 cursor-pointer mb-2 min-h-[44px]">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={toggleAll}
              className="w-5 h-5 accent-brand"
            />
            <span className="font-semibold text-neutral-900 dark:text-neutral-100">
              Select All ({companies.length})
            </span>
          </label>

          <div className="max-h-64 overflow-y-auto border border-neutral-200 dark:border-neutral-800 rounded-lg divide-y divide-neutral-100 dark:divide-neutral-800 mb-5">
            {companies.map(company => (
              <label
                key={company.id}
                className="flex items-center gap-3 px-3 py-2.5 cursor-pointer hover:bg-neutral-50 dark:hover:bg-neutral-800 min-h-[44px]"
              >
                <input
                  type="checkbox"
                  checked={selected.has(company.id)}
                  onChange={() => toggleCompany(company.id)}
                  className="w-5 h-5 accent-brand"
                />
                <span className="text-neutral-800 dark:text-neutral-200">{company.name}</span>
              </label>
            ))}
          </div>

          <div className="flex flex-col-reverse sm:flex-row gap-3">
            <button
              onClick={() => setOpen(false)}
              disabled={generating}
              className="flex-1 px-4 py-2.5 bg-neutral-200 dark:bg-neutral-700 hover:bg-neutral-300 dark:hover:bg-neutral-600 rounded-xl font-medium transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              onClick={handleDownload}
              disabled={selected.size === 0 || generating}
              className="flex-1 px-4 py-2.5 bg-brand text-brand-contrast hover:bg-brand-dark rounded-xl font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {generating ? 'Generating...' : `Download (${selected.size})`}
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
