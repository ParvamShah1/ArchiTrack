'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import SheetModal from '../sheet-modal'
import SearchableSelect from '@/components/searchable-select'
import { transferStock } from '@/app/actions/warehouses'

function itemLabel(item) {
  return [item.grade, item.measurement, item.thickness].filter(Boolean).join(' ') || 'Item'
}

/**
 * Move stock of one product from one warehouse to another.
 * groupedData is the same warehouse → company → items map the page renders.
 */
export default function TransferStockModal({ warehouses, groupedData, initialFromId, initialCompanyId, productType, productTypes = [], slug, onClose }) {
  const router = useRouter()
  const [fromId, setFromId] = useState(initialFromId || warehouses[0]?.id || '')
  const [toId, setToId] = useState(() => warehouses.find(w => w.id !== (initialFromId || warehouses[0]?.id))?.id || '')
  const [companyId, setCompanyId] = useState(initialCompanyId || '')
  const [inventoryId, setInventoryId] = useState('')
  const [quantity, setQuantity] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const fromData = groupedData[fromId]

  // Only companies / items that actually have stock at the source
  const companies = useMemo(
    () => Object.values(fromData?.companies || {})
      .filter(c => c.items.some(i => i.quantity > 0))
      .sort((a, b) => a.name.localeCompare(b.name)),
    [fromData]
  )
  const items = useMemo(() => {
    const c = fromData?.companies?.[companyId]
    return (c?.items || []).filter(i => i.quantity > 0)
  }, [fromData, companyId])

  const selectedItem = items.find(i => i.id === inventoryId)
  const max = selectedItem?.quantity || 0
  const qty = parseInt(quantity, 10)
  const canSubmit = fromId && toId && fromId !== toId && selectedItem && Number.isInteger(qty) && qty > 0 && qty <= max && !saving

  function changeFrom(id) {
    if (!id) return
    setFromId(id)
    if (id === toId) setToId(warehouses.find(w => w.id !== id)?.id || '')
    setInventoryId('')
    setQuantity('')
  }

  function changeCompany(id) {
    setCompanyId(id || '')
    setInventoryId('')
    setQuantity('')
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!canSubmit) return
    setSaving(true)
    setError('')
    const result = await transferStock({ inventoryId, toWarehouseId: toId, quantity: qty, notes })
    setSaving(false)
    if (result?.error) {
      setError(result.error)
      return
    }
    router.refresh()
    onClose()
  }

  const fromName = warehouses.find(w => w.id === fromId)?.name
  const toName = warehouses.find(w => w.id === toId)?.name

  return (
    <SheetModal
      title="Move stock"
      sub={productType}
      onClose={onClose}
      onSubmit={handleSubmit}
      busy={saving}
      footer={(
        <>
          <button type="button" onClick={onClose} disabled={saving} className="btn btn-secondary hidden md:inline-flex">
            Cancel
          </button>
          <button type="submit" disabled={!canSubmit} className="btn btn-primary btn-lg md:h-12 md:text-base">
            {saving ? 'Moving…' : 'Move stock'}
          </button>
        </>
      )}
    >
        {productTypes.length > 1 && (
          <div>
            <p className="field-label">Product type</p>
            <div className="chips">
              {productTypes.map(t => (
                <Link key={t.id} href={`/dashboard/inventory/${t.slug}?move=1`} prefetch={false} aria-current={t.slug === slug ? 'page' : undefined} className="chip">
                  {t.name}
                </Link>
              ))}
            </div>
          </div>
        )}

        <WarehouseChoice label="From" value={fromId} onChange={changeFrom} warehouses={warehouses} />
        <WarehouseChoice label="To" value={toId} onChange={(id) => { if (id) setToId(id) }} warehouses={warehouses.filter(w => w.id !== fromId)} />

        <div>
          <label className="field-label">Company</label>
          {companies.length === 0 ? (
            <p className="muted">
              No {productType.toLowerCase()} stock in {fromName || 'this warehouse'}.
            </p>
          ) : (
            <SearchableSelect
              value={companies.some(c => c.id === companyId) ? companyId : ''}
              onChange={changeCompany}
              options={companies.map(c => ({ value: c.id, label: c.name }))}
              placeholder="Choose company"
              searchInPanel
            />
          )}
        </div>

        <div>
          <label className="field-label">Item</label>
          <SearchableSelect
            value={inventoryId}
            onChange={(id) => { setInventoryId(id || ''); setQuantity('') }}
            options={items.map(i => ({ value: i.id, label: `${itemLabel(i)} (${i.quantity} in stock)` }))}
            placeholder={companyId ? 'Choose item' : 'Choose a company first'}
            disabled={!companyId || items.length === 0}
            searchInPanel
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="transfer-qty" className="field-label">
              Quantity{selectedItem ? ` (up to ${max})` : ''}
            </label>
            <input
              id="transfer-qty"
              type="number"
              inputMode="numeric"
              min="1"
              max={max || undefined}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              disabled={!selectedItem}
              className="field tabular-nums"
            />
            {selectedItem && Number.isInteger(qty) && qty > max && (
              <p className="status-bad text-[15px] max-md:text-[13px] mt-1">Only {max} in stock</p>
            )}
          </div>
          <div>
            <label htmlFor="transfer-note" className="field-label">Note (optional)</label>
            <input
              id="transfer-note"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="field"
            />
          </div>
        </div>

        {selectedItem && Number.isInteger(qty) && qty > 0 && qty <= max && (
          <p className="muted tabular-nums">
            {fromName}: {max} to {max - qty}. {toName}: +{qty}.
          </p>
        )}

        {error && <p className="status-bad">{error}</p>}
    </SheetModal>
  )
}

/** One warehouse: chips for a few, a list you can search for many. */
function WarehouseChoice({ label, value, onChange, warehouses }) {
  return (
    <div>
      <p className="field-label">{label}</p>
      {warehouses.length <= 4 ? (
        <div className="chips">
          {warehouses.map(w => (
            <button key={w.id} type="button" onClick={() => onChange(w.id)} aria-pressed={w.id === value} className="chip">{w.name}</button>
          ))}
        </div>
      ) : (
        <SearchableSelect
          value={value}
          onChange={onChange}
          options={warehouses.map(w => ({ value: w.id, label: w.name }))}
          placeholder="Choose warehouse"
          searchInPanel
        />
      )}
    </div>
  )
}
