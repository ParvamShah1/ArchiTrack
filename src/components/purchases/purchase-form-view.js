'use client'

import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import SearchableSelect from '@/components/searchable-select'
import { autoGrowTextarea } from '@/lib/utils'
import { AddFromStock, StockLineNote } from './stock-picker'
import { BTN_SOFT, FactRow, STEPPER_INPUT, Stepper, SwitchMark, rupees } from './ui'

// The screen for a purchase bill, shared by "Record purchase" / "Receive
// goods" and "Edit bill". It only draws the form: the state, the checks and
// the save all live in the form component that renders it.

// Full-size field on a phone, compact inside the lines table on a computer
const cell = 'field md:h-11 md:px-3 md:rounded-xl md:text-base'
const lineGrid = 'md:grid-cols-[minmax(0,1fr)_7rem_8rem_8rem_2.75rem]'
// Up to this many choices show as chips, more as a search box
const MAX_CHIPS = 8
// The description box starts tall enough for a pre-filled name
const fitText = (el) => { if (el && el.scrollHeight > el.clientHeight) autoGrowTextarea(el) }

export default function PurchaseFormView({
  onSubmit,
  onKeyDown,
  // top fields
  creditors,
  selectedCreditorId,
  onCreditorChange,
  creditorLocked = false,
  // goods coming in on a purchase order: supplier fixed, one row per pending item
  receiving = false,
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
  const creditorChips = creditors.length > 0 && creditors.length <= MAX_CHIPS
  const numberField = (
    <div>
      <label htmlFor="purchase-number" className="field-label">
        {receiving ? 'Supplier bill number (optional)' : 'Purchase or challan number (optional)'}
      </label>
      <input
        id="purchase-number"
        type="text"
        value={purchaseNumber}
        onChange={(e) => onPurchaseNumberChange(e.target.value)}
        className="field"
      />
    </div>
  )

  // Add a line: from the creditor's price list, from stock, or typed
  const addLines = (
    <div className="flex flex-col gap-4 md:card md:p-6">
      {receiving && <h2 className="section-title">Something else came too</h2>}
      <div className="flex flex-col gap-4 md:flex-row md:items-start">
        {selectedCreditorId && !loadingProducts && productOptions.length > 0 && productOptions.length <= MAX_CHIPS ? (
          <div className="flex-1 min-w-0">
            <span id="purchase-products" className="section-title block mb-2.5">Product (optional)</span>
            <div className="chips" role="group" aria-labelledby="purchase-products">
              {productOptions.map(o => (
                <button key={o.value} type="button" onClick={() => onAddProduct(o.value)} className="chip">{o.label}</button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex-1 min-w-0">
            <label className="field-label">Product (optional)</label>
            <SearchableSelect
              value=""
              onChange={(id) => { if (id) onAddProduct(id) }}
              disabled={!selectedCreditorId || loadingProducts || productOptions.length === 0}
              placeholder={
                !selectedCreditorId
                  ? 'Choose a creditor first'
                  : loadingProducts
                    ? 'Loading products…'
                    : productOptions.length === 0
                      ? 'No products for this creditor'
                      : 'Search product…'
              }
              options={productOptions}
            />
          </div>
        )}
        {stockEnabled && (
          <AddFromStock options={stockOptions} disabled={!selectedCreditorId} onPick={onAddStock} />
        )}
      </div>
      <button type="button" onClick={onAddCustom} disabled={!selectedCreditorId} className={`${BTN_SOFT} w-full md:w-auto md:self-start`}>
        Add a custom item
      </button>
    </div>
  )

  return (
    <form onSubmit={onSubmit} onKeyDown={onKeyDown} className="flex flex-col gap-4 md:gap-5">
      {!receiving && (
        <div className="flex flex-col gap-4 md:card md:p-6 md:grid md:grid-cols-2">
          <div className="min-w-0">
            <span id="purchase-creditor" className={creditorChips ? 'section-title block mb-2.5' : 'field-label'}>Creditor</span>
            {creditorChips ? (
              <div className="chips" role="group" aria-labelledby="purchase-creditor">
                {creditors.map(c => (
                  <button key={c.id} type="button" onClick={() => { if (c.id !== selectedCreditorId) onCreditorChange(c.id) }} disabled={creditorLocked} aria-pressed={selectedCreditorId === c.id} className="chip">
                    {c.name}
                  </button>
                ))}
              </div>
            ) : (
              <SearchableSelect
                value={selectedCreditorId}
                onChange={onCreditorChange}
                disabled={creditorLocked}
                required
                placeholder="Search creditor…"
                options={creditors.map(c => ({ value: c.id, label: c.name }))}
              />
            )}
          </div>
          {numberField}
        </div>
      )}

      {!receiving && addLines}

      {receiving ? (
        <ReceiveLines items={items} onItemChange={onItemChange} onItemRemove={onItemRemove} isSkipped={isSkipped} quantityMin={quantityMin} />
      ) : (
        <BillLines items={items} onItemChange={onItemChange} onItemRemove={onItemRemove} isSkipped={isSkipped} quantityMin={quantityMin} stockEnabled={stockEnabled} emptyHint={emptyHint} />
      )}

      {receiving && numberField}
      {receiving && addLines}

      <div className="flex flex-col gap-4 md:grid md:grid-cols-2 md:gap-5 md:items-start">
        <div className="flex flex-col gap-4 md:card md:p-6">
          <div>
            <label htmlFor="purchase-date" className="field-label">Date</label>
            <input id="purchase-date" type="date" value={date} onChange={(e) => onDateChange(e.target.value)} required className="field" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <PercentField id="cgst" label="CGST % (optional)" value={cgstPercentage} onChange={onCgstChange} />
            <PercentField id="sgst" label="SGST % (optional)" value={sgstPercentage} onChange={onSgstChange} />
          </div>
          <PercentField id="transport" label="Transport (optional)" value={transportCharges} onChange={onTransportChange} />
          <button
            type="button"
            role="switch"
            aria-checked={taxIncludesCharges}
            onClick={() => onTaxIncludesChargesChange(!taxIncludesCharges)}
            className="card w-full min-h-[60px] max-md:min-h-[54px] px-4 py-2 flex items-center justify-between gap-3.5 text-left"
          >
            <span className="min-w-0 flex flex-col">
              <span className="row-title">Apply GST after transport</span>
              <span className="row-sub">GST is worked out on subtotal plus transport</span>
            </span>
            <SwitchMark on={taxIncludesCharges} />
          </button>
          <div>
            <label htmlFor="purchase-notes" className="field-label">Notes (optional)</label>
            <textarea id="purchase-notes" value={notes} onChange={(e) => onNotesChange(e.target.value)} rows={3} className="field resize-none" />
          </div>
        </div>

        {items.length > 0 && (
          <div className="list-card">
            <FactRow label="Subtotal" value={rupees(subtotal)} />
            <FactRow label={`CGST ${cgstPercentage || 0}%`} value={rupees(cgstAmount)} />
            <FactRow label={`SGST ${sgstPercentage || 0}%`} value={rupees(sgstAmount)} />
            <FactRow label="Transport" value={rupees(transportCharges)} />
            <FactRow label="Total" value={rupees(total)} className="text-2xl max-md:text-[20px] max-md:leading-[1.35]" />
          </div>
        )}
      </div>

      <div className="action-bar">
        {receiving && (
          <div className="bar-fact md:mr-auto md:self-center">
            <span>Pieces</span>
            <b>
              {items.reduce((n, i) => n + (parseFloat(i.quantity) || 0), 0).toLocaleString('en-IN')}
            </b>
          </div>
        )}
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

/** Optional number: 0 shows as an empty box. */
function PercentField({ id, label, value, onChange }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="field-label">{label}</label>
      <input
        id={id}
        type="number"
        min="0"
        step="0.01"
        value={value || ''}
        onChange={(e) => onChange(parseFloat(e.target.value) || 0)}
        className="field tabular-nums"
        placeholder="0"
      />
    </div>
  )
}

// Stock is counted in whole pieces
const cleanQty = (item, value) => (item.inventory_id && value !== '' ? String(Math.trunc(Number(value))) : value)

/** "Receive goods": how many of each came (0 = didn't come), then the rates. */
function ReceiveLines({ items, onItemChange, onItemRemove, isSkipped, quantityMin }) {
  const [open, setOpen] = useState({})
  const [ordered] = useState(() => Object.fromEntries(items.map(i => [i.id, i.quantity])))

  function step(item, by) {
    const next = Math.round(((parseFloat(item.quantity) || 0) + by) * 1000) / 1000
    onItemChange(item.id, 'quantity', String(Math.max(quantityMin(item), next)))
  }

  return (
    <>
      <section className="flex flex-col gap-2.5">
        <h2 className="section-title">How many came?</h2>
        {items.length === 0 ? <p className="muted">No items left. Add one below.</p> : (
          <div className="list-card">
            {items.map(item => {
              const name = item.description || 'item'
              // A line just added by hand needs its name typed, so it starts open
              const isOpen = open[item.id] ?? !item.inventory_id
              return (
                <div key={item.id} className="py-2">
                  <div className="flex items-center gap-1.5 min-h-[56px] max-md:min-h-[52px]">
                    <button type="button" onClick={() => setOpen(o => ({ ...o, [item.id]: !isOpen }))} aria-expanded={isOpen} className="flex-1 min-w-0 min-h-[44px] flex flex-col justify-center gap-px text-left">
                      <span className="row-title">{item.description || 'New item'}</span>
                      <span className="row-sub">
                        {ordered[item.id] != null && item.po_item_id ? `${ordered[item.id]} still to come, ` : ''}
                        <span className="underline underline-offset-[3px]">{isOpen ? 'close' : 'details'}</span>
                      </span>
                    </button>
                    <Stepper name={name} onLess={() => step(item, -1)} onMore={() => step(item, 1)} lessDisabled={(parseFloat(item.quantity) || 0) <= quantityMin(item)}>
                      <input
                        type="number"
                        inputMode="decimal"
                        min={quantityMin(item)}
                        step={item.inventory_id ? 1 : 0.001}
                        value={item.quantity}
                        onChange={(e) => onItemChange(item.id, 'quantity', cleanQty(item, e.target.value))}
                        aria-label={`Quantity of ${name}`}
                        className={STEPPER_INPUT}
                        required
                      />
                    </Stepper>
                  </div>
                  {isSkipped(item) && <StockLineNote item={item} skipped />}
                  {isOpen && (
                    <div className="flex flex-col gap-2 pt-2 pb-1.5">
                      <div>
                        <label htmlFor={`desc-${item.id}`} className="field-label">Description</label>
                        <textarea
                          id={`desc-${item.id}`}
                          ref={fitText}
                          rows={1}
                          data-enter-nav
                          value={item.description}
                          onChange={(e) => onItemChange(item.id, 'description', e.target.value)}
                          onInput={autoGrowTextarea}
                          placeholder="Product name"
                          className="field !min-h-[54px] max-md:!min-h-[52px] resize-none overflow-hidden"
                          required
                        />
                        {!isSkipped(item) && <StockLineNote item={item} />}
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="tabular-nums"><span className="muted">Amount </span><span className="font-semibold">{rupees(item.amount)}</span></span>
                        <button type="button" onClick={() => onItemRemove(item.id)} aria-label={`Remove ${name}`} className="min-h-[44px] font-semibold text-[#B42318] dark:text-red-400">
                          Remove
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </section>

      {items.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map(item => (
            <div key={item.id} className="min-w-0">
              <label htmlFor={`rate-${item.id}`} className="field-label">Rate for {item.description || 'the new item'} (optional)</label>
              <input
                id={`rate-${item.id}`}
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={item.rate}
                onChange={(e) => onItemChange(item.id, 'rate', e.target.value)}
                placeholder="Fill later if you want"
                className="field tabular-nums"
              />
            </div>
          ))}
        </div>
      )}
    </>
  )
}

/** The lines of a purchase bill: stacked fields on a phone, a table on a computer. */
function BillLines({ items, onItemChange, onItemRemove, isSkipped, quantityMin, stockEnabled, emptyHint }) {
  if (items.length === 0) {
    return <p className="muted">No items added yet.{emptyHint ? ` ${emptyHint}` : ''}</p>
  }
  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="section-title">Items</h2>
      <div className="card px-4 md:px-5">
        <div className={`hidden md:grid ${lineGrid} gap-3 py-2.5 text-sm max-md:text-[13px] max-md:leading-[1.35] font-medium muted border-b border-neutral-100 dark:border-neutral-800`} aria-hidden="true">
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
                  ref={fitText}
                  rows={1}
                  data-enter-nav
                  value={item.description}
                  onChange={(e) => onItemChange(item.id, 'description', e.target.value)}
                  onInput={autoGrowTextarea}
                  placeholder="Product name"
                  className="field md:px-3 md:rounded-xl md:text-base !min-h-[54px] max-md:!min-h-[52px] md:!min-h-[44px] md:!py-2 resize-none overflow-hidden"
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
                  onChange={(e) => onItemChange(item.id, 'quantity', cleanQty(item, e.target.value))}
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
                  placeholder={stockEnabled ? 'Fill later' : undefined}
                  onChange={(e) => onItemChange(item.id, 'rate', e.target.value)}
                  className={`${cell} md:text-right tabular-nums`}
                />
              </div>
              <div className="col-span-2 flex items-center justify-between gap-3 md:contents">
                <span className="md:h-11 md:flex md:items-center md:justify-end tabular-nums">
                  <span className="muted md:hidden">Amount </span>
                  <span className="font-semibold">{rupees(item.amount)}</span>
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
    </section>
  )
}
