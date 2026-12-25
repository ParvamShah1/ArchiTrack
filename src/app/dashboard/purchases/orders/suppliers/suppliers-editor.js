'use client'

import { useMemo, useState } from 'react'
import { ChevronDown, ChevronUp, Check } from 'lucide-react'
import { setProductTypeSupplier, setCompanySupplier } from '@/app/actions/purchase-orders'

export default function SuppliersEditor({ productTypes, companies, creditors }) {
  const [typeSupplier, setTypeSupplier] = useState(() => Object.fromEntries(productTypes.map(t => [t.id, t.supplierId || ''])))
  const [companySupplier, setCompanySupplierState] = useState(() => Object.fromEntries(companies.map(c => [c.id, c.supplierId || ''])))
  const [open, setOpen] = useState({})
  const [saved, setSaved] = useState(null)
  const [error, setError] = useState('')

  const companiesByType = useMemo(() => {
    const m = {}
    for (const c of companies) (m[c.productType.toLowerCase()] ||= []).push(c)
    return m
  }, [companies])
  const nameOf = (id) => creditors.find(c => c.id === id)?.name

  function flash(key) {
    setSaved(key)
    setTimeout(() => setSaved(s => (s === key ? null : s)), 1500)
  }

  async function changeType(id, creditorId) {
    const prev = typeSupplier[id]
    setTypeSupplier(s => ({ ...s, [id]: creditorId }))
    setError('')
    const r = await setProductTypeSupplier(id, creditorId || null)
    if (r.error) { setTypeSupplier(s => ({ ...s, [id]: prev })); return setError(r.error) }
    flash(`t:${id}`)
  }

  async function changeCompany(id, creditorId) {
    const prev = companySupplier[id]
    setCompanySupplierState(s => ({ ...s, [id]: creditorId }))
    setError('')
    const r = await setCompanySupplier(id, creditorId || null)
    if (r.error) { setCompanySupplierState(s => ({ ...s, [id]: prev })); return setError(r.error) }
    flash(`c:${id}`)
  }

  if (creditors.length === 0) {
    return <p className="muted">Add your suppliers in Creditors first, then come back here.</p>
  }

  return (
    <div className="flex flex-col gap-3">
      {error && <p className="status-bad" role="alert">{error}</p>}
      {productTypes.map(t => {
        const list = companiesByType[t.name.toLowerCase()] || []
        const overrides = list.filter(c => companySupplier[c.id]).length
        const typeName = nameOf(typeSupplier[t.id])
        return (
          <div key={t.id} className="card">
            <div className="p-4 flex flex-col md:flex-row md:items-center gap-2.5 md:gap-4">
              <div className="flex-1 min-w-0 flex flex-col gap-px">
                <span className="row-title">{t.name}</span>
                <span className="row-sub tabular-nums">
                  {list.length} compan{list.length === 1 ? 'y' : 'ies'}
                  {overrides > 0 && `, ${overrides} from a different supplier`}
                </span>
              </div>
              <div className="flex items-center gap-2 md:w-80">
                <select value={typeSupplier[t.id]} onChange={(e) => changeType(t.id, e.target.value)} className="field" aria-label={`Supplier for ${t.name}`}>
                  <option value="">No supplier</option>
                  {creditors.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <span className="w-5 shrink-0 status-ok" aria-live="polite">{saved === `t:${t.id}` && <Check size={20} aria-label="Saved" />}</span>
              </div>
            </div>
            {list.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setOpen(o => ({ ...o, [t.id]: !o[t.id] }))}
                  aria-expanded={!!open[t.id]}
                  className={`w-full px-4 min-h-[48px] flex items-center gap-2 text-left border-t border-neutral-100 dark:border-neutral-800 muted hover:bg-neutral-50 dark:hover:bg-white/5 ${open[t.id] ? '' : 'rounded-b-2xl'}`}
                >
                  {open[t.id] ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                  A company comes from someone else?
                </button>
                {open[t.id] && (
                  <ul className="px-4 divide-y divide-neutral-100 dark:divide-neutral-800 border-t border-neutral-100 dark:border-neutral-800">
                    {list.map(c => (
                      <li key={c.id} className="py-3 flex flex-col md:flex-row md:items-center gap-2 md:gap-4">
                        <span className="flex-1 font-semibold">{c.name}</span>
                        <div className="flex items-center gap-2 md:w-80">
                          <select value={companySupplier[c.id]} onChange={(e) => changeCompany(c.id, e.target.value)} className="field" aria-label={`Supplier for ${c.name}`}>
                            <option value="">{typeName ? `Same as ${t.name} (${typeName})` : `Same as ${t.name}`}</option>
                            {creditors.map(cr => <option key={cr.id} value={cr.id}>{cr.name}</option>)}
                          </select>
                          <span className="w-5 shrink-0 status-ok" aria-live="polite">{saved === `c:${c.id}` && <Check size={20} aria-label="Saved" />}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
        )
      })}
    </div>
  )
}
