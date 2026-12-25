'use client'

import { useEffect, useMemo, useState } from 'react'
import { Search, X, Check } from 'lucide-react'
import Modal from '@/components/modal'
import { useDebounce } from '@/lib/hooks/use-debounce'
import { parseStockLevel, stockStatus, formatQty } from '@/lib/stock-levels'
import { getStockLevelProducts, setStockLevel, bulkSetStockLevels } from '@/app/actions/stock-levels'
import StockStatusBadge from '@/components/stock-alerts/stock-status-badge'

const PAGE_SIZE = 50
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
    <div className="flex flex-col gap-4">
      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-3">
        <label className="search flex-1">
          <Search size={20} />
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search item" aria-label="Search item" />
        </label>
        <select value={companyId} onChange={(e) => setCompanyId(e.target.value)} aria-label="Company" className="field field-sm h-[52px] md:w-64">
          <option value="">All companies</option>
          {companies.map(c => (
            <option key={c.id} value={c.id}>{c.name} ({c.product_type})</option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setOnlyTracked(v => !v)} aria-pressed={onlyTracked} className="chip">
          Only items with a level
        </button>
        <button type="button" onClick={() => setBulkOpen(true)} className="btn btn-secondary ml-auto">
          Set in bulk
        </button>
      </div>

      {result.error && <p className="status-bad">{result.error}</p>}

      {/* List */}
      <div>
        <p className="section-title mb-2.5 flex justify-between gap-4">
          <span className="tabular-nums">{loading ? 'Loading…' : `${result.total} item${result.total === 1 ? '' : 's'}`}</span>
          <span className="hidden md:inline">Low-stock level</span>
        </p>
        {!loading && result.products.length === 0 ? (
          <p className="muted py-6">
            {debounced || companyId || onlyTracked ? 'No items match.' : 'No stock items yet.'}
          </p>
        ) : (
          <ul className={`list-card ${loading ? 'opacity-50' : ''}`}>
            {result.products.map(p => (
              <LevelRow key={`${p.key}:${reload}`} product={p} onSaved={(lvl) => setLevel(p.key, lvl)} />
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
    <li className="row">
      <div className="min-w-0 flex-1 flex flex-col gap-px">
        <span className="row-title">{product.realName}</span>
        <span className="row-sub tabular-nums flex items-center gap-2 flex-wrap">
          {formatQty(product.quantity)} in stock
          {status && <StockStatusBadge status={status} />}
        </span>
        {error && <span className="status-bad text-[15px]">{error}</span>}
      </div>
      <form
        onSubmit={(e) => { e.preventDefault(); save() }}
        className="shrink-0 flex items-center gap-1.5"
      >
        <input
          inputMode="decimal"
          value={text}
          onChange={(e) => { setText(e.target.value); setError('') }}
          onBlur={save}
          disabled={busy}
          placeholder="No level"
          aria-label={`Low-stock level for ${product.realName}`}
          className="field field-sm w-24 md:w-32 text-right tabular-nums"
        />
        <span className="w-5 shrink-0 status-ok">{done && <Check size={18} />}</span>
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
    <Modal onClose={onClose} panelClassName="bg-white dark:bg-neutral-900 rounded-2xl p-5 md:p-6 w-full max-w-lg max-h-[90dvh] overflow-y-auto">
      <div className="flex items-start justify-between gap-4 mb-4">
        <div>
          <h2 className="text-xl font-semibold">Set levels in bulk</h2>
          <p className="muted text-[15px]">One low-stock level for every item of a company, or only some sizes.</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="btn-icon-plain -mr-2 -mt-1">
          <X size={22} />
        </button>
      </div>

      <div className="flex flex-col gap-4">
        <div>
          <label htmlFor="bulk-level-company" className="field-label">Company</label>
          <select id="bulk-level-company" value={companyId} onChange={(e) => changeCompany(e.target.value)} className="field">
            <option value="">Choose a company</option>
            {companies.map(c => (
              <option key={c.id} value={c.id}>{c.name} ({c.product_type})</option>
            ))}
          </select>
        </div>

        {companyId && !loading && (
          <>
            {options.sizes.length > 1 && (
              <Filter label="Size" value={size} onChange={setSize} values={options.sizes} />
            )}
            {options.grades.length > 1 && (
              <Filter label="Grade" value={grade} onChange={setGrade} values={options.grades} />
            )}
            {options.thicknesses.length > 1 && (
              <Filter label="Thickness" value={thickness} onChange={setThickness} values={options.thicknesses} />
            )}
          </>
        )}

        <div>
          <label htmlFor="bulk-level" className="field-label">Low-stock level</label>
          <input id="bulk-level" inputMode="decimal" value={levelText} onChange={(e) => setLevelText(e.target.value)} className="field tabular-nums" />
          {levelText.trim() && level === undefined && (
            <p className="status-bad text-[15px] mt-1">Enter a number above 0</p>
          )}
        </div>

        {companyId && (
          <div>
            <p className="section-title mb-2">
              {loading ? 'Loading items…'
                : loaded.error ? loaded.error
                : `${items(n)}${tracked ? `, ${tracked} already have a level and will be replaced` : ''}`}
            </p>
            {n > 0 && (
              <ul className="card rounded-xl px-3 max-h-56 overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800 text-[15px]">
                {picked.map(p => (
                  <li key={p.key} className="py-2 flex justify-between gap-3">
                    <span className="truncate">{p.realName}</span>
                    <span className="shrink-0 muted tabular-nums">
                      {formatQty(p.quantity)}
                      {p.lowLevel != null && ` / ${formatQty(p.lowLevel)}`}
                      {level > 0 && <span className="text-neutral-950 dark:text-neutral-50 font-semibold"> → {formatQty(level)}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {error && <p className="status-bad">{error}</p>}

        <div className="flex flex-col gap-2.5 pt-1">
          <button type="button" onClick={() => run(false)} disabled={!!saving || n === 0 || !(level > 0)} className="btn btn-primary">
            {saving === 'set' ? 'Saving…' : `Set level for ${items(n)}`}
          </button>
          <div className="flex flex-col-reverse sm:flex-row gap-2.5">
            <button type="button" onClick={() => run(true)} disabled={!!saving || tracked === 0} className="btn btn-danger flex-1">
              {saving === 'clear' ? 'Removing…' : `Remove levels (${tracked})`}
            </button>
            <button type="button" onClick={onClose} className="btn btn-secondary flex-1">Cancel</button>
          </div>
        </div>
      </div>
    </Modal>
  )
}

// One-of-few choice inside the bulk dialog: "All" plus each value
function Filter({ label, value, onChange, values }) {
  return (
    <div>
      <p className="field-label">{label}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => onChange('')} aria-pressed={!value} className="chip">All</button>
        {values.map(v => (
          <button key={v} type="button" onClick={() => onChange(v)} aria-pressed={value === v} className="chip">{v}</button>
        ))}
      </div>
    </div>
  )
}
