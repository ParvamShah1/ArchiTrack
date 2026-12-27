'use client'

import { useMemo, useState } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import SupplierChoice from '@/components/purchases/supplier-choice'
import { Sheet } from '@/components/purchases/ui'
import { setProductTypeSupplier, setCompanySupplier } from '@/app/actions/purchase-orders'

export default function SuppliersEditor({ productTypes, companies, creditors }) {
  const [typeSupplier, setTypeSupplier] = useState(() => Object.fromEntries(productTypes.map(t => [t.id, t.supplierId || ''])))
  const [companySupplier, setCompanySupplierState] = useState(() => Object.fromEntries(companies.map(c => [c.id, c.supplierId || ''])))
  const [open, setOpen] = useState({})
  const [choosing, setChoosing] = useState(null) // { kind, id, name, value, noneLabel }

  const companiesByType = useMemo(() => {
    const m = {}
    for (const c of companies) (m[c.productType.toLowerCase()] ||= []).push(c)
    return m
  }, [companies])
  const nameOf = (id) => creditors.find(c => c.id === id)?.name

  async function save(value) {
    const { kind, id } = choosing
    const r = kind === 'type' ? await setProductTypeSupplier(id, value || null) : await setCompanySupplier(id, value || null)
    if (r.error) return r.error
    const set = kind === 'type' ? setTypeSupplier : setCompanySupplierState
    set(s => ({ ...s, [id]: value }))
    setChoosing(null)
  }

  if (creditors.length === 0) {
    return <p className="muted">Add your suppliers in Creditors first, then come back here.</p>
  }

  return (
    <div className="flex flex-col gap-4">
      {productTypes.map(t => {
        const list = companiesByType[t.name.toLowerCase()] || []
        const overrides = list.filter(c => companySupplier[c.id]).length
        const typeName = nameOf(typeSupplier[t.id])
        return (
          <div key={t.id} className="list-card">
            <SupplierRow
              name={t.name}
              supplier={typeName || 'No supplier'}
              onClick={() => setChoosing({ kind: 'type', id: t.id, name: t.name, value: typeSupplier[t.id], noneLabel: 'No supplier' })}
            />
            {list.length > 0 && (
              <button
                type="button"
                onClick={() => setOpen(o => ({ ...o, [t.id]: !o[t.id] }))}
                aria-expanded={!!open[t.id]}
                className="w-full min-h-[48px] max-md:min-h-[44px] py-2 flex items-center justify-between gap-2 text-left muted"
              >
                <span>
                  {list.length} compan{list.length === 1 ? 'y' : 'ies'}
                  {overrides > 0 && `, ${overrides} from a different supplier`}
                </span>
                {open[t.id] ? <ChevronUp size={20} className="shrink-0" /> : <ChevronDown size={20} className="shrink-0" />}
              </button>
            )}
            {open[t.id] && list.map(c => (
              <SupplierRow
                key={c.id}
                name={c.name}
                supplier={nameOf(companySupplier[c.id]) || (typeName ? `Same as ${t.name} (${typeName})` : `Same as ${t.name}`)}
                onClick={() => setChoosing({ kind: 'company', id: c.id, name: c.name, value: companySupplier[c.id], noneLabel: `Same as ${t.name}` })}
              />
            ))}
          </div>
        )
      })}

      {choosing && <ChooseSupplier choosing={choosing} creditors={creditors} onSave={save} onClose={() => setChoosing(null)} />}
    </div>
  )
}

function SupplierRow({ name, supplier, onClick }) {
  return (
    <button type="button" onClick={onClick} aria-label={`Change the supplier for ${name}`} className="row w-full text-left">
      <span className="flex-1 min-w-0 flex flex-col gap-px">
        <span className="row-title">{name}</span>
        <span className="row-sub break-words">{supplier}</span>
      </span>
      <span className="shrink-0 text-[15px] max-md:text-[13px] font-semibold muted">Change</span>
    </button>
  )
}

function ChooseSupplier({ choosing, creditors, onSave, onClose }) {
  const [value, setValue] = useState(choosing.value)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save() {
    setBusy(true)
    setError('')
    const failed = await onSave(value)
    if (failed) {
      setError(failed)
      setBusy(false)
    }
  }

  return (
    <Sheet
      title={`Supplier for ${choosing.name}`}
      onClose={onClose}
      footer={
        <button type="button" onClick={save} disabled={busy} className="btn btn-primary btn-lg">
          {busy ? 'Saving…' : 'Save supplier'}
        </button>
      }
    >
      <SupplierChoice creditors={creditors} value={value} onChange={setValue} noneLabel={choosing.noneLabel} />
      {error && <p className="status-bad" role="alert">{error}</p>}
    </Sheet>
  )
}
