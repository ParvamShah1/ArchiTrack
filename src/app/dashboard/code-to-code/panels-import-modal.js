'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { importPanels } from '@/app/actions/code-to-code'
import { X, Upload, Download, RefreshCw } from 'lucide-react'
import Modal from '@/components/modal'

// Spreadsheet columns, in template order. `aliases` are the normalized header
// spellings we accept when reading a user's file (lowercase, non-alphanumerics
// stripped), so "Panel No", "panel_no" and "PanelNo" all map to panel_no.
const COLUMNS = [
  { key: 'panel_no', label: 'Panel No', aliases: ['panelno', 'panel', 'panelnumber', 'shopcode'] },
  { key: 'design_code', label: 'Design Code', aliases: ['designcode', 'design', 'code', 'companycode'] },
  { key: 'category', label: 'Category', aliases: ['category', 'categoryname'] },
  { key: 'creditor', label: 'Creditor', aliases: ['creditor', 'creditorname', 'party', 'supplier', 'vendor'] },
  { key: 'sales_price', label: 'Sales Price', aliases: ['salesprice', 'saleprice', 'sales', 'sellingprice', 'rate'] },
  { key: 'purchase_price', label: 'Purchase Price', aliases: ['purchaseprice', 'purchase', 'costprice', 'cost'] },
]

function normalizeHeader(text) {
  return String(text ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
}

// Map the header row to our field keys. Returns null for unrecognised headers.
function resolveHeaders(headerRow) {
  return headerRow.map(cell => {
    const norm = normalizeHeader(cell)
    if (!norm) return null
    const column = COLUMNS.find(c => c.key.replace('_', '') === norm || c.aliases.includes(norm))
    return column?.key || null
  })
}

async function parseFile(file) {
  const XLSX = await import('xlsx')
  const buffer = await file.arrayBuffer()
  const workbook = XLSX.read(buffer, { type: 'array' })
  const sheet = workbook.Sheets[workbook.SheetNames[0]]
  if (!sheet) throw new Error('The file has no sheets')

  // header: 1 gives arrays per row so we can control header matching ourselves.
  const matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: false })
  if (matrix.length < 2) throw new Error('The sheet needs a header row and at least one data row')

  const keys = resolveHeaders(matrix[0])
  const missing = ['panel_no', 'design_code', 'category', 'creditor'].filter(k => !keys.includes(k))
  if (missing.length) {
    const labels = missing.map(k => COLUMNS.find(c => c.key === k).label).join(', ')
    throw new Error(`Missing column(s): ${labels}. Download the template to see the expected headers.`)
  }

  const rows = []
  matrix.slice(1).forEach((cells, i) => {
    const row = { rowNumber: i + 2 }
    let hasValue = false
    keys.forEach((key, col) => {
      if (!key) return
      const value = String(cells[col] ?? '').trim()
      if (value) hasValue = true
      row[key] = value
    })
    if (hasValue) rows.push(row) // skip fully blank rows
  })

  if (rows.length === 0) throw new Error('No data rows found under the header')
  return rows
}

export async function downloadPanelsTemplate({ categories, creditors }) {
  const XLSX = await import('xlsx')
  const workbook = XLSX.utils.book_new()

  const example = {
    'Panel No': 'P-101',
    'Design Code': 'SF-2041',
    'Category': categories[0]?.name || '',
    'Creditor': creditors[0]?.name || '',
    'Sales Price': 1450,
    'Purchase Price': 1200,
  }
  const panelsSheet = XLSX.utils.json_to_sheet([example], { header: COLUMNS.map(c => c.label) })
  panelsSheet['!cols'] = COLUMNS.map(() => ({ wch: 18 }))
  XLSX.utils.book_append_sheet(workbook, panelsSheet, 'Panels')

  // Exact names the import will accept, so users copy instead of guessing.
  const maxLen = Math.max(categories.length, creditors.length, 1)
  const reference = Array.from({ length: maxLen }, (_, i) => ({
    'Categories': categories[i]?.name || '',
    'Creditors': creditors[i]?.name || '',
  }))
  const refSheet = XLSX.utils.json_to_sheet(reference)
  refSheet['!cols'] = [{ wch: 24 }, { wch: 32 }]
  XLSX.utils.book_append_sheet(workbook, refSheet, 'Reference')

  XLSX.writeFile(workbook, 'panels-import-template.xlsx')
}

function formatPrice(value) {
  if (value === null || value === undefined || value === '') return '—'
  return `₹${Number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

// Status is a coloured bold word, not a tinted pill.
const STATUS_CLASS = { new: 'status-ok', update: 'status-warn', error: 'status-bad' }
const STATUS_LABELS = { new: 'New', update: 'Update', error: 'Error' }

export default function PanelsImportModal({ onClose, onDownloadTemplate }) {
  const router = useRouter()
  const [rows, setRows] = useState(null)      // parsed from the file
  const [preview, setPreview] = useState(null) // dry-run result from the server
  const [fileName, setFileName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(null)      // final import result

  async function handleFile(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setError('')
    setPreview(null)
    setDone(null)
    setBusy(true)
    try {
      const parsed = await parseFile(file)
      setRows(parsed)
      setFileName(file.name)
      const result = await importPanels(parsed, { dryRun: true })
      if (result.error) throw new Error(result.error)
      setPreview(result)
    } catch (err) {
      setRows(null)
      setError(err.message || 'Could not read the file')
    } finally {
      setBusy(false)
      e.target.value = ''
    }
  }

  async function handleImport() {
    if (!rows) return
    setBusy(true)
    setError('')
    const result = await importPanels(rows)
    setBusy(false)
    if (result.error) {
      setError(result.error)
      return
    }
    setDone(result)
    router.refresh()
  }

  const validCount = preview ? preview.counts.new + preview.counts.update : 0
  const errorRows = preview?.results.filter(r => r.status === 'error') || []
  // Rows with errors first, so they are seen before importing.
  const orderedRows = preview ? [...errorRows, ...preview.results.filter(r => r.status !== 'error')] : []

  return (
    <Modal onClose={busy ? undefined : onClose} panelClassName="bg-white dark:bg-neutral-900 rounded-[20px] p-5 md:p-6 w-full max-w-4xl max-h-[90dvh] flex flex-col">
      <div className="flex justify-between items-start gap-3 mb-4">
        <div className="min-w-0">
          <h3 className="text-xl font-semibold">Import panels</h3>
          <p className="page-sub">Add or update many panels from one Excel file.</p>
        </div>
        <button type="button" onClick={onClose} disabled={busy} aria-label="Close" className="btn-icon-plain -mr-2 -mt-1">
          <X size={22} />
        </button>
      </div>

      {done ? (
        <div className="py-6 flex flex-col items-center gap-2 text-center">
          <p className="text-xl font-semibold tabular-nums">
            Imported {done.imported} panel{done.imported === 1 ? '' : 's'}
          </p>
          <p className="muted tabular-nums">
            {done.counts.new} added, {done.counts.update} updated
            {done.counts.error > 0 && `, ${done.counts.error} skipped due to errors`}
          </p>
          <button type="button" onClick={onClose} className="btn btn-primary mt-3 w-full sm:w-auto sm:px-10">
            Done
          </button>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            {onDownloadTemplate && (
              <button type="button" onClick={onDownloadTemplate} className="btn btn-secondary">
                <Download size={18} />
                Download the template
              </button>
            )}
            <label className={`btn btn-secondary min-w-0 ${busy ? 'opacity-60 cursor-wait' : 'cursor-pointer'} has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand`}>
              <input type="file" accept=".xlsx,.xls,.csv" onChange={handleFile} disabled={busy} className="sr-only" />
              {busy && !preview ? <RefreshCw size={18} className="animate-spin shrink-0" /> : <Upload size={18} className="shrink-0" />}
              <span className="truncate">{fileName || 'Choose Excel file'}</span>
            </label>
          </div>
          <p className="page-sub mt-2">
            Columns: Panel No, Design Code, Category, Creditor, Sales Price, Purchase Price. Excel or CSV.
          </p>

          {error && <p role="alert" className="status-bad mt-3">{error}</p>}

          {preview && (
            <>
              <h4 className="section-title mt-5 mb-1">Check before importing</h4>
              <p className="text-[15px] tabular-nums mb-2.5">
                <span className="status-ok">{preview.counts.new} new</span>
                <span className="muted">, </span>
                <span className="status-warn">{preview.counts.update} to update</span>
                {preview.counts.error > 0 && (
                  <>
                    <span className="muted">, </span>
                    <span className="status-bad">{preview.counts.error} with errors (will be skipped)</span>
                  </>
                )}
              </p>

              {/* Phone: rows */}
              <div className="md:hidden flex-1 min-h-0 overflow-y-auto list-card">
                {orderedRows.map(r => (
                  <div key={r.rowNumber} className="row items-start shrink-0">
                    <span className="flex-1 min-w-0 flex flex-col gap-px">
                      <span className="row-title">{r.panel_no || `Row ${r.rowNumber}`}</span>
                      {r.errors.length > 0 ? (
                        <span className="row-sub">{r.errors.join('; ')}</span>
                      ) : (
                        <>
                          <span className="row-sub">{[r.design_code, r.category].filter(Boolean).join(', ') || '—'}</span>
                          <span className="row-sub">
                            {r.creditor || '—'}
                            {r.purchase_price !== null && r.purchase_price !== undefined && r.purchase_price !== '' && `, purchase ${formatPrice(r.purchase_price)}`}
                          </span>
                        </>
                      )}
                    </span>
                    <span className="shrink-0 flex flex-col items-end text-right">
                      {r.errors.length === 0 && <span className="row-value">{formatPrice(r.sales_price)}</span>}
                      <span className={`text-[15px] ${STATUS_CLASS[r.status]}`}>{STATUS_LABELS[r.status]}</span>
                    </span>
                  </div>
                ))}
              </div>

              {/* Computer: table */}
              <div className="hidden md:block flex-1 min-h-0 overflow-auto card">
                <table className="tbl">
                  <thead className="sticky top-0 bg-white dark:bg-neutral-900">
                    <tr>
                      <th>Row</th>
                      <th>Status</th>
                      <th>Panel no</th>
                      <th>Design code</th>
                      <th>Category</th>
                      <th>Creditor</th>
                      <th className="num">Sales</th>
                      <th className="num">Purchase</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orderedRows.map(r => (
                      <tr key={r.rowNumber}>
                        <td className="muted">{r.rowNumber}</td>
                        <td>
                          <span className={STATUS_CLASS[r.status]}>{STATUS_LABELS[r.status]}</span>
                          {r.errors.length > 0 && (
                            <div className="text-sm text-red-700 dark:text-red-400 mt-0.5">{r.errors.join('; ')}</div>
                          )}
                        </td>
                        <td className="font-semibold whitespace-nowrap">{r.panel_no || '—'}</td>
                        <td className="whitespace-nowrap">{r.design_code || '—'}</td>
                        <td className="muted whitespace-nowrap">{r.category || '—'}</td>
                        <td className="muted whitespace-nowrap">{r.creditor || '—'}</td>
                        <td className="num whitespace-nowrap">{formatPrice(r.sales_price)}</td>
                        <td className="num whitespace-nowrap">{formatPrice(r.purchase_price)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col-reverse gap-2.5 pt-4 sm:flex-row sm:justify-end">
                <button type="button" onClick={onClose} disabled={busy} className="btn btn-secondary">
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleImport}
                  disabled={busy || validCount === 0}
                  className="btn btn-primary btn-lg"
                >
                  {busy ? 'Importing...' : `Import ${validCount} panel${validCount === 1 ? '' : 's'}`}
                </button>
              </div>
            </>
          )}
        </>
      )}
    </Modal>
  )
}
