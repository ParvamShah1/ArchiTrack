'use client'

import { useEffect, useMemo, useState } from 'react'
import { Search, Layers, X, Check } from 'lucide-react'
import Modal from '@/classic/components/modal'
import { useDebounce } from '@/lib/hooks/use-debounce'
import { parseStockLevel, stockStatus, formatQty } from '@/lib/stock-levels'
import { getStockLevelProducts, setStockLevel, bulkSetStockLevels } from '@/app/actions/stock-levels'
import StockStatusBadge from '@/classic/components/stock-alerts/stock-status-badge'

const PAGE_SIZE = 50
const inputClass =
  'w-full px-3 py-2.5 text-base border border-neutral-300 dark:border-neutral-700 rounded-xl bg-white dark:bg-neutral-900 focus:outline-none focus:ring-2 focus:ring-brand'

export default function StockLevelsManager({ companies }) {
  const [search, setSearch] = useState('')
  const [companyId, setCompanyId] = useState('')
  const [onlyTracked, setOnlyTracked] = useState(false)
  const [reload, setReload] = useState(0)
  const [bulkOpen, setBulkOpen] = useState(false)
  const debounced = useDebounce(search.trim(), 300)

  const query = JSON.stringify({ s: debounced, c: companyId, o: onlyTracked, r: reload })
  const [result, setResult] = useState({ query: null, products: [], total: 0, page: 1, error: null })
  const [loadingMore, setLoadingMore] = useState(false)

  useEffect(() => {
    let live = true
    getStockLevelProducts({ search: debounced, companyId: companyId || null, onlyTracked, page: 1, pageSize: PAGE_SIZE })
      .then(r => {
        if (live) setResult({ query, products: r.products || [], total: r.total || 0, page: 1, error: r.error || null })
      })
    return () => { live = false }
  }, [query, debounced, companyId, onlyTracked])

  const loading = result.query !== query

  async function loadMore() {
    setLoadingMore(true)
    const next = result.page + 1
    const r = await getStockLevelProducts({ search: debounced, companyId: companyId || null, onlyTracked, page: next, pageSize: PAGE_SIZE })
    setLoadingMore(false)
    if (r.error) return setResult(prev => ({ ...prev, error: r.error }))
    setResult(prev => ({ ...prev, products: [...prev.products, ...(r.products || [])], page: next }))
  }

  function setLevel(key, lowLevel) {
    setResult(prev => ({ ...prev, products: prev.products.map(p => (p.key === key ? { ...p, lowLevel } : p)) }))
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
            placeholder="Search item…"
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
          <input type="checkbox" checked={onlyTracked} onChange={(e) => setOnlyTracked(e.target.checked)} className="w-4 h-4" />
          Only items with a level
        </label>
        <button
          type="button"
          onClick={() => setBulkOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-xl bg-brand text-brand-contrast font-medium hover:bg-brand-dark transition-colors whitespace-nowrap"
        >
          <Layers size={18} /> Set in bulk
        </button>
      </div>

      {result.error && <p className="text-sm text-red-600 dark:text-red-400">{result.error}</p>}

      {/* List */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3 border-b border-neutral-200 dark:border-neutral-800 text-sm text-neutral-500 flex justify-between gap-4">
          <span>{loading ? 'Loading…' : `${result.total} item${result.total === 1 ? '' : 's'}`}</span>
          <span className="hidden sm:inline">Low-stock level</span>
        </div>
        {!loading && result.products.length === 0 ? (
          <p className="px-5 py-12 text-center text-neutral-500">
            {debounced || companyId || onlyTracked ? 'No items match' : 'No stock items yet'}
          </p>
        ) : (
          <ul className={`divide-y divide-neutral-200 dark:divide-neutral-800 ${loading ? 'opacity-50' : ''}`}>
            {result.products.map(p => (
              <LevelRow key={`${p.key}:${reload}`} product={p} onSaved={(lvl) => setLevel(p.key, lvl)} />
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
        <BulkLevelModal
          companies={companies}
          onClose={() => setBulkOpen(false)}
          onDone={() => { setBulkOpen(false); setReload(r => r + 1) }}
        />
      )}
    </div>
  )
}

function LevelRow({ product, onSaved }) {
  const saved = product.lowLevel == null ? '' : String(product.lowLevel)
  const [text, setText] = useState(saved)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')
  const status = stockStatus(product.quantity, product.lowLevel)

  async function save() {
    const clean = text.trim()
    if (clean === saved) return
    if (parseStockLevel(clean) === undefined) return setError('Enter a number above 0, or leave empty')
    setBusy(true)
    setError('')
    const r = await setStockLevel(product.inventoryId, clean)
    setBusy(false)
    if (r.error) return setError(r.error)
    onSaved(r.level)
    setText(r.level == null ? '' : String(r.level))
    setDone(true)
    setTimeout(() => setDone(false), 1500)
  }

  return (
    <li className="px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
      <div className="min-w-0 flex-1">
        <p className="font-medium text-neutral-900 dark:text-neutral-100">{product.realName}</p>
        <p className="text-sm text-neutral-500 mt-0.5 flex items-center gap-2 flex-wrap">
          In stock: <span className="font-medium text-neutral-700 dark:text-neutral-300">{formatQty(product.quantity)}</span>
          {status && <StockStatusBadge status={status} />}
        </p>
        {error && <p className="mt-1 text-sm text-red-600 dark:text-red-400">{error}</p>}
      </div>
      <form
        onSubmit={(e) => { e.preventDefault(); save() }}
        className="flex items-center gap-2 sm:w-44"
      >
        <input
          inputMode="decimal"
          value={text}
          onChange={(e) => { setText(e.target.value); setError('') }}
          onBlur={save}
          disabled={busy}
          placeholder="No level"
          aria-label={`Low-stock level for ${product.realName}`}
          className={`${inputClass} text-right`}
        />
        <span className="w-5 shrink-0 text-green-600">{done && <Check size={18} />}</span>
      </form>
    </li>
  )
}

function BulkLevelModal({ companies, onClose, onDone }) {
  const [companyId, setCompanyId] = useState('')
  const [size, setSize] = useState('')
  const [thickness, setThickness] = useState('')
  const [grade, setGrade] = useState('')
  const [levelText, setLevelText] = useState('')
  const [loaded, setLoaded] = useState({ companyId: null, products: [], error: null })
  const [saving, setSaving] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!companyId) return
    let live = true
    getStockLevelProducts({ companyId, pageSize: 2000 }).then(r => {
      if (live) setLoaded({ companyId, products: r.products || [], error: r.error || null })
    })
    return () => { live = false }
  }, [companyId])

  const loading = !!companyId && loaded.companyId !== companyId
  const products = useMemo(
    () => (loaded.companyId === companyId ? loaded.products : []),
    [loaded, companyId]
  )
  const options = useMemo(() => {
    const uniq = (f) => [...new Set(products.map(p => p[f]).filter(Boolean))]
    return { sizes: uniq('measurement'), thicknesses: uniq('thickness'), grades: uniq('grade') }
  }, [products])

  const picked = products.filter(p =>
    (!size || p.measurement === size) && (!thickness || p.thickness === thickness) && (!grade || p.grade === grade)
  )
  const level = parseStockLevel(levelText)
  const tracked = picked.filter(p => p.lowLevel != null).length

  function changeCompany(id) {
    setCompanyId(id)
    setSize('')
    setThickness('')
    setGrade('')
  }

  async function run(clear) {
    setSaving(clear ? 'clear' : 'set')
    setError('')
    const r = await bulkSetStockLevels(picked.map(p => p.inventoryId), clear ? '' : levelText)
    setSaving(null)
    if (r.error) return setError(r.error)
    onDone()
  }

  const n = picked.length
  const items = (k) => `${k} item${k === 1 ? '' : 's'}`

  return (
    <Modal onClose={onClose} panelClassName="bg-white dark:bg-neutral-900 rounded-2xl p-5 sm:p-6 w-full max-w-lg max-h-[90dvh] overflow-y-auto">
      <div className="flex items-start justify-between gap-4 mb-4">
        <div>
          <h2 className="text-lg font-semibold text-neutral-900 dark:text-white">Set levels in bulk</h2>
          <p className="text-sm text-neutral-500 mt-0.5">One low-stock level for every item of a company, or just some sizes.</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="w-11 h-11 -mr-2 -mt-2 inline-flex items-center justify-center rounded-lg hover:bg-neutral-100 dark:hover:bg-white/5">
          <X size={20} />
        </button>
      </div>

      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1">Company</label>
          <select value={companyId} onChange={(e) => changeCompany(e.target.value)} className={inputClass}>
            <option value="">Choose a company…</option>
            {companies.map(c => (
              <option key={c.id} value={c.id}>{c.name} ({c.product_type})</option>
            ))}
          </select>
        </div>

        {companyId && !loading && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {options.sizes.length > 1 && (
              <Filter label="Size" value={size} onChange={setSize} values={options.sizes} />
            )}
            {options.grades.length > 1 && (
              <Filter label="Grade" value={grade} onChange={setGrade} values={options.grades} />
            )}
            {options.thicknesses.length > 1 && (
              <Filter label="Thickness" value={thickness} onChange={setThickness} values={options.thicknesses} />
            )}
          </div>
        )}

        <div>
          <label className="block text-sm font-medium mb-1">Low-stock level</label>
          <input inputMode="decimal" value={levelText} onChange={(e) => setLevelText(e.target.value)} placeholder="e.g. 20" className={inputClass} />
          {levelText.trim() && level === undefined && (
            <p className="mt-1 text-sm text-red-600 dark:text-red-400">Enter a number above 0</p>
          )}
        </div>

        {companyId && (
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800">
            <div className="px-3 py-2 border-b border-neutral-200 dark:border-neutral-800 text-sm text-neutral-500">
              {loading ? 'Loading items…'
                : loaded.error ? loaded.error
                : `${items(n)}${tracked ? ` · ${tracked} already have a level (will be replaced)` : ''}`}
            </div>
            {n > 0 && (
              <ul className="max-h-56 overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800 text-sm">
                {picked.map(p => (
                  <li key={p.key} className="px-3 py-2 flex justify-between gap-3">
                    <span className="truncate">{p.realName}</span>
                    <span className="shrink-0 text-neutral-500">
                      {formatQty(p.quantity)}
                      {p.lowLevel != null && ` / ${formatQty(p.lowLevel)}`}
                      {level > 0 && <span className="text-neutral-900 dark:text-neutral-100 font-medium"> → {formatQty(level)}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

        <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => run(true)}
            disabled={!!saving || tracked === 0}
            className="px-4 min-h-[44px] rounded-xl text-red-600 dark:text-red-400 font-medium hover:bg-red-50 dark:hover:bg-red-500/10 disabled:opacity-40"
          >
            {saving === 'clear' ? 'Removing…' : `Remove levels (${tracked})`}
          </button>
          <div className="flex flex-col-reverse sm:flex-row gap-2">
            <button type="button" onClick={onClose} className="px-5 min-h-[44px] rounded-xl border border-neutral-300 dark:border-neutral-700 font-medium">Cancel</button>
            <button
              type="button"
              onClick={() => run(false)}
              disabled={!!saving || n === 0 || !(level > 0)}
              className="px-5 min-h-[44px] rounded-xl bg-brand text-brand-contrast font-medium disabled:opacity-50"
            >
              {saving === 'set' ? 'Saving…' : `Set level for ${items(n)}`}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  )
}

function Filter({ label, value, onChange, values }) {
  return (
    <div>
      <label className="block text-sm font-medium mb-1">{label}</label>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={inputClass}>
        <option value="">All</option>
        {values.map(v => <option key={v} value={v}>{v}</option>)}
      </select>
    </div>
  )
}
