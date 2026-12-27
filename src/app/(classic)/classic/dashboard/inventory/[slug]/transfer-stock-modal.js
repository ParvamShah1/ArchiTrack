'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { X } from 'lucide-react'
import Modal from '@/classic/components/modal'
import SearchableSelect from '@/classic/components/searchable-select'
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

  const inputClass = 'w-full px-4 py-3 sm:py-2.5 text-base sm:text-sm bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand'
  const labelClass = 'block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1.5'
  const fromName = warehouses.find(w => w.id === fromId)?.name
  const toName = warehouses.find(w => w.id === toId)?.name

  return (
    <Modal onClose={() => !saving && onClose()} panelClassName="bg-white dark:bg-neutral-900 rounded-2xl p-5 sm:p-6 w-full max-w-lg max-h-[90dvh] overflow-y-auto">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <h2 className="text-xl font-bold text-neutral-900 dark:text-neutral-100">Transfer Stock</h2>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-0.5">
            Move {productType.toLowerCase()} between warehouses
          </p>
        </div>
        <button type="button" onClick={onClose} disabled={saving} aria-label="Close"
          className="inline-flex items-center justify-center w-11 h-11 -m-2 text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 rounded-lg">
          <X size={20} />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>From</label>
            <SearchableSelect
              value={fromId}
              onChange={changeFrom}
              options={warehouses.map(w => ({ value: w.id, label: w.name }))}
              placeholder="Source warehouse"
              searchInPanel
            />
          </div>
          <div>
            <label className={labelClass}>To</label>
            <SearchableSelect
              value={toId}
              onChange={(id) => { if (id) setToId(id) }}
              options={warehouses.filter(w => w.id !== fromId).map(w => ({ value: w.id, label: w.name }))}
              placeholder="Destination warehouse"
              searchInPanel
            />
          </div>
        </div>

        <div>
          <label className={labelClass}>Company</label>
          {companies.length === 0 ? (
            <p className="text-sm text-neutral-500 dark:text-neutral-400 italic">
              No {productType.toLowerCase()} stock in {fromName || 'this warehouse'}.
            </p>
          ) : (
            <SearchableSelect
              value={companies.some(c => c.id === companyId) ? companyId : ''}
              onChange={changeCompany}
              options={companies.map(c => ({ value: c.id, label: c.name }))}
              placeholder="Select company..."
              searchInPanel
            />
          )}
        </div>

        <div>
          <label className={labelClass}>Item</label>
          <SearchableSelect
            value={inventoryId}
            onChange={(id) => { setInventoryId(id || ''); setQuantity('') }}
            options={items.map(i => ({ value: i.id, label: `${itemLabel(i)} (Stock: ${i.quantity})` }))}
            placeholder={companyId ? 'Select item...' : 'Pick a company first'}
            disabled={!companyId || items.length === 0}
            searchInPanel
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>
              Quantity{selectedItem ? <span className="text-neutral-400 font-normal"> (max {max})</span> : null}
            </label>
            <input
              type="number"
              inputMode="numeric"
              min="1"
              max={max || undefined}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              disabled={!selectedItem}
              className={inputClass}
              placeholder="0"
            />
            {selectedItem && Number.isInteger(qty) && qty > max && (
              <p className="text-xs text-red-600 dark:text-red-400 mt-1">Only {max} available</p>
            )}
          </div>
          <div>
            <label className={labelClass}>Note <span className="text-neutral-400 font-normal">(optional)</span></label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={inputClass}
              placeholder="e.g. for site delivery"
            />
          </div>
        </div>

        {selectedItem && Number.isInteger(qty) && qty > 0 && qty <= max && (
          <p className="text-sm text-neutral-600 dark:text-neutral-400 bg-neutral-50 dark:bg-neutral-800 rounded-xl px-3 py-2">
            {fromName}: {max} → {max - qty} &nbsp;·&nbsp; {toName}: +{qty}
          </p>
        )}

        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

        <div className="flex flex-col-reverse sm:flex-row gap-3 pt-1">
          <button type="button" onClick={onClose} disabled={saving}
            className="flex-1 px-4 py-2.5 bg-neutral-200 dark:bg-neutral-700 hover:bg-neutral-300 dark:hover:bg-neutral-600 rounded-xl font-medium transition-colors disabled:opacity-50">
            Cancel
          </button>
          <button type="submit" disabled={!canSubmit}
            className="flex-1 px-4 py-2.5 bg-brand text-brand-contrast hover:bg-brand-dark rounded-xl font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
            {saving ? 'Moving...' : 'Move Stock'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
