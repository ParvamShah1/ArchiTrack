'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Plus, ClipboardPaste, X, Trash2, Pencil, Check } from 'lucide-react'
import Modal from '@/classic/components/modal'
import SearchableSelect from '@/classic/components/searchable-select'
import { saveItemSheet, renameItemCode } from '@/app/actions/item-setup'
import { deleteItemName } from '@/app/actions/item-names'
import { setProductTypeSupplier, setCompanySupplier, setItemSupplier } from '@/app/actions/purchase-orders'
import { normalizeCode, cleanCode, parseStock, parsePastedRows } from '@/lib/item-setup'
import { parseStockLevel } from '@/lib/stock-levels'

const cell = 'w-full px-3 py-2 text-base border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900 focus:outline-none focus:ring-2 focus:ring-brand'
const changed = 'border-brand ring-1 ring-brand'
const btn = 'inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-xl font-medium transition-colors disabled:opacity-50'
const btnPlain = `${btn} border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-white/5`
const btnBrand = `${btn} bg-brand text-brand-contrast hover:bg-brand-dark`

const str = (v) => (v == null ? '' : String(v))
let nextId = 1

export default function ItemSheet({ productTypes, type, companies, company, warehouses, warehouseId, axisLabel, rows, levelsOn, namesOn, supplier: supplierProp }) {
  const router = useRouter()
  // Edits to existing rows: { [code]: { stock?, level?, addNames? } } (strings as typed)
  const [edits, setEdits] = useState({})
  // Rows not saved yet: [{ id, code, stock, level, addNames, supplierId }]
  const [newRows, setNewRows] = useState([])
  const [removedNames, setRemovedNames] = useState(() => new Set())
  const [fillLevel, setFillLevel] = useState('')
  const [pasteOpen, setPasteOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState(null) // { error?, text, warnings? }
  // Correcting a mistyped code: { code (as saved), text (as typed), busy }
  const [renaming, setRenaming] = useState(null)
  // Supplier choices saved from this page: shown straight away, without
  // reloading the page. They belong to the data they were made on (`base`):
  // when the page's data reloads (Save, another type or company), the saved
  // choices come back from the server and these are dropped.
  const [supplierEdits, setSupplierEdits] = useState({ base: null, type: undefined, company: undefined, items: {} })
  const edits_ = supplierEdits.base === supplierProp ? supplierEdits : { base: supplierProp, type: undefined, company: undefined, items: {} }
  const supplier = supplierProp && {
    ...supplierProp,
    typeSupplierId: edits_.type ?? supplierProp.typeSupplierId,
    companySupplierId: edits_.company ?? supplierProp.companySupplierId,
  }
  const rowSupplier = (row) => (row.inventoryId in edits_.items ? edits_.items[row.inventoryId] : row.supplierId)

  const existing = useMemo(() => new Map(rows.map(r => [normalizeCode(r.code), r])), [rows])
  const dirtyCount = Object.keys(edits).length + newRows.filter(r => r.code.trim()).length
  const multiWarehouse = warehouses.length > 1

  function go(next) {
    if (dirtyCount && !confirm('You have changes that are not saved. Leave without saving?')) return
    const p = new URLSearchParams()
    const t = next.type ?? type?.slug
    if (t) p.set('type', t)
    const c = next.type ? '' : (next.company ?? company?.id)
    if (c) p.set('company', c)
    const w = next.wh ?? warehouseId
    if (w && multiWarehouse) p.set('wh', w)
    router.push(`/dashboard/inventory/setup?${p.toString()}`)
  }

  function edit(row, field, value) {
    setEdits(prev => {
      const cur = { ...(prev[row.code] || {}) }
      const original = field === 'stock' ? str(row.stock) : field === 'level' ? str(row.level) : ''
      if (value === original) delete cur[field]
      else cur[field] = value
      const next = { ...prev }
      if (Object.keys(cur).length) next[row.code] = cur
      else delete next[row.code]
      return next
    })
  }

  function addRow(seed = {}) {
    setNewRows(prev => [...prev, { id: nextId++, code: '', stock: '', level: '', levelTyped: false, addNames: '', supplierId: '', ...seed }])
  }
  function editNew(id, field, value) {
    setNewRows(prev => prev.map(r => (r.id === id ? { ...r, [field]: value, ...(field === 'level' ? { levelTyped: true } : {}) } : r)))
  }
  // A new row shows the low level typed in the box above until its own is typed
  const newRowLevel = (r) => (r.levelTyped ? r.level : fillLevel)

  /** Pasted rows: a code already on the sheet updates that row, the rest become new rows. */
  function applyPaste(parsed) {
    const fresh = []
    const nextEdits = { ...edits }
    for (const p of parsed) {
      const row = existing.get(normalizeCode(p.code))
      if (row) {
        const cur = { ...(nextEdits[row.code] || {}) }
        if (p.stock !== '' && p.stock !== str(row.stock)) cur.stock = p.stock
        if (levelsOn && p.level !== '' && p.level !== str(row.level)) cur.level = p.level
        if (namesOn && p.names.length) cur.addNames = p.names.join(', ')
        if (Object.keys(cur).length) nextEdits[row.code] = cur
      } else {
        fresh.push({ id: nextId++, code: p.code, stock: p.stock, level: levelsOn ? p.level : '', levelTyped: levelsOn && p.level !== '', addNames: namesOn ? p.names.join(', ') : '', supplierId: '' })
      }
    }
    setEdits(nextEdits)
    setNewRows(prev => [...prev.filter(r => r.code.trim()), ...fresh])
    setPasteOpen(false)
  }

  function applyFillLevel() {
    if (parseStockLevel(fillLevel) === undefined) return setMessage({ error: true, text: 'Low level must be a number above 0, or empty to clear' })
    setMessage(null)
    const text = fillLevel.trim()
    setEdits(prev => {
      const next = { ...prev }
      for (const row of rows) {
        const cur = { ...(next[row.code] || {}) }
        if (text === str(row.level)) delete cur.level
        else cur.level = text
        if (Object.keys(cur).length) next[row.code] = cur
        else delete next[row.code]
      }
      return next
    })
    setNewRows(prev => prev.map(r => ({ ...r, level: '', levelTyped: false })))
  }

  async function removeName(n) {
    if (!confirm(`Remove the name "${n.name}"? Old challans keep what was printed.`)) return
    const r = await deleteItemName(n.id)
    if (r.error) return setMessage({ error: true, text: r.error })
    setRemovedNames(prev => new Set(prev).add(n.id))
  }

  const splitNames = (text) => String(text || '').split(',').map(s => s.trim()).filter(Boolean)

  async function save() {
    setMessage(null)
    const payload = []
    for (const [code, e] of Object.entries(edits)) {
      const row = { code }
      if (e.stock !== undefined) {
        if (parseStock(e.stock) === undefined) return setMessage({ error: true, text: `${code}: stock must be a whole number` })
        row.stock = e.stock
      }
      if (e.level !== undefined) {
        if (parseStockLevel(e.level) === undefined) return setMessage({ error: true, text: `${code}: low level must be a number above 0, or empty` })
        row.level = e.level
      }
      if (e.addNames) row.addNames = splitNames(e.addNames)
      payload.push(row)
    }
    const seen = new Set()
    for (const r of newRows) {
      if (!r.code.trim()) continue
      const code = cleanCode(r.code)
      if (!code) return setMessage({ error: true, text: `"${r.code.trim().slice(0, 30)}" can't be used as a code` })
      const norm = normalizeCode(code)
      if (existing.has(norm) || seen.has(norm)) return setMessage({ error: true, text: `${code} is already on the sheet` })
      seen.add(norm)
      const row = { code }
      if (r.stock.trim() !== '') {
        if (parseStock(r.stock) === undefined) return setMessage({ error: true, text: `${code}: stock must be a whole number` })
        row.stock = r.stock
      }
      const level = levelsOn ? newRowLevel(r).trim() : ''
      if (level !== '') {
        if (parseStockLevel(level) === undefined) return setMessage({ error: true, text: `${code}: low level must be a number above 0` })
        row.level = level
      }
      if (namesOn && r.addNames) row.addNames = splitNames(r.addNames)
      if (supplier && rowSupplierValue(r.supplierId)) row.supplierId = r.supplierId
      payload.push(row)
    }
    if (!payload.length) return

    setSaving(true)
    const r = await saveItemSheet({ productType: type.name, companyId: company.id, warehouseId, rows: payload })
    setSaving(false)
    if (r.error) return setMessage({ error: true, text: r.error })
    setEdits({})
    setNewRows([])
    setMessage({
      text: `Saved${r.added ? ` · ${r.added} new ${r.added === 1 ? 'item' : 'items'} added` : ''}.`,
      warnings: r.warnings || [],
    })
    router.refresh()
  }

  function startRename(row) {
    if (dirtyCount) return setMessage({ error: true, text: 'Save your other changes first, then correct the code.' })
    setMessage(null)
    setRenaming({ code: row.code, text: row.code, busy: false })
  }

  async function saveRename() {
    const next = cleanCode(renaming.text)
    if (!next) return setMessage({ error: true, text: 'Enter a code (one line, up to 80 characters)' })
    if (next === renaming.code) return setRenaming(null)
    const other = existing.get(normalizeCode(next))
    if (other && other.code !== renaming.code) return setMessage({ error: true, text: `${next} is already on the sheet` })
    if (companies.length > 1
      && !confirm(`Change ${renaming.code} to ${next}? The code changes for every ${type.name} company.`)) return
    setRenaming(r => ({ ...r, busy: true }))
    const r = await renameItemCode({ productType: type.name, oldCode: renaming.code, newCode: next })
    if (r.error) {
      setRenaming(x => (x ? { ...x, busy: false } : x))
      return setMessage({ error: true, text: r.error })
    }
    setRenaming(null)
    setMessage({ text: `${renaming.code} is now ${r.code}. Stock, low level, other names and supplier stayed with it.` })
    router.refresh()
  }

  async function changeSupplier(kind, creditorId, row) {
    setMessage(null)
    const value = creditorId || ''
    const before = edits_
    setSupplierEdits(
      kind === 'type' ? { ...before, type: value }
        : kind === 'company' ? { ...before, company: value }
          : { ...before, items: { ...before.items, [row.inventoryId]: value } }
    )
    const opts = { refresh: false }
    let r
    try {
      r = kind === 'type'
        ? await setProductTypeSupplier(supplier.typeId, value || null, opts)
        : kind === 'item'
          ? await setItemSupplier(row.inventoryId, value || null, opts)
          : await setCompanySupplier(company.id, value || null, opts)
    } catch {
      // The request never got an answer (connection dropped, server down)
      r = { error: 'Supplier not saved — check your internet connection and try again' }
    }
    if (r?.error) {
      // Put the old choice back — only for this field, and only if nothing
      // newer was picked there meanwhile or the page reloaded its data.
      setSupplierEdits(cur => {
        if (cur.base !== before.base) return cur
        if (kind === 'type') return cur.type === value ? { ...cur, type: before.type } : cur
        if (kind === 'company') return cur.company === value ? { ...cur, company: before.company } : cur
        if (cur.items[row.inventoryId] !== value) return cur
        const items = { ...cur.items }
        if (row.inventoryId in before.items) items[row.inventoryId] = before.items[row.inventoryId]
        else delete items[row.inventoryId]
        return { ...cur, items }
      })
      setMessage({ error: true, text: r.error })
    }
  }

  if (!type) {
    return <Empty>No product types yet. Add one in <Link href="/dashboard/settings" className="text-brand underline">Settings</Link> first.</Empty>
  }

  // The company's supplier shows the product type's until the company has its own
  const companyOwnSupplier = supplier?.companySupplierId && supplier.companySupplierId !== supplier.typeSupplierId ? supplier.companySupplierId : ''
  // What an item without its own supplier falls back to: the company's, else the type's.
  // A row shows that supplier when it has none of its own, so the sheet reads
  // the same as the choices above it; picking it again clears the item's own.
  const defaultSupplierId = supplier ? (supplier.companySupplierId || supplier.typeSupplierId || '') : ''
  const defaultSupplierName = supplier?.creditors.find(c => c.id === defaultSupplierId)?.name
  const rowSupplierValue = (id) => (id && id !== defaultSupplierId ? id : '')
  const supplierOptions = supplier ? (
    <>
      <option value="">{defaultSupplierName || 'Not set'}</option>
      {supplier.creditors.filter(c => c.id !== defaultSupplierId).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
    </>
  ) : null

  return (
    <div>
      {/* What the sheet is for */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4 sm:p-5 mb-4 grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className="block text-sm font-medium mb-1">Product type</label>
          <SearchableSelect options={productTypes.map(t => ({ value: t.slug, label: t.name }))} value={type.slug} onChange={(v) => v && v !== type.slug && go({ type: v })} searchInPanel />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Company</label>
          {companies.length ? (
            <SearchableSelect options={companies.map(c => ({ value: c.id, label: c.name }))} value={company?.id || ''} onChange={(v) => v && v !== company?.id && go({ company: v })} searchInPanel />
          ) : (
            <Link href={`/dashboard/inventory/${type.slug}/companies/new`} className={btnPlain}><Plus size={18} /> Add a company</Link>
          )}
        </div>
        {multiWarehouse && (
          <div>
            <label className="block text-sm font-medium mb-1">Stock is for warehouse</label>
            <SearchableSelect options={warehouses.map(w => ({ value: w.id, label: w.name }))} value={warehouseId} onChange={(v) => v && v !== warehouseId && go({ wh: v })} searchInPanel />
          </div>
        )}
        {supplier && company && (
          <>
            <div>
              <label className="block text-sm font-medium mb-1">Supplier for all {type.name}</label>
              <SearchableSelect
                options={supplier.creditors.map(c => ({ value: c.id, label: c.name }))}
                value={supplier.typeSupplierId}
                onChange={(v) => changeSupplier('type', v)}
                placeholder="Not set"
                clearable
                searchInPanel
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Supplier for {company.name}</label>
              <SearchableSelect
                options={supplier.creditors.map(c => ({ value: c.id, label: c.name }))}
                value={companyOwnSupplier || supplier.typeSupplierId}
                onChange={(v) => changeSupplier('company', v && v !== supplier.typeSupplierId ? v : '')}
                placeholder="Not set"
                clearable={!!companyOwnSupplier}
                searchInPanel
              />
              {!companyOwnSupplier && supplier.typeSupplierId && (
                <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">Same as all {type.name}</p>
              )}
            </div>
          </>
        )}
      </div>

      {!company ? (
        <Empty>Add a company to {type.name} to start adding items.</Empty>
      ) : !axisLabel ? (
        <Empty>
          {type.name} items are a combination of two things (for example size × thickness), so they are set up on the stock grid.{' '}
          <Link href={`/dashboard/inventory/${type.slug}?company=${company.id}`} className="text-brand underline">Open the grid</Link>
          {' '}· values are added in <Link href="/dashboard/settings" className="text-brand underline">Settings</Link>.
        </Empty>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-2 mb-3">
            <button type="button" onClick={() => addRow()} className={btnPlain}><Plus size={18} /> Add row</button>
            <button type="button" onClick={() => setPasteOpen(true)} className={btnPlain}><ClipboardPaste size={18} /> Paste from Excel</button>
            {levelsOn && (
              <div className="flex items-center gap-2">
                <input
                  inputMode="decimal"
                  value={fillLevel}
                  onChange={(e) => setFillLevel(e.target.value)}
                  placeholder="Low level"
                  aria-label="Low level for all rows"
                  className={`${cell} w-28 min-h-[44px]`}
                />
                <button type="button" onClick={applyFillLevel} className={btnPlain}>Set for all rows</button>
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-x-auto">
            <table className="w-full text-sm min-w-[560px]">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-neutral-500 dark:text-neutral-400 border-b border-neutral-200 dark:border-neutral-800">
                  <th className="px-3 py-2.5 font-medium">{axisLabel}</th>
                  <th className="px-3 py-2.5 font-medium w-28">{multiWarehouse ? `Stock · ${warehouses.find(w => w.id === warehouseId)?.name || 'warehouse'}` : 'Stock'}</th>
                  {levelsOn && <th className="px-3 py-2.5 font-medium w-28">Low level</th>}
                  {namesOn && <th className="px-3 py-2.5 font-medium">Other names</th>}
                  {supplier && <th className="px-3 py-2.5 font-medium w-56">Supplier</th>}
                  <th className="w-12" />
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {rows.length === 0 && newRows.length === 0 && (
                  <tr><td colSpan={6} className="px-3 py-8 text-center text-neutral-500">No items yet — add a row or paste from Excel.</td></tr>
                )}
                {rows.map(row => {
                  const e = edits[row.code] || {}
                  return (
                    <tr key={row.code}>
                      <td className="px-3 py-2 font-medium break-words">
                        {renaming?.code === row.code ? (
                          <div className="flex items-center gap-1 min-w-[190px]">
                            <input
                              autoFocus
                              aria-label={`New ${axisLabel.toLowerCase()} for ${row.code}`}
                              value={renaming.text}
                              disabled={renaming.busy}
                              onChange={(ev) => setRenaming(r => ({ ...r, text: ev.target.value }))}
                              onKeyDown={(ev) => {
                                if (ev.key === 'Enter') { ev.preventDefault(); saveRename() }
                                if (ev.key === 'Escape') setRenaming(null)
                              }}
                              className={`${cell} ${changed}`}
                            />
                            <button type="button" onClick={saveRename} disabled={renaming.busy} aria-label="Save code" title="Save code"
                              className="inline-flex items-center justify-center w-11 h-11 flex-shrink-0 rounded-xl bg-brand text-brand-contrast hover:bg-brand-dark disabled:opacity-50">
                              <Check size={18} />
                            </button>
                            <button type="button" onClick={() => setRenaming(null)} disabled={renaming.busy} aria-label="Cancel" title="Cancel"
                              className="inline-flex items-center justify-center w-11 h-11 flex-shrink-0 rounded-xl text-neutral-500 hover:bg-neutral-100 dark:hover:bg-white/10 disabled:opacity-50">
                              <X size={18} />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1">
                            <span className="min-w-0">{row.code}</span>
                            <button type="button" onClick={() => startRename(row)} aria-label={`Correct the ${axisLabel.toLowerCase()} ${row.code}`} title={`Correct this ${axisLabel.toLowerCase()}`}
                              className="inline-flex items-center justify-center w-11 h-11 -my-1.5 flex-shrink-0 rounded-xl text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-white/10">
                              <Pencil size={15} />
                            </button>
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        {row.stock == null ? (
                          <span className="text-xs text-neutral-400">Not in this warehouse</span>
                        ) : (
                          <input inputMode="numeric" aria-label={`Stock of ${row.code}`} value={e.stock ?? str(row.stock)} onChange={(ev) => edit(row, 'stock', ev.target.value)} className={`${cell} ${e.stock !== undefined ? changed : ''}`} />
                        )}
                      </td>
                      {levelsOn && (
                        <td className="px-3 py-2">
                          <input inputMode="decimal" aria-label={`Low level of ${row.code}`} value={e.level ?? str(row.level)} onChange={(ev) => edit(row, 'level', ev.target.value)} placeholder="—" className={`${cell} ${e.level !== undefined ? changed : ''}`} />
                        </td>
                      )}
                      {namesOn && (
                        <td className="px-3 py-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {row.names.filter(n => !removedNames.has(n.id)).map(n => (
                              <span key={n.id} className="inline-flex items-center gap-1 pl-2.5 pr-1 py-1 rounded-lg bg-neutral-100 dark:bg-white/10 text-xs">
                                {n.name}
                                <button type="button" onClick={() => removeName(n)} aria-label={`Remove ${n.name}`} className="p-1 text-neutral-500 hover:text-red-600"><X size={12} /></button>
                              </span>
                            ))}
                            <input aria-label={`Add names for ${row.code}`} value={e.addNames ?? ''} onChange={(ev) => edit(row, 'addNames', ev.target.value)} placeholder="Add names, comma separated" className={`${cell} flex-1 min-w-[160px] ${e.addNames ? changed : ''}`} />
                          </div>
                        </td>
                      )}
                      {supplier && (
                        <td className="px-3 py-2">
                          <select
                            aria-label={`Supplier of ${row.code}`}
                            value={rowSupplierValue(rowSupplier(row))}
                            onChange={(ev) => changeSupplier('item', ev.target.value, row)}
                            className={`${cell} ${rowSupplierValue(rowSupplier(row)) ? 'font-medium' : defaultSupplierName ? '' : 'text-neutral-500'}`}
                          >
                            {supplierOptions}
                          </select>
                        </td>
                      )}
                      <td />
                    </tr>
                  )
                })}
                {newRows.map(r => (
                  <tr key={r.id} className="bg-brand/5">
                    <td className="px-3 py-2">
                      <input aria-label={`New ${axisLabel.toLowerCase()}`} value={r.code} onChange={(ev) => editNew(r.id, 'code', ev.target.value)} placeholder={`New ${axisLabel.toLowerCase()}`} autoFocus={!r.code} className={cell} />
                    </td>
                    <td className="px-3 py-2">
                      <input inputMode="numeric" aria-label="Stock" value={r.stock} onChange={(ev) => editNew(r.id, 'stock', ev.target.value)} placeholder="0" className={cell} />
                    </td>
                    {levelsOn && (
                      <td className="px-3 py-2">
                        <input inputMode="decimal" aria-label="Low level" value={newRowLevel(r)} onChange={(ev) => editNew(r.id, 'level', ev.target.value)} placeholder="—" className={cell} />
                      </td>
                    )}
                    {namesOn && (
                      <td className="px-3 py-2">
                        <input aria-label="Other names" value={r.addNames} onChange={(ev) => editNew(r.id, 'addNames', ev.target.value)} placeholder="Other names, comma separated" className={cell} />
                      </td>
                    )}
                    {supplier && (
                      <td className="px-3 py-2">
                        <select
                          aria-label="Supplier"
                          value={rowSupplierValue(r.supplierId)}
                          onChange={(ev) => editNew(r.id, 'supplierId', ev.target.value)}
                          className={`${cell} ${rowSupplierValue(r.supplierId) ? 'font-medium' : defaultSupplierName ? '' : 'text-neutral-500'}`}
                        >
                          {supplierOptions}
                        </select>
                      </td>
                    )}
                    <td className="px-1 py-2">
                      <button type="button" onClick={() => setNewRows(prev => prev.filter(x => x.id !== r.id))} aria-label="Remove row" className="inline-flex items-center justify-center w-11 h-11 rounded-xl text-neutral-500 hover:bg-neutral-100 dark:hover:bg-white/10">
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Same as Add Custom Item on a challan: add the next row without scrolling back up */}
          <button
            type="button"
            onClick={() => addRow()}
            className="mt-3 w-full flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium transition-colors"
          >
            <Plus size={20} />
            Add row
          </button>

          {companies.length > 1 && (
            <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
              A new {axisLabel.toLowerCase()} is added for every {type.name} company (at zero stock for the others).
            </p>
          )}

          <div className="sticky bottom-0 mt-4 py-3 bg-neutral-50/95 dark:bg-[#0f0f10]/95 backdrop-blur flex flex-wrap items-center gap-3">
            <button type="button" onClick={save} disabled={saving || dirtyCount === 0} className={btnBrand}>
              {saving ? 'Saving…' : dirtyCount ? `Save ${dirtyCount} ${dirtyCount === 1 ? 'row' : 'rows'}` : 'Nothing to save'}
            </button>
            {message && (
              <div className={`text-sm ${message.error ? 'text-red-600 dark:text-red-400' : 'text-green-700 dark:text-green-400'}`}>
                {message.text}
                {message.warnings?.map((w, i) => <p key={i} className="text-amber-700 dark:text-amber-400">{w}</p>)}
              </div>
            )}
          </div>
        </>
      )}

      {pasteOpen && <PasteModal axisLabel={axisLabel} levelsOn={levelsOn} namesOn={namesOn} onClose={() => setPasteOpen(false)} onApply={applyPaste} />}
    </div>
  )
}

function Empty({ children }) {
  return (
    <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-8 text-center text-neutral-600 dark:text-neutral-400">
      {children}
    </div>
  )
}

function PasteModal({ axisLabel, levelsOn, namesOn, onClose, onApply }) {
  const [text, setText] = useState('')
  const parsed = useMemo(() => parsePastedRows(text), [text])
  const columns = [axisLabel, 'Stock', ...(levelsOn ? ['Low level'] : []), ...(namesOn ? ['Other names'] : [])]
  return (
    <Modal onClose={onClose} panelClassName="bg-white dark:bg-neutral-900 rounded-2xl p-6 w-full max-w-xl max-h-[90dvh] overflow-y-auto">
      <h2 className="text-lg font-bold">Paste from Excel</h2>
      <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-0.5 mb-3">
        Copy the rows in Excel and paste them here. Columns in this order: <b>{columns.join(' · ')}</b>
        {!levelsOn && namesOn ? ' (leave the third column empty)' : ''}. Only the first column is needed.
        A {axisLabel.toLowerCase()} already on the sheet is updated; the rest are added as new rows.
      </p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={10}
        autoFocus
        placeholder={`TW-101\t40\t10\nTW-102\t0\t10`}
        className="w-full px-3 py-2 text-base font-mono border border-neutral-300 dark:border-neutral-700 rounded-xl bg-white dark:bg-neutral-900 focus:outline-none focus:ring-2 focus:ring-brand"
      />
      <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">{parsed.length} {parsed.length === 1 ? 'row' : 'rows'} read. Nothing is saved until you press Save on the sheet.</p>
      <div className="flex justify-end gap-2 mt-4">
        <button type="button" onClick={onClose} className={btnPlain}>Cancel</button>
        <button type="button" onClick={() => onApply(parsed)} disabled={parsed.length === 0} className={btnBrand}>Put on the sheet</button>
      </div>
    </Modal>
  )
}
