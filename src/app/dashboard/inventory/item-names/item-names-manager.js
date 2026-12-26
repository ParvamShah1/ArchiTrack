'use client'

import { useEffect, useMemo, useState } from 'react'
import { X, Search, Plus } from 'lucide-react'
import ScreenHeader from '@/components/ui/screen-header'
import SearchableSelect from '@/components/searchable-select'
import SheetModal from '../sheet-modal'
import ToggleCard from '../toggle-card'
import { useDebounce } from '@/lib/hooks/use-debounce'
import { sameName, ITEM_NAME_MAX } from '@/lib/item-name-key'
import {
  getItemNameProducts,
  addItemName,
  renameItemName,
  deleteItemName,
  bulkAddItemNames,
} from '@/app/actions/item-names'

const PAGE_SIZE = 50
// Up to this many companies show as chips; more become a list you can search
const MAX_CHIPS = 12

export default function ItemNamesManager({ companies }) {
  const [search, setSearch] = useState('')
  const [companyId, setCompanyId] = useState('')
  const [onlyNamed, setOnlyNamed] = useState(false)
  const [reload, setReload] = useState(0)
  const [bulkOpen, setBulkOpen] = useState(false)
  const debounced = useDebounce(search.trim(), 300)

  // One request per filter combination; `loading` while the latest hasn't come back
  const query = JSON.stringify({ s: debounced, c: companyId, o: onlyNamed, r: reload })
  const [result, setResult] = useState({ query: null, products: [], total: 0, page: 1, error: null })
  const [loadingMore, setLoadingMore] = useState(false)

  useEffect(() => {
    let live = true
    getItemNameProducts({ search: debounced, companyId: companyId || null, onlyNamed, page: 1, pageSize: PAGE_SIZE })
      .then(r => {
        if (live) setResult({ query, products: r.products || [], total: r.total || 0, page: 1, error: r.error || null })
      })
    return () => { live = false }
  }, [query, debounced, companyId, onlyNamed])

  const loading = result.query !== query

  async function loadMore() {
    setLoadingMore(true)
    const next = result.page + 1
    const r = await getItemNameProducts({ search: debounced, companyId: companyId || null, onlyNamed, page: next, pageSize: PAGE_SIZE })
    setLoadingMore(false)
    if (r.error) return setResult(prev => ({ ...prev, error: r.error }))
    setResult(prev => ({ ...prev, products: [...prev.products, ...(r.products || [])], page: next }))
  }

  function setNames(key, update) {
    setResult(prev => ({
      ...prev,
      products: prev.products.map(p => (p.key === key ? { ...p, names: update(p.names) } : p)),
    }))
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <ScreenHeader search back="/dashboard/inventory" backLabel="Back to stock" title="Item names">
          <button type="button" onClick={() => setBulkOpen(true)} aria-label="Bulk add names" className="btn btn-primary h-[46px] gap-[5px] pl-[11px] pr-[15px]">
            <Plus size={20} /> Bulk
          </button>
        </ScreenHeader>
        <p className="muted max-w-2xl">
          Bill one stock item under other names. Stock stays on the real item.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-3">
        <label className="search md:flex-1">
          <Search size={21} strokeWidth={1.8} />
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search item or name" aria-label="Search item or name" />
        </label>
        <select value={companyId} onChange={(e) => setCompanyId(e.target.value)} aria-label="Company" className="field field-sm h-[52px] md:w-64">
          <option value="">All companies</option>
          {companies.map(c => (
            <option key={c.id} value={c.id}>{c.name} ({c.product_type})</option>
          ))}
        </select>
      </div>
      <ToggleCard title="Only items with names" checked={onlyNamed} onChange={(e) => setOnlyNamed(e.target.checked)} className="md:max-w-sm" />

      {result.error && <p className="status-bad">{result.error}</p>}

      {/* List */}
      <div>
        <p className="section-title mb-2.5 tabular-nums">
          {loading ? 'Loading…' : `${result.total} item${result.total === 1 ? '' : 's'}`}
        </p>
        {!loading && result.products.length === 0 ? (
          <p className="muted py-6">
            {debounced || companyId || onlyNamed ? 'No items match.' : 'No stock items yet.'}
          </p>
        ) : (
          <ul className={`flex flex-col gap-4 md:list-card md:gap-0 ${loading ? 'opacity-50' : ''}`}>
            {result.products.map(p => (
              <ProductRow key={p.key} product={p} onNames={(update) => setNames(p.key, update)} />
            ))}
          </ul>
        )}
        {!loading && result.products.length < result.total && (
          <div className="mt-4 flex justify-center">
            <button type="button" onClick={loadMore} disabled={loadingMore} className="btn btn-secondary">
              {loadingMore ? 'Loading…' : `Show more (${result.total - result.products.length} left)`}
            </button>
          </div>
        )}
      </div>

      {bulkOpen && (
        <BulkAddModal
          companies={companies}
          onClose={() => setBulkOpen(false)}
          onDone={() => { setBulkOpen(false); setReload(r => r + 1) }}
        />
      )}
    </div>
  )
}

function ProductRow({ product, onNames }) {
  const [adding, setAdding] = useState(false)
  const [newName, setNewName] = useState('')
  const [editingId, setEditingId] = useState(null)
  const [editText, setEditText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function add(e) {
    e?.preventDefault()
    if (!newName.trim()) return
    setBusy(true)
    setError('')
    const r = await addItemName(product.inventoryId, newName)
    setBusy(false)
    if (r.error) return setError(r.error)
    onNames(names => [...names, r.data].sort((a, b) => a.name.localeCompare(b.name)))
    setNewName('') // stays open for the next name
  }

  async function saveRename(e) {
    e?.preventDefault()
    const id = editingId
    setBusy(true)
    setError('')
    const r = await renameItemName(id, editText)
    setBusy(false)
    if (r.error) return setError(r.error)
    onNames(names => names.map(n => (n.id === id ? { ...n, name: r.name } : n)))
    setEditingId(null)
  }

  async function remove(id) {
    setBusy(true)
    setError('')
    const r = await deleteItemName(id)
    setBusy(false)
    if (r.error) return setError(r.error)
    onNames(names => names.filter(n => n.id !== id))
  }

  return (
    <li className="flex flex-col gap-2.5 md:block md:py-3.5">
      <p className="section-title break-words md:row-title md:text-neutral-950 dark:md:text-neutral-50">{product.realName}</p>

      {/* Phone: one row per name. Computer: the names side by side. */}
      <div className="list-card md:flex-row md:flex-wrap md:items-center md:gap-2 md:mt-2 md:p-0 md:border-0 md:divide-y-0 md:bg-transparent dark:md:bg-transparent">
        {product.names.length === 0 && !adding && (
          <span className="row-sub hidden md:inline">No other names yet</span>
        )}
        {product.names.map(n => (
          editingId === n.id ? (
            <form key={n.id} onSubmit={saveRename} className="flex flex-wrap items-center gap-2 w-full py-3 md:w-auto md:py-0">
              <input
                autoFocus
                value={editText}
                maxLength={ITEM_NAME_MAX}
                onChange={(e) => setEditText(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Escape') setEditingId(null) }}
                aria-label="Name"
                className="field field-sm w-full md:w-64"
              />
              <button type="submit" disabled={busy} className="btn btn-primary btn-sm h-11">Save</button>
              <button type="button" onClick={() => setEditingId(null)} className="btn btn-ghost btn-sm h-11">Cancel</button>
              <button type="button" onClick={() => remove(n.id)} disabled={busy} className="btn btn-danger btn-sm h-11 ml-auto md:hidden">Remove</button>
            </form>
          ) : (
            <span key={n.id} className="flex items-center md:h-11 md:rounded-full md:!border md:!border-neutral-200 dark:md:!border-neutral-800">
              <button
                type="button"
                title="Rename"
                onClick={() => { setEditingId(n.id); setEditText(n.name); setError('') }}
                className="flex-1 min-w-0 min-h-[64px] py-2.5 flex flex-col justify-center gap-px text-left md:min-h-0 md:h-11 md:py-0 md:pl-4 md:pr-1 md:rounded-l-full md:hover:underline underline-offset-[3px]"
              >
                <span className="row-title md:text-base">{n.name}</span>
                <span className="row-sub md:hidden">Tap to rename or remove</span>
              </button>
              <button
                type="button"
                title="Remove this name"
                aria-label={`Remove ${n.name}`}
                onClick={() => remove(n.id)}
                disabled={busy}
                className="w-11 h-11 hidden md:inline-grid place-items-center rounded-r-full muted hover:text-red-700 dark:hover:text-red-400 disabled:opacity-50"
              >
                <X size={18} />
              </button>
            </span>
          )
        ))}

        {adding ? (
          <form onSubmit={add} className="flex flex-wrap items-center gap-2 w-full py-3 md:w-auto md:py-0">
            <input
              autoFocus
              value={newName}
              maxLength={ITEM_NAME_MAX}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Escape') { setAdding(false); setNewName('') } }}
              placeholder="New name"
              aria-label="New name"
              className="field field-sm w-full md:w-64"
            />
            <button type="submit" disabled={busy || !newName.trim()} className="btn btn-primary btn-sm h-11">Save</button>
            <button type="button" onClick={() => { setAdding(false); setNewName(''); setError('') }} className="btn btn-ghost btn-sm h-11">Done</button>
          </form>
        ) : (
          <button type="button" onClick={() => { setAdding(true); setError('') }} className="min-h-[60px] text-left text-[17px] font-semibold md:min-h-[44px] md:px-1 md:text-base md:underline underline-offset-[3px]">
            Add a name
          </button>
        )}
      </div>

      {error && <p className="status-bad text-[15px] md:mt-2">{error}</p>}
    </li>
  )
}

function BulkAddModal({ companies, onClose, onDone }) {
  const [companyId, setCompanyId] = useState('')
  const [baseName, setBaseName] = useState('')
  const [addSize, setAddSize] = useState(false)
  const [addThickness, setAddThickness] = useState(true)
  const [loaded, setLoaded] = useState({ companyId: null, products: [], error: null })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!companyId) return
    let live = true
    getItemNameProducts({ companyId, pageSize: 2000 }).then(r => {
      if (live) setLoaded({ companyId, products: r.products || [], error: r.error || null })
    })
    return () => { live = false }
  }, [companyId])

  const loading = !!companyId && loaded.companyId !== companyId
  const products = useMemo(
    () => (loaded.companyId === companyId ? loaded.products : []),
    [loaded, companyId]
  )

  const preview = useMemo(() => {
    const base = baseName.trim().replace(/\s+/g, ' ')
    if (!base) return []
    return products.map(p => {
      const name = [base, addSize && p.measurement, addThickness && p.thickness].filter(Boolean).join(' ')
      const skip = p.names.some(n => sameName(n.name, name)) ? 'already added'
        : sameName(name, p.realName) ? 'same as real name'
        : name.length > ITEM_NAME_MAX ? 'too long'
        : null
      return { product: p, name, skip }
    })
  }, [products, baseName, addSize, addThickness])

  const toAdd = preview.filter(r => !r.skip)

  async function save() {
    setSaving(true)
    setError('')
    const r = await bulkAddItemNames(toAdd.map(x => ({ inventoryId: x.product.inventoryId, name: x.name })))
    setSaving(false)
    if (r.error) return setError(r.error)
    onDone()
  }

  return (
    <SheetModal
      title="Bulk add names"
      sub="One name for every item of a company"
      onClose={onClose}
      busy={saving}
      footer={(
        <>
          <button type="button" onClick={onClose} className="btn btn-secondary hidden md:inline-flex">Cancel</button>
          <button type="button" onClick={save} disabled={saving || toAdd.length === 0} className="btn btn-primary btn-lg md:h-12 md:text-base">
            {saving ? 'Adding…' : toAdd.length === 0 ? 'Add names' : `Add ${toAdd.length} name${toAdd.length === 1 ? '' : 's'}`}
          </button>
        </>
      )}
    >
        <div>
          <p className="field-label">Company</p>
          {companies.length <= MAX_CHIPS ? (
            <div className="chips">
              {companies.map(c => (
                <button key={c.id} type="button" onClick={() => setCompanyId(c.id)} aria-pressed={c.id === companyId} className="chip">{c.name} <span className="font-normal">{c.product_type}</span></button>
              ))}
            </div>
          ) : (
            <SearchableSelect
              value={companyId}
              onChange={(id) => setCompanyId(id || '')}
              options={companies.map(c => ({ value: c.id, label: `${c.name} (${c.product_type})` }))}
              placeholder="Choose a company"
              searchInPanel
            />
          )}
        </div>
        <div>
          <label htmlFor="bulk-name" className="field-label">Name</label>
          <input id="bulk-name" value={baseName} onChange={(e) => setBaseName(e.target.value)} maxLength={ITEM_NAME_MAX} className="field" />
        </div>
        <ToggleCard title="Add thickness to the name" checked={addThickness} onChange={(e) => setAddThickness(e.target.checked)} className="shrink-0" />
        <ToggleCard title="Add size to the name" checked={addSize} onChange={(e) => setAddSize(e.target.checked)} className="shrink-0" />

        {companyId && (
          <div>
            <p className="section-title mb-2">
              {loading ? 'Loading items…'
                : loaded.error ? loaded.error
                : !baseName.trim() ? `${products.length} items. Type a name to see them.`
                : `${toAdd.length} to add${preview.length - toAdd.length ? `, ${preview.length - toAdd.length} skipped` : ''}`}
            </p>
            {preview.length > 0 && (
              <ul className="card rounded-xl px-3 max-h-64 overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800 text-[15px]">
                {preview.map(r => (
                  <li key={r.product.key} className={`py-2 ${r.skip ? 'muted' : ''}`}>
                    <span className="block truncate">{r.product.realName}</span>
                    <span className="block truncate font-semibold">
                      → {r.name}{r.skip && <span className="font-normal"> ({r.skip})</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {error && <p className="status-bad">{error}</p>}
    </SheetModal>
  )
}
