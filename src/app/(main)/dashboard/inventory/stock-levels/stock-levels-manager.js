'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Search, Check, Plus } from 'lucide-react'
import ScreenHeader from '@/components/ui/screen-header'
import CompanyChips from '../company-chips'
import SheetModal from '../sheet-modal'
import ToggleCard from '../toggle-card'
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
      {/* On a computer it is a top tab, so no back arrow */}
      <div className="md:[&_header>a]:hidden">
        <ScreenHeader search back="/dashboard/inventory" backLabel="Back to stock" title="Stock levels">
          <button type="button" onClick={() => setBulkOpen(true)} aria-label="Set levels in bulk" className="btn btn-primary h-[46px] max-md:h-[44px] gap-[5px] pl-[11px] pr-[15px]">
            <Plus size={20} /> Bulk
          </button>
        </ScreenHeader>
        <p className="muted leading-[1.35] max-w-2xl">
          An item shows in Low stock when it falls to its level.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-3">
        <label className="search md:flex-1">
          <Search size={21} strokeWidth={1.8} />
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search item" aria-label="Search item" />
        </label>
        <select value={companyId} onChange={(e) => setCompanyId(e.target.value)} aria-label="Company" className="field field-sm h-[52px] max-md:h-[44px] md:w-64">
          <option value="">All companies</option>
          {companies.map(c => (
            <option key={c.id} value={c.id}>{c.name} ({c.product_type})</option>
          ))}
        </select>
      </div>
      <ToggleCard title="Only items with a level" checked={onlyTracked} onChange={(e) => setOnlyTracked(e.target.checked)} className="md:max-w-sm" />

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
  const [open, setOpen] = useState(false) // phone: the row was tapped to change its level
  const input = useRef(null)
  const [error, setError] = useState('')
  const status = stockStatus(product.quantity, product.lowLevel)

  async function save() {
    const clean = text.trim()
    if (clean === saved) return setOpen(false)
    if (parseStockLevel(clean) === undefined) return setError('Enter a number above 0, or leave empty')
    setBusy(true)
    setError('')
    const r = await setStockLevel(product.inventoryId, clean)
    setBusy(false)
    if (r.error) return setError(r.error)
    onSaved(r.level)
    setText(r.level == null ? '' : String(r.level))
    setOpen(false)
    setDone(true)
    setTimeout(() => setDone(false), 1500)
  }

  return (
    <li>
      {/* Phone: the level as a figure; tap to change it */}
      {!open && (
        <button
          type="button"
          onClick={() => { flushSync(() => setOpen(true)); input.current?.focus() }}
          className="row w-full text-left md:hidden"
        >
          <span className="flex-1 min-w-0 flex flex-col gap-px">
            <span className="row-title">{product.realName}</span>
            <span className="row-sub tabular-nums flex items-center gap-2 flex-wrap">
              {formatQty(product.quantity)} in stock
              {status && <StockStatusBadge status={status} />}
            </span>
          </span>
          <span className="shrink-0 flex flex-col items-end text-right">
            <span className="row-value">{product.lowLevel == null ? '—' : formatQty(product.lowLevel)}</span>
            {done ? <span className="text-[15px] max-md:text-[13px] status-ok">saved</span> : <span className="row-sub font-semibold">level</span>}
          </span>
        </button>
      )}
      <div className={`row ${open ? '' : 'hidden md:flex'}`}>
      <div className="min-w-0 flex-1 flex flex-col gap-px">
        <span className="row-title">{product.realName}</span>
        <span className="row-sub tabular-nums flex items-center gap-2 flex-wrap">
          {formatQty(product.quantity)} in stock
          {status && <StockStatusBadge status={status} />}
        </span>
        {error && <span className="status-bad text-[15px] max-md:text-[13px]">{error}</span>}
      </div>
      <form
        onSubmit={(e) => { e.preventDefault(); save() }}
        className="shrink-0 flex items-center gap-1.5"
      >
        <input
          ref={input}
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
      </div>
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
    <SheetModal
      title="Set levels in bulk"
      onClose={onClose}
      busy={!!saving}
      footer={(
        <>
          <button type="button" onClick={onClose} className="btn btn-secondary hidden md:inline-flex">Cancel</button>
          <button type="button" onClick={() => run(false)} disabled={!!saving || n === 0 || !(level > 0)} className="btn btn-primary btn-lg md:h-12 md:text-base">
            {saving === 'set' ? 'Saving…' : n === 0 ? 'Set levels' : `Set level for ${items(n)}`}
          </button>
        </>
      )}
    >
        <CompanyChips
          companies={companies.map(c => ({ id: c.id, name: c.name, hint: c.product_type }))}
          value={companyId}
          onChange={changeCompany}
          labelClassName="field-label !mb-2.5"
        />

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
            <p className="status-bad text-[15px] max-md:text-[13px] mt-1">Enter a number above 0</p>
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
              <ul className="card rounded-xl px-3 max-h-56 overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800 text-[15px] max-md:text-[13px]">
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

        {tracked > 0 && (
          <button type="button" onClick={() => run(true)} disabled={!!saving} className="btn btn-danger h-[50px] max-md:h-[44px] shrink-0">
            {saving === 'clear' ? 'Removing…' : `Remove the level from ${items(tracked)}`}
          </button>
        )}
    </SheetModal>
  )
}

// One-of-few choice inside the bulk dialog: "All" plus each value
function Filter({ label, value, onChange, values }) {
  return (
    <div>
      <p className="field-label">{label}</p>
      <div className="chips">
        <button type="button" onClick={() => onChange('')} aria-pressed={!value} className="chip">All</button>
        {values.map(v => (
          <button key={v} type="button" onClick={() => onChange(v)} aria-pressed={value === v} className="chip">{v}</button>
        ))}
      </div>
    </div>
  )
}
