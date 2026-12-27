'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { importPanels } from '@/app/actions/code-to-code'
import { X, Upload, FileSpreadsheet, CheckCircle2, AlertCircle, RefreshCw } from 'lucide-react'
import Modal from '@/classic/components/modal'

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

const STATUS_STYLES = {
  new: 'bg-green-50 text-green-700 dark:bg-green-500/10 dark:text-green-400',
  update: 'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400',
  error: 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400',
}
const STATUS_LABELS = { new: 'New', update: 'Update', error: 'Error' }

export default function PanelsImportModal({ onClose }) {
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

  return (
    <Modal onClose={busy ? undefined : onClose} panelClassName="bg-white dark:bg-neutral-900 rounded-2xl p-6 w-full max-w-4xl max-h-[90dvh] flex flex-col">
      <div className="flex justify-between items-center mb-4">
        <h3 className="text-xl font-bold text-brand">Import Panels from Excel</h3>
        <button onClick={onClose} disabled={busy} className="p-2 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg transition-colors disabled:opacity-50">
          <X size={20} />
        </button>
      </div>

      {done ? (
        <div className="py-8 text-center space-y-3">
          <CheckCircle2 size={48} className="mx-auto text-green-600" />
          <p className="text-lg font-semibold text-neutral-900 dark:text-neutral-100">
            Imported {done.imported} panel{done.imported === 1 ? '' : 's'}
          </p>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            {done.counts.new} added, {done.counts.update} updated
            {done.counts.error > 0 && `, ${done.counts.error} skipped due to errors`}
          </p>
          <button onClick={onClose} className="mt-4 bg-brand text-brand-contrast px-6 py-3 rounded-xl font-medium hover:bg-brand-dark transition-colors">
            Done
          </button>
        </div>
      ) : (
        <>
          <label className={`flex flex-col items-center justify-center gap-2 border-2 border-dashed rounded-xl px-4 py-6 cursor-pointer transition-colors ${
            busy ? 'opacity-60 cursor-wait' : 'hover:border-brand hover:bg-neutral-50 dark:hover:bg-white/5'
          } border-neutral-300 dark:border-neutral-700`}>
            <input type="file" accept=".xlsx,.xls,.csv" onChange={handleFile} disabled={busy} className="hidden" />
            {busy && !preview ? <RefreshCw size={28} className="text-brand animate-spin" /> : <FileSpreadsheet size={28} className="text-brand" />}
            <span className="font-medium text-neutral-800 dark:text-neutral-200">
              {fileName || 'Choose an Excel or CSV file'}
            </span>
            <span className="text-xs text-neutral-500 dark:text-neutral-400">
              Columns: Panel No, Design Code, Category, Creditor, Sales Price, Purchase Price
            </span>
          </label>

          {error && (
            <div className="mt-4 flex items-start gap-2 text-sm text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-xl px-4 py-3">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {preview && (
            <>
              <div className="mt-4 flex flex-wrap gap-2 text-sm">
                <span className={`px-3 py-1 rounded-full font-medium ${STATUS_STYLES.new}`}>{preview.counts.new} new</span>
                <span className={`px-3 py-1 rounded-full font-medium ${STATUS_STYLES.update}`}>{preview.counts.update} to update</span>
                {preview.counts.error > 0 && (
                  <span className={`px-3 py-1 rounded-full font-medium ${STATUS_STYLES.error}`}>{preview.counts.error} with errors (will be skipped)</span>
                )}
              </div>

              <div className="mt-3 flex-1 min-h-0 overflow-auto border border-neutral-200 dark:border-neutral-800 rounded-xl">
                <table className="w-full text-sm">
                  <thead className="bg-neutral-50 dark:bg-neutral-900 sticky top-0">
                    <tr className="text-left text-neutral-700 dark:text-neutral-300">
                      <th className="px-3 py-2 font-semibold">Row</th>
                      <th className="px-3 py-2 font-semibold">Status</th>
                      <th className="px-3 py-2 font-semibold">Panel No</th>
                      <th className="px-3 py-2 font-semibold">Design Code</th>
                      <th className="px-3 py-2 font-semibold">Category</th>
                      <th className="px-3 py-2 font-semibold">Creditor</th>
                      <th className="px-3 py-2 font-semibold text-right">Sales</th>
                      <th className="px-3 py-2 font-semibold text-right">Purchase</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                    {[...errorRows, ...preview.results.filter(r => r.status !== 'error')].map(r => (
                      <tr key={r.rowNumber} className={r.status === 'error' ? 'bg-red-50/50 dark:bg-red-500/5' : ''}>
                        <td className="px-3 py-2 text-neutral-500 dark:text-neutral-400 tabular-nums">{r.rowNumber}</td>
                        <td className="px-3 py-2">
                          <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_STYLES[r.status]}`}>
                            {STATUS_LABELS[r.status]}
                          </span>
                          {r.errors.length > 0 && (
                            <div className="text-xs text-red-600 dark:text-red-400 mt-1">{r.errors.join('; ')}</div>
                          )}
                        </td>
                        <td className="px-3 py-2 font-medium text-neutral-900 dark:text-neutral-100 whitespace-nowrap">{r.panel_no || '—'}</td>
                        <td className="px-3 py-2 text-neutral-700 dark:text-neutral-300 whitespace-nowrap">{r.design_code || '—'}</td>
                        <td className="px-3 py-2 text-neutral-600 dark:text-neutral-400 whitespace-nowrap">{r.category || '—'}</td>
                        <td className="px-3 py-2 text-neutral-600 dark:text-neutral-400 whitespace-nowrap">{r.creditor || '—'}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-neutral-700 dark:text-neutral-300 whitespace-nowrap">{formatPrice(r.sales_price)}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-neutral-700 dark:text-neutral-300 whitespace-nowrap">{formatPrice(r.purchase_price)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  onClick={handleImport}
                  disabled={busy || validCount === 0}
                  className="flex-1 flex items-center justify-center gap-2 bg-brand text-brand-contrast py-3 rounded-xl font-medium hover:bg-brand-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Upload size={18} />
                  {busy ? 'Importing...' : `Import ${validCount} row${validCount === 1 ? '' : 's'}`}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  disabled={busy}
                  className="px-6 py-3 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            </>
          )}
        </>
      )}
    </Modal>
  )
}
