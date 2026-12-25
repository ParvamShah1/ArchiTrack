'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { X } from 'lucide-react'
import Modal from '@/components/modal'
import SearchableSelect from '@/components/searchable-select'
import { transferStock } from '@/app/actions/warehouses'

function itemLabel(item) {
  return [item.grade, item.measurement, item.thickness].filter(Boolean).join(' ') || 'Item'
}

/**
 * Move stock of one product from one warehouse to another.
 * groupedData is the same warehouse → company → items map the page renders.
 */
export default function TransferStockModal({ warehouses, groupedData, initialFromId, initialCompanyId, productType, onClose }) {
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
    <Modal onClose={() => !saving && onClose()} panelClassName="bg-white dark:bg-neutral-900 rounded-2xl p-5 md:p-6 w-full max-w-lg max-h-[90dvh] overflow-y-auto">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <h2 className="text-xl font-semibold">Move stock</h2>
          <p className="muted text-[15px]">
            {productType} from one warehouse to another
          </p>
        </div>
        <button type="button" onClick={onClose} disabled={saving} aria-label="Close" className="btn-icon-plain -mr-2 -mt-1">
          <X size={22} />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="field-label">From</label>
            <SearchableSelect
              value={fromId}
              onChange={changeFrom}
              options={warehouses.map(w => ({ value: w.id, label: w.name }))}
              placeholder="From warehouse"
              searchInPanel
            />
          </div>
          <div>
            <label className="field-label">To</label>
            <SearchableSelect
              value={toId}
              onChange={(id) => { if (id) setToId(id) }}
              options={warehouses.filter(w => w.id !== fromId).map(w => ({ value: w.id, label: w.name }))}
              placeholder="To warehouse"
              searchInPanel
            />
          </div>
        </div>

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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
              placeholder="0"
            />
            {selectedItem && Number.isInteger(qty) && qty > max && (
              <p className="status-bad text-[15px] mt-1">Only {max} in stock</p>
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

        <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">
          <button type="button" onClick={onClose} disabled={saving} className="btn btn-secondary flex-1">
            Cancel
          </button>
          <button type="submit" disabled={!canSubmit} className="btn btn-primary flex-1">
            {saving ? 'Moving…' : 'Move stock'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
