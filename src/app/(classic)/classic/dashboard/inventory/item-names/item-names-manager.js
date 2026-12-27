'use client'

import { useEffect, useMemo, useState } from 'react'
import { Plus, X, Search, Layers } from 'lucide-react'
import Modal from '@/classic/components/modal'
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
const inputClass =
  'w-full px-3 py-2.5 text-base border border-neutral-300 dark:border-neutral-700 rounded-xl bg-white dark:bg-neutral-900 focus:outline-none focus:ring-2 focus:ring-brand'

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
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search item or name…"
            className={`${inputClass} pl-10`}
          />
        </div>
        <select value={companyId} onChange={(e) => setCompanyId(e.target.value)} className={`${inputClass} lg:w-64`}>
          <option value="">All companies</option>
          {companies.map(c => (
            <option key={c.id} value={c.id}>{c.name} ({c.product_type})</option>
          ))}
        </select>
        <label className="inline-flex items-center gap-2 min-h-[44px] px-1 text-sm text-neutral-700 dark:text-neutral-300 whitespace-nowrap">
          <input type="checkbox" checked={onlyNamed} onChange={(e) => setOnlyNamed(e.target.checked)} className="w-4 h-4" />
          Only items with names
        </label>
        <button
          type="button"
          onClick={() => setBulkOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-xl bg-brand text-brand-contrast font-medium hover:bg-brand-dark transition-colors whitespace-nowrap"
        >
          <Layers size={18} /> Bulk add
        </button>
      </div>

      {result.error && <p className="text-sm text-red-600 dark:text-red-400">{result.error}</p>}

      {/* List */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3 border-b border-neutral-200 dark:border-neutral-800 text-sm text-neutral-500">
          {loading ? 'Loading…' : `${result.total} item${result.total === 1 ? '' : 's'}`}
        </div>
        {!loading && result.products.length === 0 ? (
          <p className="px-5 py-12 text-center text-neutral-500">
            {debounced || companyId || onlyNamed ? 'No items match' : 'No stock items yet'}
          </p>
        ) : (
          <ul className={`divide-y divide-neutral-200 dark:divide-neutral-800 ${loading ? 'opacity-50' : ''}`}>
            {result.products.map(p => (
              <ProductRow key={p.key} product={p} onNames={(update) => setNames(p.key, update)} />
            ))}
          </ul>
        )}
        {!loading && result.products.length < result.total && (
          <div className="p-4 border-t border-neutral-200 dark:border-neutral-800 text-center">
            <button
              type="button"
              onClick={loadMore}
              disabled={loadingMore}
              className="px-5 min-h-[44px] rounded-xl border border-neutral-300 dark:border-neutral-700 font-medium hover:bg-neutral-100 dark:hover:bg-white/5 disabled:opacity-50"
            >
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
    <li className="px-4 sm:px-5 py-4">
      <p className="font-medium text-neutral-900 dark:text-neutral-100">{product.realName}</p>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        {product.names.length === 0 && !adding && (
          <span className="text-sm text-neutral-500">No other names yet</span>
        )}
        {product.names.map(n => (
          editingId === n.id ? (
            <form key={n.id} onSubmit={saveRename} className="flex items-center gap-2 w-full sm:w-auto">
              <input
                autoFocus
                value={editText}
                maxLength={ITEM_NAME_MAX}
                onChange={(e) => setEditText(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Escape') setEditingId(null) }}
                className={`${inputClass} sm:w-64`}
              />
              <button type="submit" disabled={busy} className="px-4 min-h-[44px] rounded-xl bg-brand text-brand-contrast font-medium disabled:opacity-50">Save</button>
              <button type="button" onClick={() => setEditingId(null)} className="px-3 min-h-[44px] rounded-xl text-neutral-600 dark:text-neutral-400">Cancel</button>
            </form>
          ) : (
            <span key={n.id} className="inline-flex items-center rounded-full bg-neutral-100 dark:bg-white/5 border border-neutral-200 dark:border-neutral-700 text-sm">
              <button
                type="button"
                title="Rename"
                onClick={() => { setEditingId(n.id); setEditText(n.name); setError('') }}
                className="pl-3 pr-1 min-h-[36px] text-neutral-800 dark:text-neutral-200 hover:underline"
              >
                {n.name}
              </button>
              <button
                type="button"
                title="Remove this name"
                aria-label={`Remove ${n.name}`}
                onClick={() => remove(n.id)}
                disabled={busy}
                className="w-9 min-h-[36px] inline-flex items-center justify-center text-neutral-400 hover:text-red-600 disabled:opacity-50"
              >
                <X size={15} />
              </button>
            </span>
          )
        ))}

        {adding ? (
          <form onSubmit={add} className="flex items-center gap-2 w-full sm:w-auto">
            <input
              autoFocus
              value={newName}
              maxLength={ITEM_NAME_MAX}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Escape') { setAdding(false); setNewName('') } }}
              placeholder="New name"
              className={`${inputClass} sm:w-64`}
            />
            <button type="submit" disabled={busy || !newName.trim()} className="px-4 min-h-[44px] rounded-xl bg-brand text-brand-contrast font-medium disabled:opacity-50">Save</button>
            <button type="button" onClick={() => { setAdding(false); setNewName(''); setError('') }} className="px-3 min-h-[44px] rounded-xl text-neutral-600 dark:text-neutral-400">Done</button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => { setAdding(true); setError('') }}
            className="inline-flex items-center gap-1 px-3 min-h-[36px] rounded-full border border-dashed border-neutral-300 dark:border-neutral-700 text-sm text-neutral-600 dark:text-neutral-400 hover:bg-neutral-50 dark:hover:bg-white/5"
          >
            <Plus size={15} /> Add
          </button>
        )}
      </div>

      {error && <p className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p>}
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
    <Modal onClose={onClose} panelClassName="bg-white dark:bg-neutral-900 rounded-2xl p-5 sm:p-6 w-full max-w-lg max-h-[90dvh] overflow-y-auto">
      <div className="flex items-start justify-between gap-4 mb-4">
        <div>
          <h2 className="text-lg font-semibold text-neutral-900 dark:text-white">Bulk add names</h2>
          <p className="text-sm text-neutral-500 mt-0.5">One name for every item of a company, with the size added on.</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="w-11 h-11 -mr-2 -mt-2 inline-flex items-center justify-center rounded-lg hover:bg-neutral-100 dark:hover:bg-white/5">
          <X size={20} />
        </button>
      </div>

      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1">Company</label>
          <select value={companyId} onChange={(e) => setCompanyId(e.target.value)} className={inputClass}>
            <option value="">Choose a company…</option>
            {companies.map(c => (
              <option key={c.id} value={c.id}>{c.name} ({c.product_type})</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Name</label>
          <input value={baseName} onChange={(e) => setBaseName(e.target.value)} maxLength={ITEM_NAME_MAX} placeholder="e.g. Gold BWP" className={inputClass} />
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-1">
          <label className="inline-flex items-center gap-2 min-h-[44px] text-sm">
            <input type="checkbox" checked={addThickness} onChange={(e) => setAddThickness(e.target.checked)} className="w-4 h-4" />
            Add thickness to the name
          </label>
          <label className="inline-flex items-center gap-2 min-h-[44px] text-sm">
            <input type="checkbox" checked={addSize} onChange={(e) => setAddSize(e.target.checked)} className="w-4 h-4" />
            Add size to the name
          </label>
        </div>

        {companyId && (
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800">
            <div className="px-3 py-2 border-b border-neutral-200 dark:border-neutral-800 text-sm text-neutral-500">
              {loading ? 'Loading items…'
                : loaded.error ? loaded.error
                : !baseName.trim() ? `${products.length} items — type a name to preview`
                : `Preview: ${toAdd.length} to add${preview.length - toAdd.length ? `, ${preview.length - toAdd.length} skipped` : ''}`}
            </div>
            {preview.length > 0 && (
              <ul className="max-h-64 overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800 text-sm">
                {preview.map(r => (
                  <li key={r.product.key} className={`px-3 py-2 ${r.skip ? 'text-neutral-400' : ''}`}>
                    <span className="block truncate">{r.product.realName}</span>
                    <span className="block truncate font-medium">
                      → {r.name}{r.skip && <span className="font-normal"> ({r.skip})</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="px-5 min-h-[44px] rounded-xl border border-neutral-300 dark:border-neutral-700 font-medium">Cancel</button>
          <button
            type="button"
            onClick={save}
            disabled={saving || toAdd.length === 0}
            className="px-5 min-h-[44px] rounded-xl bg-brand text-brand-contrast font-medium disabled:opacity-50"
          >
            {saving ? 'Adding…' : `Add ${toAdd.length} name${toAdd.length === 1 ? '' : 's'}`}
          </button>
        </div>
      </div>
    </Modal>
  )
}
