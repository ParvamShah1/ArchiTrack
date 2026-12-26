'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Plus, X, Trash2, Pencil, Check } from 'lucide-react'
import SheetModal from '../sheet-modal'
import SearchableSelect from '@/components/searchable-select'
import { saveItemSheet, renameItemCode } from '@/app/actions/item-setup'
import { deleteItemName } from '@/app/actions/item-names'
import { setProductTypeSupplier, setCompanySupplier, setItemSupplier } from '@/app/actions/purchase-orders'
import { normalizeCode, cleanCode, parseStock, parsePastedRows } from '@/lib/item-setup'
import { parseStockLevel } from '@/lib/stock-levels'

const cell = 'field field-sm'
// A cell with an unsaved change
const changed = 'border-neutral-950 ring-1 ring-neutral-950 dark:border-neutral-50 dark:ring-neutral-50'
const btnPlain = 'btn btn-secondary'
const phoneBtn = 'btn btn-secondary h-[50px] px-2.5'
// Up to this many choices show as chips; more become a list you can search
const MAX_CHIPS = 12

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
  // Phone: the chips scroll sideways; bring the open type into view
  const typeChips = useRef(null)
  useEffect(() => {
    const row = typeChips.current
    const on = row?.querySelector('[aria-pressed="true"]')
    if (on) row.scrollLeft = on.offsetLeft - row.offsetLeft - (row.clientWidth - on.offsetWidth) / 2
  }, [type.slug])
  // Phone: the item open on its own screen ({ code } saved, { id } not saved yet),
  // and the "for all" screen: 'supplier' | 'level'
  const [openItem, setOpenItem] = useState(null)
  const [forAll, setForAll] = useState(null)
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
    const id = nextId++
    setNewRows(prev => [...prev, { id, code: '', stock: '', level: '', levelTyped: false, addNames: '', supplierId: '', ...seed }])
    return id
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
    if (parseStockLevel(fillLevel) === undefined) {
      setMessage({ error: true, text: 'Low level must be a number above 0, or empty to clear' })
      return false
    }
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
    return true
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
    setOpenItem(null)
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
    setOpenItem(null)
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
    return <Empty>No product types yet. Add one in <Link href="/dashboard/settings" className="link">Settings</Link> first.</Empty>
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

  const supplierFields = supplier && company && (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:max-w-3xl">
      <div>
        <label className="field-label">Supplier for all {type.name}</label>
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
        <label className="field-label">Supplier for {company.name}</label>
        <SearchableSelect
          options={supplier.creditors.map(c => ({ value: c.id, label: c.name }))}
          value={companyOwnSupplier || supplier.typeSupplierId}
          onChange={(v) => changeSupplier('company', v && v !== supplier.typeSupplierId ? v : '')}
          placeholder="Not set"
          clearable={!!companyOwnSupplier}
          searchInPanel
        />
        {!companyOwnSupplier && supplier.typeSupplierId && (
          <p className="muted text-[15px] mt-1">Same as all {type.name}</p>
        )}
      </div>
    </div>
  )

  // Phone: one item on its own screen, on the same edits as the table
  const openRow = openItem?.code != null ? rows.find(r => r.code === openItem.code) : null
  const openNew = openItem?.id != null ? newRows.find(r => r.id === openItem.id) : null
  const itemName = (code) => [company?.name, code].filter(Boolean).join(' ')
  const saveLabel = saving ? 'Saving…' : dirtyCount > 1 ? `Save ${dirtyCount} rows` : 'Save item'
  // The line under an item in the phone list
  const itemLine = (level, names, supplierId) => [
    levelsOn && (level ? `Level ${level}` : 'Level not set'),
    ...names,
    supplier && rowSupplierValue(supplierId) && supplier.creditors.find(c => c.id === supplierId)?.name,
  ].filter(Boolean).join(', ')
  const messageText = message && (
    <div className={`text-[15px] md:mr-auto ${message.error ? 'status-bad' : 'status-ok'}`}>
      {message.text}
      {message.warnings?.map((w, i) => <p key={i} className="status-warn">{w}</p>)}
    </div>
  )

  return (
    <div>
      {/* What the sheet is for */}
      <div className="flex flex-col gap-4 mb-5">
        <div>
          <p className="section-title mb-2">Product type</p>
          {productTypes.length <= MAX_CHIPS ? (
            <div ref={typeChips} className="chips">
              {productTypes.map(t => (
                <button key={t.slug} type="button" onClick={() => t.slug !== type.slug && go({ type: t.slug })} aria-pressed={t.slug === type.slug} className="chip">{t.name}</button>
              ))}
            </div>
          ) : (
            <div className="md:max-w-sm">
              <SearchableSelect options={productTypes.map(t => ({ value: t.slug, label: t.name }))} value={type.slug} onChange={(v) => v && v !== type.slug && go({ type: v })} searchInPanel />
            </div>
          )}
        </div>
        <div>
          <p className="section-title mb-2">Company</p>
          {!companies.length ? (
            <Link href={`/dashboard/inventory/${type.slug}/companies/new`} className={btnPlain}><Plus size={20} /> Add a company</Link>
          ) : companies.length <= MAX_CHIPS ? (
            <div className="chips">
              {companies.map(c => (
                <button key={c.id} type="button" onClick={() => c.id !== company?.id && go({ company: c.id })} aria-pressed={c.id === company?.id} className="chip">{c.name}</button>
              ))}
            </div>
          ) : (
            <div className="md:max-w-sm">
              <SearchableSelect options={companies.map(c => ({ value: c.id, label: c.name }))} value={company?.id || ''} onChange={(v) => v && v !== company?.id && go({ company: v })} searchInPanel />
            </div>
          )}
        </div>
        {multiWarehouse && (
          <div>
            <p className="section-title mb-2">Stock is for warehouse</p>
            {warehouses.length <= MAX_CHIPS ? (
              <div className="chips">
                {warehouses.map(w => (
                  <button key={w.id} type="button" onClick={() => w.id !== warehouseId && go({ wh: w.id })} aria-pressed={w.id === warehouseId} className="chip">{w.name}</button>
                ))}
              </div>
            ) : (
              <div className="md:max-w-sm">
                <SearchableSelect options={warehouses.map(w => ({ value: w.id, label: w.name }))} value={warehouseId} onChange={(v) => v && v !== warehouseId && go({ wh: v })} searchInPanel />
              </div>
            )}
          </div>
        )}
        {supplier && company && (
          <div className={axisLabel ? 'hidden md:block' : ''}>{supplierFields}</div>
        )}
      </div>

      {!company ? (
        <Empty>Add a company to {type.name} to start adding items.</Empty>
      ) : !axisLabel ? (
        <Empty>
          {type.name} items are a combination of two things (for example size × thickness), so they are set up on the stock grid.{' '}
          <Link href={`/dashboard/inventory/${type.slug}?company=${company.id}`} className="link">Open the grid</Link>{'. '}Values are added in <Link href="/dashboard/settings" className="link">Settings</Link>.
        </Empty>
      ) : (
        <>
          {/* Phone: one row per item, each opens on its own screen */}
          <div className="md:hidden">
            <p className="section-title mb-2.5">Items</p>
            {rows.length === 0 && newRows.length === 0 ? (
              <p className="muted py-4">No items yet. Add a row or paste from Excel.</p>
            ) : (
              <div className="list-card">
                {rows.map(row => {
                  const e = edits[row.code] || {}
                  const names = [...row.names.filter(n => !removedNames.has(n.id)).map(n => n.name), ...splitNames(e.addNames)]
                  return (
                    <ItemRow
                      key={row.code}
                      title={row.code}
                      sub={itemLine(e.level ?? str(row.level), namesOn ? names : [], rowSupplier(row))}
                      stock={row.stock == null ? '—' : (e.stock ?? str(row.stock))}
                      unsaved={!!edits[row.code]}
                      onOpen={() => { setMessage(null); setOpenItem({ code: row.code }) }}
                    />
                  )
                })}
                {newRows.map(r => (
                  <ItemRow
                    key={r.id}
                    title={r.code.trim() || `New ${axisLabel.toLowerCase()}`}
                    sub={itemLine(newRowLevel(r).trim(), namesOn ? splitNames(r.addNames) : [], r.supplierId)}
                    stock={r.stock.trim() || '0'}
                    unsaved
                    onOpen={() => { setMessage(null); setOpenItem({ id: r.id }) }}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="hidden md:flex flex-wrap items-center gap-2 mb-3">
            <button type="button" onClick={() => addRow()} className={btnPlain}><Plus size={20} /> Add row</button>
            <button type="button" onClick={() => setPasteOpen(true)} className={btnPlain}>Paste from Excel</button>
            {levelsOn && (
              <div className="flex items-center gap-2">
                <input
                  inputMode="decimal"
                  value={fillLevel}
                  onChange={(e) => setFillLevel(e.target.value)}
                  placeholder="Low level"
                  aria-label="Low level for all rows"
                  className={`${cell} w-28 h-12`}
                />
                <button type="button" onClick={() => applyFillLevel()} className={btnPlain}>Set for all rows</button>
              </div>
            )}
          </div>

          {/* Computer: the whole sheet at once */}
          <div className="hidden md:block card overflow-hidden">
            <div className="overflow-x-auto">
            <table className="tbl min-w-[640px] [&_th]:px-3 [&_td]:px-3 [&_td]:py-2">
              <thead>
                <tr>
                  <th>{axisLabel}</th>
                  <th className="w-28">{multiWarehouse ? `Stock, ${warehouses.find(w => w.id === warehouseId)?.name || 'warehouse'}` : 'Stock'}</th>
                  {levelsOn && <th className="w-28">Low level</th>}
                  {namesOn && <th>Other names</th>}
                  {supplier && <th className="w-56">Supplier</th>}
                  <th className="w-12" />
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && newRows.length === 0 && (
                  <tr><td colSpan={6} className="muted py-6">No items yet. Add a row or paste from Excel.</td></tr>
                )}
                {rows.map(row => {
                  const e = edits[row.code] || {}
                  return (
                    <tr key={row.code}>
                      <td className="font-semibold break-words">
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
                              className="btn-icon-plain bg-brand text-brand-contrast hover:bg-brand-dark dark:text-brand-contrast dark:hover:bg-brand-dark">
                              <Check size={18} />
                            </button>
                            <button type="button" onClick={() => setRenaming(null)} disabled={renaming.busy} aria-label="Cancel" title="Cancel"
                              className="btn-icon-plain">
                              <X size={18} />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1">
                            <span className="min-w-0">{row.code}</span>
                            <button type="button" onClick={() => startRename(row)} aria-label={`Correct the ${axisLabel.toLowerCase()} ${row.code}`} title={`Correct this ${axisLabel.toLowerCase()}`}
                              className="btn-icon-plain -my-1.5 muted">
                              <Pencil size={16} />
                            </button>
                          </div>
                        )}
                      </td>
                      <td>
                        {row.stock == null ? (
                          <span className="muted text-[15px]">Not in this warehouse</span>
                        ) : (
                          <input inputMode="numeric" aria-label={`Stock of ${row.code}`} value={e.stock ?? str(row.stock)} onChange={(ev) => edit(row, 'stock', ev.target.value)} className={`${cell} ${e.stock !== undefined ? changed : ''}`} />
                        )}
                      </td>
                      {levelsOn && (
                        <td>
                          <input inputMode="decimal" aria-label={`Low level of ${row.code}`} value={e.level ?? str(row.level)} onChange={(ev) => edit(row, 'level', ev.target.value)} placeholder="—" className={`${cell} ${e.level !== undefined ? changed : ''}`} />
                        </td>
                      )}
                      {namesOn && (
                        <td>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {row.names.filter(n => !removedNames.has(n.id)).map(n => (
                              <span key={n.id} className="inline-flex items-center h-11 pl-3 rounded-full border border-neutral-200 dark:border-neutral-800 text-[15px] font-semibold whitespace-nowrap">
                                {n.name}
                                <button type="button" onClick={() => removeName(n)} aria-label={`Remove ${n.name}`} className="w-10 h-11 inline-grid place-items-center rounded-r-full muted hover:text-red-700 dark:hover:text-red-400"><X size={16} /></button>
                              </span>
                            ))}
                            <input aria-label={`Add names for ${row.code}`} value={e.addNames ?? ''} onChange={(ev) => edit(row, 'addNames', ev.target.value)} placeholder="Add names, comma separated" className={`${cell} flex-1 min-w-[160px] ${e.addNames ? changed : ''}`} />
                          </div>
                        </td>
                      )}
                      {supplier && (
                        <td>
                          <select
                            aria-label={`Supplier of ${row.code}`}
                            value={rowSupplierValue(rowSupplier(row))}
                            onChange={(ev) => changeSupplier('item', ev.target.value, row)}
                            className={`${cell} ${rowSupplierValue(rowSupplier(row)) ? '' : defaultSupplierName ? 'font-normal' : 'font-normal text-neutral-600 dark:text-neutral-400'}`}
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
                  <tr key={r.id}>
                    <td>
                      <input aria-label={`New ${axisLabel.toLowerCase()}`} value={r.code} onChange={(ev) => editNew(r.id, 'code', ev.target.value)} placeholder={`New ${axisLabel.toLowerCase()}`} autoFocus={!r.code} className={cell} />
                    </td>
                    <td>
                      <input inputMode="numeric" aria-label="Stock" value={r.stock} onChange={(ev) => editNew(r.id, 'stock', ev.target.value)} placeholder="0" className={cell} />
                    </td>
                    {levelsOn && (
                      <td>
                        <input inputMode="decimal" aria-label="Low level" value={newRowLevel(r)} onChange={(ev) => editNew(r.id, 'level', ev.target.value)} placeholder="—" className={cell} />
                      </td>
                    )}
                    {namesOn && (
                      <td>
                        <input aria-label="Other names" value={r.addNames} onChange={(ev) => editNew(r.id, 'addNames', ev.target.value)} placeholder="Other names, comma separated" className={cell} />
                      </td>
                    )}
                    {supplier && (
                      <td>
                        <select
                          aria-label="Supplier"
                          value={rowSupplierValue(r.supplierId)}
                          onChange={(ev) => editNew(r.id, 'supplierId', ev.target.value)}
                          className={`${cell} ${rowSupplierValue(r.supplierId) ? '' : defaultSupplierName ? 'font-normal' : 'font-normal text-neutral-600 dark:text-neutral-400'}`}
                        >
                          {supplierOptions}
                        </select>
                      </td>
                    )}
                    <td className="!px-1">
                      <button type="button" onClick={() => setNewRows(prev => prev.filter(x => x.id !== r.id))} aria-label="Remove row" className="btn-icon-plain muted">
                        <Trash2 size={18} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>

          {/* Same as Add Custom Item on a challan: add the next row without scrolling back up */}
          <button type="button" onClick={() => addRow()} className="btn btn-secondary w-full mt-3 hidden md:inline-flex">
            <Plus size={20} />
            Add row
          </button>
          <button type="button" onClick={() => { setMessage(null); setOpenItem({ id: addRow() }) }} className="btn btn-secondary w-full h-[50px] mt-4 md:hidden">
            <Plus size={20} />
            Add row
          </button>
          <div className="grid grid-cols-2 gap-2.5 mt-2.5 md:hidden">
            <button type="button" onClick={() => setPasteOpen(true)} className={phoneBtn}>Paste from Excel</button>
            {supplier && <button type="button" onClick={() => { setMessage(null); setForAll('supplier') }} className={phoneBtn}>Supplier for all</button>}
            {levelsOn && <button type="button" onClick={() => { setMessage(null); setForAll('level') }} className={phoneBtn}>Level for all</button>}
            <Link
              href={`/dashboard/inventory/${type.slug}/companies/new`}
              onClick={(ev) => { if (dirtyCount && !confirm('You have changes that are not saved. Leave without saving?')) ev.preventDefault() }}
              className={phoneBtn}
            >
              Add a company
            </Link>
          </div>

          {companies.length > 1 && (
            <p className="muted text-[15px] mt-2">
              A new {axisLabel.toLowerCase()} is added for every {type.name} company (at zero stock for the others).
            </p>
          )}

          <div className="action-bar md:items-center">
            {messageText}
            <button type="button" onClick={save} disabled={saving || dirtyCount === 0} className="btn btn-primary btn-lg">
              {saving ? 'Saving…' : dirtyCount ? `Save ${dirtyCount} ${dirtyCount === 1 ? 'row' : 'rows'}` : 'Nothing to save'}
            </button>
          </div>
        </>
      )}

      {forAll === 'supplier' && (
        <SheetModal title="Supplier for all" sub={itemName(type.name)} onClose={() => setForAll(null)}>
          {supplierFields}
          {messageText}
        </SheetModal>
      )}

      {forAll === 'level' && (
        <SheetModal
          title="Level for all"
          sub={itemName(type.name)}
          onClose={() => setForAll(null)}
          footer={(
            <button type="button" onClick={() => { if (applyFillLevel()) setForAll(null) }} className="btn btn-primary btn-lg">Set for all rows</button>
          )}
        >
          <div>
            <label htmlFor="level-for-all" className="field-label">Low level</label>
            <input id="level-for-all" inputMode="decimal" value={fillLevel} onChange={(e) => setFillLevel(e.target.value)} className="field tabular-nums" />
          </div>
          <p className="muted text-[15px]">New rows start with this level too. Nothing is saved until you press Save on the sheet.</p>
          {messageText}
        </SheetModal>
      )}

      {(openRow || openNew) && (
        <SheetModal
          title="Set up item"
          sub={itemName(openRow ? openRow.code : openNew.code.trim())}
          onClose={() => { setOpenItem(null); setRenaming(null) }}
          busy={saving || !!renaming?.busy}
          footer={(
            <button type="button" onClick={save} disabled={saving || dirtyCount === 0} className="btn btn-primary btn-lg">{saveLabel}</button>
          )}
        >
          {openRow ? (
            <ItemFields
              axisLabel={axisLabel}
              stock={openRow.stock == null ? null : (edits[openRow.code]?.stock ?? str(openRow.stock))}
              onStock={(v) => edit(openRow, 'stock', v)}
              level={levelsOn ? (edits[openRow.code]?.level ?? str(openRow.level)) : null}
              onLevel={(v) => edit(openRow, 'level', v)}
              names={namesOn ? (edits[openRow.code]?.addNames ?? '') : null}
              namesLabel={openRow.names.some(n => !removedNames.has(n.id)) ? 'Add names, comma separated (optional)' : undefined}
              onNames={(v) => edit(openRow, 'addNames', v)}
              savedNames={openRow.names.filter(n => !removedNames.has(n.id))}
              onRemoveName={removeName}
              supplierId={supplier ? rowSupplierValue(rowSupplier(openRow)) : null}
              onSupplier={(v) => changeSupplier('item', v, openRow)}
              supplierOptions={supplierOptions}
              supplierChoices={supplier ? [{ id: '', name: defaultSupplierName || 'Not set' }, ...supplier.creditors.filter(c => c.id !== defaultSupplierId)] : []}
            >
              {renaming?.code === openRow.code ? (
                <div>
                  <label htmlFor="item-rename" className="field-label">{axisLabel}</label>
                  <input
                    id="item-rename"
                    autoFocus
                    value={renaming.text}
                    disabled={renaming.busy}
                    onChange={(ev) => setRenaming(r => ({ ...r, text: ev.target.value }))}
                    onKeyDown={(ev) => { if (ev.key === 'Enter') { ev.preventDefault(); saveRename() } }}
                    className="field"
                  />
                  <div className="grid grid-cols-2 gap-2.5 mt-2.5">
                    <button type="button" onClick={() => setRenaming(null)} disabled={renaming.busy} className={phoneBtn}>Cancel</button>
                    <button type="button" onClick={saveRename} disabled={renaming.busy} className="btn btn-primary h-[50px] px-2.5">Save {axisLabel.toLowerCase()}</button>
                  </div>
                </div>
              ) : (
                <button type="button" onClick={() => startRename(openRow)} className={`${phoneBtn} shrink-0`}>
                  Correct the {axisLabel.toLowerCase()}
                </button>
              )}
            </ItemFields>
          ) : (
            <ItemFields
              axisLabel={axisLabel}
              code={openNew.code}
              onCode={(v) => editNew(openNew.id, 'code', v)}
              stock={openNew.stock}
              onStock={(v) => editNew(openNew.id, 'stock', v)}
              level={levelsOn ? newRowLevel(openNew) : null}
              onLevel={(v) => editNew(openNew.id, 'level', v)}
              names={namesOn ? openNew.addNames : null}
              onNames={(v) => editNew(openNew.id, 'addNames', v)}
              supplierId={supplier ? rowSupplierValue(openNew.supplierId) : null}
              onSupplier={(v) => editNew(openNew.id, 'supplierId', v)}
              supplierOptions={supplierOptions}
              supplierChoices={supplier ? [{ id: '', name: defaultSupplierName || 'Not set' }, ...supplier.creditors.filter(c => c.id !== defaultSupplierId)] : []}
            >
              <button
                type="button"
                onClick={() => { setNewRows(prev => prev.filter(x => x.id !== openNew.id)); setOpenItem(null) }}
                className="btn btn-danger h-[50px] shrink-0"
              >
                Remove row
              </button>
            </ItemFields>
          )}
          {messageText}
        </SheetModal>
      )}

      {pasteOpen && <PasteModal axisLabel={axisLabel} levelsOn={levelsOn} namesOn={namesOn} onClose={() => setPasteOpen(false)} onApply={applyPaste} />}
    </div>
  )
}

function Empty({ children }) {
  return <p className="muted py-6 max-w-2xl">{children}</p>
}

// Phone list: one item
function ItemRow({ title, sub, stock, unsaved, onOpen }) {
  return (
    <button type="button" onClick={onOpen} className="row text-left">
      <span className="flex-1 min-w-0 flex flex-col gap-px">
        <span className="row-title">{title}</span>
        {(sub || unsaved) && (
          <span className="row-sub break-words">
            {unsaved && <span className="status-warn">Not saved{sub ? ', ' : ''}</span>}{sub}
          </span>
        )}
      </span>
      <span className="shrink-0 flex flex-col items-end">
        <span className="row-value">{stock}</span>
        <span className="row-sub font-semibold">stock</span>
      </span>
    </button>
  )
}

/** Phone: the fields of one item. A field whose value is null is switched off for this business. */
function ItemFields({ axisLabel, code, onCode, stock, onStock, level, onLevel, names, namesLabel = 'Other names, comma separated (optional)', onNames, savedNames = [], onRemoveName, supplierId, onSupplier, supplierOptions, supplierChoices, children }) {
  return (
    <>
      {onCode && (
        <div>
          <label htmlFor="item-code" className="field-label">{axisLabel}</label>
          <input id="item-code" autoFocus value={code} onChange={(e) => onCode(e.target.value)} className="field" />
        </div>
      )}
      {stock === null ? <p className="muted">This item is not in this warehouse.</p> : (
        <div>
          <label htmlFor="item-stock" className="field-label">Stock (optional)</label>
          <input id="item-stock" inputMode="numeric" value={stock} onChange={(e) => onStock(e.target.value)} className="field tabular-nums" />
        </div>
      )}
      {level !== null && (
        <div>
          <label htmlFor="item-level" className="field-label">Low level (optional)</label>
          <input id="item-level" inputMode="decimal" value={level} onChange={(e) => onLevel(e.target.value)} className="field tabular-nums" />
        </div>
      )}
      {names !== null && (
        <div>
          <label htmlFor="item-names" className="field-label">{namesLabel}</label>
          <input id="item-names" value={names} onChange={(e) => onNames(e.target.value)} className="field" />
          {savedNames.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-2.5">
              {savedNames.map(n => (
                <span key={n.id} className="inline-flex items-center min-h-[44px] pl-4 rounded-full bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 font-semibold">
                  {n.name}
                  <button type="button" onClick={() => onRemoveName(n)} aria-label={`Remove ${n.name}`} className="w-11 h-11 inline-grid place-items-center muted"><X size={18} /></button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
      {supplierId !== null && (
        <div>
          <label htmlFor="item-supplier" className="field-label">Supplier (optional)</label>
          {supplierChoices.length <= MAX_CHIPS ? (
            <div className="chips">
              {supplierChoices.map(c => (
                <button key={c.id} type="button" onClick={() => c.id !== supplierId && onSupplier(c.id)} aria-pressed={c.id === supplierId} className="chip">{c.name}</button>
              ))}
            </div>
          ) : (
            <select id="item-supplier" value={supplierId} onChange={(e) => onSupplier(e.target.value)} className="field">{supplierOptions}</select>
          )}
        </div>
      )}
      {children}
    </>
  )
}

function PasteModal({ axisLabel, levelsOn, namesOn, onClose, onApply }) {
  const [text, setText] = useState('')
  const parsed = useMemo(() => parsePastedRows(text), [text])
  const columns = [axisLabel, 'Stock', ...(levelsOn ? ['Low level'] : []), ...(namesOn ? ['Other names'] : [])]
  return (
    <SheetModal
      title="Paste from Excel"
      onClose={onClose}
      width="md:max-w-xl"
      footer={(
        <>
          <button type="button" onClick={onClose} className="btn btn-secondary hidden md:inline-flex">Cancel</button>
          <button type="button" onClick={() => onApply(parsed)} disabled={parsed.length === 0} className="btn btn-primary btn-lg md:h-12 md:text-base">Put on the sheet</button>
        </>
      )}
    >
      <p className="muted">
        Copy the rows in Excel and paste them here. Columns: {columns.join(', ').toLowerCase()}
        {!levelsOn && namesOn ? ' (leave the third column empty)' : ''}. Only the first is needed.
      </p>
      <div>
        <label htmlFor="paste-rows" className="field-label">Rows</label>
        <textarea
          id="paste-rows"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={8}
          autoFocus
          placeholder={`TW-101\t40\t10\nTW-102\t0\t10`}
          className="field"
        />
      </div>
      <p className="muted text-[15px]">
        {parsed.length} {parsed.length === 1 ? 'row' : 'rows'} read. A {axisLabel.toLowerCase()} already on the sheet is updated, the rest
        are added. Nothing is saved until you press Save on the sheet.
      </p>
    </SheetModal>
  )
}
