'use client'

import { useMemo, useState } from 'react'
import { ChevronDown, ChevronUp, Check } from 'lucide-react'
import { setProductTypeSupplier, setCompanySupplier } from '@/app/actions/purchase-orders'

const selectClass =
  'w-full px-3 py-2.5 text-base sm:text-sm border border-neutral-300 dark:border-neutral-700 rounded-xl bg-white dark:bg-neutral-900 focus:outline-none focus:ring-2 focus:ring-brand'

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
    return <p className="text-neutral-600 dark:text-neutral-400">Add your suppliers in Creditors first, then come back here.</p>
  }

  return (
    <div className="space-y-3">
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      {productTypes.map(t => {
        const list = companiesByType[t.name.toLowerCase()] || []
        const overrides = list.filter(c => companySupplier[c.id]).length
        const typeName = nameOf(typeSupplier[t.id])
        return (
          <div key={t.id} className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl">
            <div className="px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-neutral-900 dark:text-neutral-100">{t.name}</p>
                <p className="text-xs text-neutral-500">
                  {list.length} compan{list.length === 1 ? 'y' : 'ies'}
                  {overrides > 0 && ` · ${overrides} from a different supplier`}
                </p>
              </div>
              <div className="flex items-center gap-2 sm:w-72">
                <select value={typeSupplier[t.id]} onChange={(e) => changeType(t.id, e.target.value)} className={selectClass} aria-label={`Supplier for ${t.name}`}>
                  <option value="">No supplier</option>
                  {creditors.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <span className="w-5 shrink-0 text-green-600">{saved === `t:${t.id}` && <Check size={18} />}</span>
              </div>
            </div>
            {list.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setOpen(o => ({ ...o, [t.id]: !o[t.id] }))}
                  className="w-full px-4 sm:px-5 min-h-[44px] flex items-center gap-2 border-t border-neutral-200 dark:border-neutral-800 text-sm text-neutral-600 dark:text-neutral-400 hover:bg-neutral-50 dark:hover:bg-white/5"
                >
                  {open[t.id] ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  A company comes from someone else?
                </button>
                {open[t.id] && (
                  <ul className="divide-y divide-neutral-200 dark:divide-neutral-800 border-t border-neutral-200 dark:border-neutral-800">
                    {list.map(c => (
                      <li key={c.id} className="px-4 sm:px-5 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2">
                        <span className="flex-1 text-sm text-neutral-800 dark:text-neutral-200">{c.name}</span>
                        <div className="flex items-center gap-2 sm:w-72">
                          <select value={companySupplier[c.id]} onChange={(e) => changeCompany(c.id, e.target.value)} className={selectClass} aria-label={`Supplier for ${c.name}`}>
                            <option value="">{typeName ? `Same as ${t.name} (${typeName})` : `Same as ${t.name}`}</option>
                            {creditors.map(cr => <option key={cr.id} value={cr.id}>{cr.name}</option>)}
                          </select>
                          <span className="w-5 shrink-0 text-green-600">{saved === `c:${c.id}` && <Check size={18} />}</span>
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
