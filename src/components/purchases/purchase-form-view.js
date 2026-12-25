'use client'

import { Plus, Trash2 } from 'lucide-react'
import SearchableSelect from '@/components/searchable-select'
import { autoGrowTextarea } from '@/lib/utils'
import { AddFromStock, StockLineNote } from './stock-picker'

// The screen for a purchase bill, shared by "Record purchase" / "Receive
// goods" and "Edit bill". It only draws the form: the state, the checks and
// the save all live in the form component that renders it.

// Full-size field on a phone, compact inside the lines table on a computer
const cell = 'field md:h-11 md:px-3 md:rounded-xl md:text-base'
const lineGrid = 'md:grid-cols-[minmax(0,1fr)_7rem_8rem_8rem_2.75rem]'
const money = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export default function PurchaseFormView({
  onSubmit,
  onKeyDown,
  // top fields
  creditors,
  selectedCreditorId,
  onCreditorChange,
  creditorLocked = false,
  purchaseNumber,
  onPurchaseNumberChange,
  date,
  onDateChange,
  // adding lines
  stockEnabled,
  stockOptions,
  onAddStock,
  productOptions,
  loadingProducts,
  onAddProduct,
  onAddCustom,
  // lines
  items,
  onItemChange,
  onItemRemove,
  isSkipped = () => false,
  quantityMin = () => 0,
  emptyHint = '',
  // taxes and totals
  cgstPercentage,
  onCgstChange,
  sgstPercentage,
  onSgstChange,
  transportCharges,
  onTransportChange,
  taxIncludesCharges,
  onTaxIncludesChargesChange,
  subtotal,
  cgstAmount,
  sgstAmount,
  total,
  // notes and buttons
  notes,
  onNotesChange,
  onCancel,
  isSubmitting,
  submitLabel,
  submittingLabel,
}) {
  return (
    <form onSubmit={onSubmit} onKeyDown={onKeyDown} className="flex flex-col gap-5">
      <div className="card p-4 md:p-6 grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className="field-label">Creditor</label>
          <SearchableSelect
            value={selectedCreditorId}
            onChange={onCreditorChange}
            disabled={creditorLocked}
            required
            placeholder="Search creditor…"
            options={creditors.map(c => ({ value: c.id, label: c.name }))}
          />
        </div>
        <div>
          <label htmlFor="purchase-number" className="field-label">Purchase or challan number (optional)</label>
          <input
            id="purchase-number"
            type="text"
            value={purchaseNumber}
            onChange={(e) => onPurchaseNumberChange(e.target.value)}
            placeholder="From the supplier's challan"
            className="field"
          />
        </div>
        <div>
          <label htmlFor="purchase-date" className="field-label">Date</label>
          <input
            id="purchase-date"
            type="date"
            value={date}
            onChange={(e) => onDateChange(e.target.value)}
            required
            className="field"
          />
        </div>
      </div>

      {/* Add a line: from stock, from the creditor's price list, or typed */}
      <div className="card p-4 md:p-6 flex flex-col md:flex-row gap-4">
        {stockEnabled && (
          <AddFromStock options={stockOptions} disabled={!selectedCreditorId} onPick={onAddStock} />
        )}
        <div className="flex-1 min-w-0">
          <label className="field-label">Add product</label>
          <SearchableSelect
            value=""
            onChange={(id) => { if (id) onAddProduct(id) }}
            disabled={!selectedCreditorId || loadingProducts || productOptions.length === 0}
            placeholder={
              !selectedCreditorId
                ? 'Select a creditor first'
                : loadingProducts
                  ? 'Loading products…'
                  : productOptions.length === 0
                    ? 'This creditor has no products yet'
                    : 'Search product…'
            }
            options={productOptions}
          />
        </div>
        <div className="flex items-end">
          <button type="button" onClick={onAddCustom} disabled={!selectedCreditorId} className="btn btn-secondary w-full md:w-auto h-[54px]">
            <Plus size={20} />
            Add custom item
          </button>
        </div>
      </div>

      <section className="flex flex-col gap-2.5">
        <h2 className="section-title">Items</h2>

        {items.length === 0 ? (
          <p className="muted">
            No items added yet.{emptyHint ? ` ${emptyHint}` : ''}
          </p>
        ) : (
          <div className="card px-4 md:px-5">
            <div className={`hidden md:grid ${lineGrid} gap-3 py-2.5 text-sm font-medium muted border-b border-neutral-100 dark:border-neutral-800`} aria-hidden="true">
              <span>Description</span>
              <span className="text-right">Quantity</span>
              <span className="text-right">Rate</span>
              <span className="text-right">Amount</span>
              <span />
            </div>
            <ul className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {items.map(item => (
                <li key={item.id} className={`grid grid-cols-2 gap-3 py-4 md:py-3 md:items-start ${lineGrid}`}>
                  <div className="col-span-2 md:col-span-1 min-w-0">
                    <label htmlFor={`desc-${item.id}`} className="field-label md:sr-only">Description</label>
                    <textarea
                      id={`desc-${item.id}`}
                      rows={1}
                      data-enter-nav
                      value={item.description}
                      onChange={(e) => onItemChange(item.id, 'description', e.target.value)}
                      onInput={autoGrowTextarea}
                      placeholder="Product name"
                      className="field md:px-3 md:rounded-xl md:text-base !min-h-[54px] md:!min-h-[44px] md:!py-2 resize-none overflow-hidden"
                      required
                    />
                    <StockLineNote item={item} skipped={isSkipped(item)} />
                  </div>
                  <div>
                    <label htmlFor={`qty-${item.id}`} className="field-label md:sr-only">Quantity</label>
                    <input
                      id={`qty-${item.id}`}
                      type="number"
                      min={quantityMin(item)}
                      step={item.inventory_id ? 1 : 0.001}
                      value={item.quantity}
                      onChange={(e) => onItemChange(item.id, 'quantity', item.inventory_id && e.target.value !== '' ? String(Math.trunc(Number(e.target.value))) : e.target.value)}
                      className={`${cell} md:text-right tabular-nums`}
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor={`rate-${item.id}`} className="field-label md:sr-only">
                      Rate{stockEnabled ? ' (optional)' : ''}
                    </label>
                    <input
                      id={`rate-${item.id}`}
                      type="number"
                      min="0"
                      step="0.01"
                      value={item.rate}
                      placeholder={stockEnabled ? 'Later' : undefined}
                      onChange={(e) => onItemChange(item.id, 'rate', e.target.value)}
                      className={`${cell} md:text-right tabular-nums`}
                    />
                  </div>
                  <div className="col-span-2 flex items-center justify-between gap-3 md:contents">
                    <span className="md:h-11 md:flex md:items-center md:justify-end tabular-nums">
                      <span className="muted md:hidden">Amount </span>
                      <span className="font-semibold">{money(item.amount)}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onItemRemove(item.id)}
                      aria-label={`Remove ${item.description || 'item'}`}
                      title="Remove item"
                      className="btn-icon-plain -mr-2 md:mr-0 text-red-700 dark:text-red-400"
                    >
                      <Trash2 size={20} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {items.length > 0 && (
        <div className="card p-4 md:p-5 w-full md:max-w-md md:self-end flex flex-col gap-3 tabular-nums">
          <div className="flex justify-between gap-3">
            <span className="muted">Subtotal</span>
            <span className="font-semibold">{money(subtotal)}</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="cgst" className="muted flex-1">CGST %</label>
            <input
              id="cgst"
              type="number"
              min="0"
              step="0.01"
              value={cgstPercentage}
              onChange={(e) => onCgstChange(parseFloat(e.target.value) || 0)}
              className="field field-sm !w-20 text-center"
              placeholder="0"
            />
            <span className="w-28 text-right">{money(cgstAmount)}</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="sgst" className="muted flex-1">SGST %</label>
            <input
              id="sgst"
              type="number"
              min="0"
              step="0.01"
              value={sgstPercentage}
              onChange={(e) => onSgstChange(parseFloat(e.target.value) || 0)}
              className="field field-sm !w-20 text-center"
              placeholder="0"
            />
            <span className="w-28 text-right">{money(sgstAmount)}</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="transport" className="muted flex-1">Transport</label>
            <input
              id="transport"
              type="number"
              min="0"
              step="0.01"
              value={transportCharges}
              onChange={(e) => onTransportChange(parseFloat(e.target.value) || 0)}
              className="field field-sm !w-32 text-right"
              placeholder="0.00"
            />
          </div>
          <label className="flex items-center gap-3 min-h-[44px] cursor-pointer">
            <input
              type="checkbox"
              checked={taxIncludesCharges}
              onChange={(e) => onTaxIncludesChargesChange(e.target.checked)}
              className="w-6 h-6 shrink-0 accent-[var(--color-brand)]"
            />
            <span>
              Apply GST after transport
              <span className="block text-[15px] muted">GST is worked out on subtotal plus transport</span>
            </span>
          </label>
          <div className="flex justify-between items-baseline gap-3 pt-3 border-t border-neutral-100 dark:border-neutral-800">
            <span className="font-semibold">Total</span>
            <span className="text-2xl font-semibold">{money(total)}</span>
          </div>
        </div>
      )}

      <div>
        <label htmlFor="purchase-notes" className="field-label">Notes (optional)</label>
        <textarea
          id="purchase-notes"
          value={notes}
          onChange={(e) => onNotesChange(e.target.value)}
          rows={2}
          placeholder="Invoice number, remarks"
          className="field"
        />
      </div>

      <div className="action-bar">
        <button type="button" onClick={onCancel} className="btn btn-secondary btn-lg hidden md:inline-flex">
          Cancel
        </button>
        <button type="submit" disabled={isSubmitting || items.length === 0} className="btn btn-primary btn-lg">
          {isSubmitting ? submittingLabel : submitLabel}
        </button>
      </div>
    </form>
  )
}
