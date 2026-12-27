'use client'

// The challan and quotation form on a computer: one page with the customer's
// details on top, the items as a table, four cards under it and the figures and
// Save in a bar that stays in view. On a phone it is hidden and the forms draw
// their own steps.
//
// `f` is what the form components hand over (see challan-form-view.js). A
// quotation passes `quote: true`: no payment and no pending goods, notes are
// printed, and each line can have a photo.
//
// data-step / data-more / data-item say which step of the phone form holds the
// same field, so the phone can go there when the browser refuses one.

import { useRef, useState } from 'react'
import Link from 'next/link'
import { Check, ChevronLeft, Plus, Search, Trash2 } from 'lucide-react'
import SearchableSelect from '@/components/searchable-select'
import DescriptionSuggest from '@/components/description-suggest'
import SalespersonPicker from '@/components/salesperson-picker'
import TaxModeSwitch from '@/components/tax-mode-switch'
import { ItemPhoto } from '@/app/(main)/dashboard/quotations/item-photo'
import { autoGrowTextarea } from '@/lib/utils'
import { deliveredQty } from '@/lib/pending-items'
import { formatQty } from '@/lib/stock-levels'
import WalkinCustomerFields from '../walkin-customer-fields'
import { matchOptions } from './pick-list'
import { PAY_METHODS, faint, money, rateHints, siteName, unitOptions } from './item-helpers'

const grey = 'text-neutral-600 dark:text-neutral-400'
// Shared form pieces inside this wrapper take the smaller size of these cards
const compact = '[&_.field]:h-11 [&_.field]:px-3 [&_.field]:rounded-[10px] [&_.field]:text-base [&_.field]:font-medium [&_.field-label]:mb-[5px] [&_.field-label]:text-sm'
// The shared search select, 44px high
const selectBox = '[&>:first-child]:!min-h-[44px] [&>:first-child]:!rounded-[10px] [&>:first-child]:!px-3 [&>:first-child]:!text-base [&>:first-child]:!font-medium [&_input]:!font-medium [&_input]:!h-10'
const box = 'field !h-11 !px-3 !rounded-[10px] !text-base !font-medium'
const cell = 'field !h-[42px] !px-2 !rounded-[10px] !text-base !font-medium'
const nameCell = 'field !min-h-[42px] !px-2 !py-[9px] !rounded-[10px] !text-base !font-semibold !leading-snug resize-none overflow-hidden'
const smallChips = '[&_.chip]:h-[42px] [&_.chip]:px-2.5 [&_.chip]:rounded-[10px] [&_.chip]:text-[15px] [&_.chip]:flex-auto'
const th = `px-2.5 py-2 text-sm font-medium text-left border-b border-neutral-100 dark:border-neutral-800 whitespace-nowrap ${grey}`
const td = 'px-2.5 py-[11px] align-top border-b border-neutral-100 dark:border-neutral-800 group-last:border-b-0'
const under = `mt-1 text-[13px] leading-[1.3] tabular-nums ${grey}`
const cardTitle = 'text-[17px] font-semibold leading-tight'

function Field({ label, optional = false, wide = false, step = 1, more = false, children }) {
  return (
    <label className={`min-w-0 block ${wide ? 'col-span-2' : ''}`} data-step={step} data-more={more || undefined}>
      <span className="field-label">{label}{optional && ' (optional)'}</span>
      {children}
    </label>
  )
}

function Tick({ checked, onChange, hint, children }) {
  return (
    <label className="flex items-start gap-2.5 min-h-[28px] text-[15px] leading-[1.3] cursor-pointer select-none">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="shrink-0 w-5 h-5 accent-neutral-950 dark:accent-brand"
      />
      <span>
        {children}
        {hint && <span className={`block text-sm ${grey}`}>{hint}</span>}
      </span>
    </label>
  )
}

// One line of the GST or charges card; a percentage also shows what it comes to
function MoneyRow({ label, value, onChange, amount }) {
  return (
    <label className="flex items-center gap-2.5 min-h-[44px]">
      <span className={`flex-1 ${grey}`}>{label}</span>
      <input
        type="number"
        min="0"
        step="0.01"
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value) || 0)}
        placeholder="0"
        className={`${box} text-right ${amount !== undefined ? '!w-[84px]' : '!w-[130px]'} ${faint(value)}`}
      />
      {amount !== undefined && <span className="min-w-[92px] text-right font-semibold tabular-nums">{amount}</span>}
    </label>
  )
}

function Card({ title, step = 3, className = '', children }) {
  return (
    <section data-step={step} className={`card min-w-0 flex flex-col gap-3 px-[18px] pt-4 pb-[18px] ${className}`}>
      <h2 className={cardTitle}>{title}</h2>
      {children}
    </section>
  )
}

function BarFigure({ label, value, className = 'text-base' }) {
  return (
    <span className="flex flex-col gap-px">
      <span className={`text-sm ${grey}`}>{label}</span>
      <span className={`font-semibold leading-[1.2] whitespace-nowrap tabular-nums ${className}`}>{value}</span>
    </span>
  )
}

// "Add from stock": the matches open under the box. Up / down and Enter pick,
// Escape closes.
function StockSearch({ options, describe, onPick }) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const listRef = useRef(null)
  const found = open ? matchOptions(options, query).slice(0, 60) : []

  function move(to) {
    const next = Math.min(Math.max(to, 0), found.length - 1)
    setActive(next)
    const list = listRef.current
    const row = list?.querySelector(`[data-index="${next}"]`)
    if (!row) return
    if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop
    else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight
    }
  }

  function pick(option) {
    onPick(option.value)
    setQuery('')
    setActive(0)
    setOpen(false)
  }

  function onKeyDown(e) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      e.stopPropagation()
      if (!open) { setOpen(true); setActive(0) }
      else move(active + (e.key === 'ArrowDown' ? 1 : -1))
    } else if (e.key === 'Enter' && open && (query.trim() || active > 0)) {
      e.preventDefault()
      e.stopPropagation()
      if (found[active]) pick(found[active])
    } else if (e.key === 'Escape' && open) {
      e.preventDefault()
      e.stopPropagation()
      setOpen(false)
    }
  }

  return (
    <div
      className="relative flex-[1_1_320px] max-w-[520px]"
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}
    >
      <label className="search !h-[46px] !px-3.5 !border-neutral-300 dark:!border-neutral-700">
        <Search size={18} className="shrink-0" />
        <input
          type="text"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setActive(0); setOpen(true) }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder="Add from stock: company, size or thickness"
          aria-label="Add from stock"
          autoComplete="off"
          className="!h-10 !text-base"
        />
      </label>
      {open && (
        <div ref={listRef} className="absolute z-30 left-0 right-0 top-[52px] max-h-[330px] overflow-y-auto p-1.5 rounded-[14px] border border-neutral-200 bg-white shadow-lg dark:border-neutral-800 dark:bg-neutral-900">
          {found.map((option, i) => {
            const row = describe(option)
            return (
              <button
                key={option.value}
                type="button"
                tabIndex={-1}
                data-index={i}
                // Keeps the box focused, so the list is still there for the click
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(option)}
                className={`flex items-center justify-between gap-3 w-full min-h-[48px] px-3 py-1 rounded-[9px] text-left hover:bg-neutral-100 dark:hover:bg-white/10 ${i === active ? 'bg-neutral-100 dark:bg-white/10' : ''}`}
              >
                <span className="min-w-0 font-semibold leading-snug break-words">{row.title}</span>
                <span className={`shrink-0 max-w-[55%] text-sm text-right tabular-nums ${grey}`}>{row.added ? 'Added, ' : ''}{row.sub}</span>
              </button>
            )
          })}
          {found.length === 0 && <p className={`p-3 ${grey}`}>Nothing in stock matches. Use Custom item.</p>}
        </div>
      )}
    </div>
  )
}

function ItemRow({ item, f }) {
  const stock = !!item.inventory_id
  const keepsPending = !f.quote && f.pendingEnabled && !item.pending_item_id
  const over = !f.quote && stock && !keepsPending && item.maxQuantity != null && Number(item.quantity) > item.maxQuantity
  const set = (field, value) => f.updateItem(item.id, field, value)
  const pending = !f.quote && item.pending > 0
  const name = String(item.description || '').trim() || 'item'

  let note = 'Custom item'
  if (stock) {
    if (over) note = `Only ${item.maxQuantity} available`
    else if (item.maxQuantity == null) note = ''
    else note = `${f.multiWarehouse && item.warehouseName ? `From ${item.warehouseName}, ` : ''}${item.maxQuantity} available`
  }

  return (
    <tr data-item={String(item.id)} className="group">
      {f.includePhotos && (
        <td className={td}>
          <ItemPhoto size="sm" item={item} onChange={(patch) => f.updateItemPhoto(item.id, patch)} />
        </td>
      )}
      <td className={td}>
        <DescriptionSuggest
          inputRef={f.focusNewItem ? (el) => f.focusNewItem(el, item.id) : undefined}
          value={item.description}
          onChange={(v) => set('description', v)}
          onPick={(s) => (stock ? set('description', s.description) : f.applySuggestion(item.id, s))}
          suggestions={stock ? f.itemNames.lineSuggestions(item) : f.rateHistory?.suggestions || []}
          showAllOnFocus={stock && f.itemNames.enabled}
          placeholder={stock && f.itemNames.enabled ? 'Pick or type the name to print' : 'Type the name to print'}
          caption={stock ? f.itemNames.stockCaption(item) : null}
          // An empty stock name is caught on save with a clear message
          required={!(stock && f.itemNames.enabled)}
          onInput={autoGrowTextarea}
          className={nameCell}
        />
        {note && <p className={over ? 'mt-1 text-[13px] leading-[1.3] status-bad' : under}>{note}</p>}
      </td>
      <td className={td}>
        <input
          type="number"
          aria-label={`Quantity of ${name}`}
          min={stock ? '1' : '0.001'}
          step={stock ? '1' : '0.001'}
          max={f.quote || keepsPending ? undefined : item.maxQuantity || undefined}
          value={item.quantity}
          onChange={(e) => {
            const v = e.target.value
            if (f.quote) set('quantity', stock && v !== '' ? String(Math.trunc(Number(v))) : v)
            else set('quantity', (stock ? parseInt(v) : parseFloat(v)) || 0)
          }}
          className={cell}
          required
        />
        {stock && keepsPending && (
          <label className="block mt-1.5">
            <span className="block mb-1 text-[13px] status-warn font-normal">Keep pending</span>
            <input
              type="number"
              min="0"
              max={item.quantity || undefined}
              step="any"
              value={item.pending || ''}
              placeholder="0"
              aria-label="Pending quantity"
              onChange={(e) => set('pending', Math.max(0, parseInt(e.target.value) || 0))}
              className={cell}
            />
            {pending && (
              <span className="block mt-1 text-[13px] status-warn font-normal tabular-nums">
                {formatQty(deliveredQty({ quantity: item.quantity, pending_quantity: item.pending }))} going now
              </span>
            )}
          </label>
        )}
        {!f.quote && f.pendingEnabled && item.pending_item_id && <p className="mt-1 text-[13px] status-warn">From pending</p>}
      </td>
      <td className={td}>
        <span className="flex gap-1.5">
          <input
            type="number"
            aria-label={`Rate of ${name}`}
            min="0"
            step="0.01"
            value={item.rate}
            onChange={(e) => set('rate', f.quote ? e.target.value : parseFloat(e.target.value) || 0)}
            className={`${cell} flex-1 min-w-0 ${faint(item.rate)}`}
          />
          {(item.area || item.wood) ? (
            <select
              value={item.rate_unit}
              onChange={(e) => set('rate_unit', e.target.value)}
              aria-label={`Rate unit of ${name}`}
              className={`${cell} !w-[92px] shrink-0 !pr-1`}
            >
              {unitOptions(item).map(([value, label]) => <option key={value} value={value}>/{label}</option>)}
            </select>
          ) : <span className={`shrink-0 self-center w-9 xl:w-[92px] ${grey}`}>/pc</span>}
        </span>
        {rateHints(item).map(line => <p key={line} className={under}>{line}</p>)}
      </td>
      <td className={td}>
        <span className="flex gap-1.5">
          <select
            value={item.discount_type}
            onChange={(e) => set('discount_type', e.target.value)}
            aria-label={`Discount type for ${name}`}
            className={`${cell} !w-[52px] xl:!w-[58px] shrink-0 !pr-0`}
          >
            <option value="amount">₹</option>
            <option value="percentage">%</option>
          </select>
          <input
            type="number"
            min="0"
            step="0.01"
            value={item.discount_value}
            onChange={(e) => set('discount_value', e.target.value)}
            placeholder="0"
            aria-label={`Discount on ${name}`}
            className={`${cell} flex-1 min-w-0 ${faint(item.discount_value)}`}
          />
        </span>
      </td>
      <td className={`${td} text-right`}>
        <span className="block pt-2.5 font-semibold tabular-nums">{money(item.amount)}</span>
      </td>
      <td className={`${td} text-right`}>
        <button
          type="button"
          onClick={() => f.removeItem(item.id)}
          aria-label={`Remove ${name}`}
          className="inline-flex items-center justify-center gap-2 h-[42px] px-2.5 rounded-xl text-sm font-semibold text-[#B42318] hover:bg-[#FBEAE7] dark:text-red-400 dark:hover:bg-red-500/15"
        >
          <Trash2 size={16} />
          <span className="hidden xl:inline">Remove</span>
        </button>
      </td>
    </tr>
  )
}

/**
 * title, backHref, backLabel: the header
 * customerOptions, describeStock, addStock: shared with the phone's lists
 */
export default function DeskForm({ f, title, backHref, backLabel, customerOptions, describeStock, addStock }) {
  const { items } = f
  const showSites = !f.isWalkin && f.sitesEnabled
  const showSiteItems = !f.isWalkin && f.selectedSiteId && f.siteProductOptions.length > 0
  const plainAddress = f.isWalkin || !f.sitesEnabled
  const paid = f.quote ? 0 : f.advancePaid
  const due = Math.max(0, f.total - paid)
  const gst = f.isIgst ? f.igstAmount : f.cgstAmount + f.sgstAmount
  const roundOff = Math.abs(f.roundOff) < 0.005 ? 0 : f.roundOff

  return (
    <div className="hidden md:flex flex-col gap-3.5 -mt-2.5 min-h-[calc(100dvh-161px)]">
      <header className="flex items-center gap-3.5">
        <Link href={backHref} className="btn btn-secondary h-11 gap-1.5 pl-2 pr-3.5">
          <ChevronLeft size={20} />
          {backLabel}
        </Link>
        <h1 className="text-2xl font-semibold leading-tight tracking-[-0.015em]">{title}</h1>
      </header>

      {f.notice}

      {/* Who it is for, and the details of the paper */}
      <section className={`card flex flex-col gap-3.5 px-[18px] pb-[18px] ${f.showWalkinToggle ? '' : 'pt-4'}`}>
        {f.showWalkinToggle && (
          <div className="tabs !gap-7 -mx-[18px] px-[18px]">
            <button type="button" className="tab" aria-pressed={!f.isWalkin} onClick={() => { if (f.isWalkin) f.pickExisting() }}>Existing customer</button>
            <button type="button" className="tab" aria-pressed={f.isWalkin} onClick={() => { if (!f.isWalkin) f.pickWalkin() }}>Walk-in customer</button>
          </div>
        )}
        <div className={`grid grid-cols-[repeat(auto-fill,minmax(204px,1fr))] gap-x-4 gap-y-3.5 items-start ${compact}`}>
          {f.isWalkin ? (
            <div className="contents" data-step="1">
              <WalkinCustomerFields
                enabled={!f.quote && f.saveWalkinCustomers}
                customers={f.customers || []}
                customerName={f.customerName}
                onNameChange={f.setCustomerName}
                phone={f.phone}
                onPhoneChange={f.setPhone}
                selectedCustomerId={f.walkinCustomerId}
                onSelectCustomer={f.selectWalkinCustomer}
              />
            </div>
          ) : (
            <>
              <div data-step="1" className="min-w-0">
                <span className="field-label">Customer</span>
                <SearchableSelect
                  value={f.selectedCustomerId}
                  onChange={f.handleCustomerChange}
                  required
                  placeholder="Choose a customer"
                  options={customerOptions}
                  className={selectBox}
                />
              </div>
              {showSites && (
                <div data-step="1" className="min-w-0">
                  <span className="field-label">Site (optional)</span>
                  <SearchableSelect
                    value={f.selectedSiteId}
                    onChange={f.handleSiteChange}
                    disabled={!f.selectedCustomerId || f.sites.length === 0}
                    clearable
                    placeholder="No site"
                    options={f.sites.map(s => ({ value: s.id, label: siteName(s) }))}
                    className={selectBox}
                  />
                </div>
              )}
            </>
          )}
          <Field label={plainAddress ? 'Address' : 'Site address'} optional wide>
            <input
              type="text"
              value={f.siteAddress}
              onChange={(e) => {
                f.setSiteAddress(e.target.value)
                if (f.selectedSiteId) f.setSelectedSiteId('')
              }}
              placeholder={plainAddress ? '' : 'Filled from the site, or type it'}
              className="field"
            />
          </Field>
          {!f.isWalkin && (
            <>
              <Field label="Phone">
                <input type="text" value={f.phone} readOnly className="field !bg-[#F5F5F5] dark:!bg-neutral-800" />
              </Field>
              <Field label="Second phone" optional>
                <input type="tel" value={f.additionalPhone} onChange={(e) => f.setAdditionalPhone(e.target.value)} className="field" />
              </Field>
            </>
          )}
          <Field label="Date" step={3} more>
            <input type="date" value={f.date} onChange={(e) => f.setDate(e.target.value)} required className="field" />
          </Field>
          <Field label={f.quote ? 'Quotation no.' : f.isWalkin ? 'Receipt no.' : 'Challan no.'} step={3} more>
            {f.quote ? (
              <input type="text" value={f.number} readOnly className="field tabular-nums !bg-[#F5F5F5] dark:!bg-neutral-800" />
            ) : (
              <input type="text" value={f.challanNumber} onChange={(e) => f.setChallanNumber(e.target.value)} required className="field tabular-nums" />
            )}
          </Field>
          {f.letterheads.length > 0 && (
            <Field label="Print header" step={3} more>
              <select value={f.letterheadId} onChange={(e) => f.setLetterheadId(e.target.value)} className="field">
                <option value="">Main (default)</option>
                {f.letterheads.map(lh => <option key={lh.id} value={lh.id}>{lh.business_name} ({lh.label})</option>)}
              </select>
            </Field>
          )}
          {f.salespersonsEnabled ? (
            <div className="min-w-0">
              <span className="field-label">Salesperson (optional)</span>
              <SalespersonPicker
                salespersons={f.salespersons}
                value={f.salespersonIds}
                onChange={f.setSalespersonIds}
                legacyText={f.salesperson}
                onLegacyChange={f.setSalesperson}
                canAdd={f.canAddSalesperson}
              />
            </div>
          ) : !f.quote && (
            <Field label="Salesperson" optional step={3} more>
              <input
                type="text"
                value={f.salesperson}
                onChange={(e) => f.setSalesperson(e.target.value)}
                placeholder={f.sitesEnabled ? 'Filled from the site, or type it' : ''}
                className="field"
              />
            </Field>
          )}
          {!f.quote && (
            <div className="self-start pt-[35px]">
              <Tick checked={f.siteAddressInHindi} onChange={f.setSiteAddressInHindi}>Print address in Hindi</Tick>
            </div>
          )}
        </div>
      </section>

      {/* Items */}
      <section data-step="2" className="card min-w-0 flex flex-col gap-3 px-[18px] pt-4 pb-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className={`${cardTitle} mr-2.5 tabular-nums`}>{items.length} {items.length === 1 ? 'item' : 'items'}</h2>
          {f.inventoryEnabled && <StockSearch options={f.inventoryOptions} describe={describeStock} onPick={addStock} />}
          {showSiteItems && (
            <SearchableSelect
              value=""
              onChange={(v) => { if (v) f.addSiteProduct(v) }}
              placeholder="Add from site details"
              options={f.siteProductOptions.map(({ value, label }) => ({ value, label }))}
              className={`w-[230px] ${selectBox} [&>:first-child]:!min-h-[46px]`}
            />
          )}
          <button type="button" onClick={f.addCustomItem} className="btn btn-soft h-[46px] px-5">
            <Plus size={18} />
            Custom item
          </button>
          {f.quote && (
            <span className="ml-auto">
              <Tick checked={f.includePhotos} onChange={f.setIncludePhotos} hint="Adds a photo to each line and the print">Include photos</Tick>
            </span>
          )}
        </div>
        {items.length === 0 ? (
          <p className={`pt-[18px] pb-[22px] text-center ${grey}`}>
            {f.inventoryEnabled ? 'No items added yet. Add them from stock or as a custom item.' : 'No items added yet. Add a custom item.'}
          </p>
        ) : (
          <div className="-mx-2">
            <table className="w-full table-fixed border-separate border-spacing-0">
              <thead>
                <tr>
                  {f.includePhotos && <th scope="col" className={`${th} w-[160px]`}>Photo</th>}
                  <th scope="col" className={th}>Item</th>
                  <th scope="col" className={`${th} w-[92px] xl:w-[10%]`}>Quantity</th>
                  <th scope="col" className={`${th} w-[184px] xl:w-[21%]`}>Rate</th>
                  <th scope="col" className={`${th} w-[136px] xl:w-[16%]`}>Discount</th>
                  <th scope="col" className={`${th} !text-right w-[96px] xl:w-[12%]`}>Amount</th>
                  <th scope="col" className={`${th} w-[56px] xl:w-[116px]`}><span className="sr-only">Remove</span></th>
                </tr>
              </thead>
              <tbody>
                {items.map(item => <ItemRow key={item.id} item={item} f={f} />)}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* GST, charges, payment, notes */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(290px,1fr))] gap-3.5 mb-1.5">
        <Card title="GST">
          {f.showTaxMode && <div className={smallChips}><TaxModeSwitch value={f.taxMode} onChange={f.changeTaxMode} /></div>}
          <div>
            {f.isIgst ? (
              <MoneyRow label="IGST %" value={f.igstPercentage} onChange={f.setIgstPercentage} amount={money(f.igstAmount)} />
            ) : (
              <>
                <MoneyRow label="CGST %" value={f.cgstPercentage} onChange={f.setCgstPercentage} amount={money(f.cgstAmount)} />
                <MoneyRow label="SGST %" value={f.sgstPercentage} onChange={f.setSgstPercentage} amount={money(f.sgstAmount)} />
              </>
            )}
          </div>
          <Tick checked={f.taxIncludesCharges} onChange={f.setTaxIncludesCharges}>Apply GST after transport and labour</Tick>
        </Card>

        <Card title="Charges and discount, in ₹">
          <div>
            <MoneyRow label="Transport" value={f.transportCharges} onChange={f.setTransportCharges} />
            <MoneyRow label="Labour" value={f.labourCharges} onChange={f.setLabourCharges} />
            <MoneyRow label="Lumpsum discount" value={f.lumpsumDiscount} onChange={f.setLumpsumDiscount} />
          </div>
          {f.hasItemDiscount && (
            <Tick checked={f.showDiscountedRate} onChange={f.setShowDiscountedRate}>Show discounted rate column on print</Tick>
          )}
        </Card>

        {!f.quote && (
          <Card title="Payment" className={compact}>
            <label className="block">
              <span className="field-label">Paid now</span>
              <input
                type="number"
                min="0"
                step="0.01"
                max={f.total}
                value={f.advancePaid}
                onChange={(e) => f.setAdvancePaid(parseFloat(e.target.value) || 0)}
                placeholder="0"
                className={`field !text-[18px] !font-semibold ${faint(f.advancePaid)}`}
              />
            </label>
            <div className={`chips ${smallChips}`} role="group" aria-label="Paid by">
              {PAY_METHODS.map(method => (
                <button key={method} type="button" className="chip" aria-pressed={f.advancePaymentMethod === method} onClick={() => f.setAdvancePaymentMethod(method)}>
                  {method}
                </button>
              ))}
            </div>
          </Card>
        )}

        <Card title="Notes" className={compact}>
          <label className="flex-1 flex flex-col">
            <span className="field-label">{f.quote ? 'Printed on the quotation' : 'For your team only, never printed'}</span>
            <textarea
              rows={4}
              value={f.notes}
              onChange={(e) => f.setNotes(e.target.value)}
              placeholder={f.quote ? 'Validity, terms, remarks' : 'Delivery instructions, pending items, special price'}
              className="field flex-1 !min-h-[116px] !py-[11px]"
            />
          </label>
        </Card>
      </div>

      {/* The figures and Save, always in view */}
      <div className="sticky bottom-0 z-20 -mx-6 lg:-mx-[34px] mt-auto -mb-8 px-6 lg:px-[34px] py-3 flex flex-wrap items-center gap-x-[26px] gap-y-3 bg-white border-t border-neutral-200 shadow-[0_-8px_24px_rgba(19,19,21,0.07)] dark:bg-neutral-900 dark:border-neutral-800">
        <BarFigure label="Items" value={money(f.subtotal)} />
        <BarFigure label="GST" value={money(gst)} />
        <BarFigure label="Transport, labour" value={money(f.transportCharges + f.labourCharges)} />
        <BarFigure label="Lumpsum discount" value={`− ${money(f.lumpsumDiscount)}`} />
        <BarFigure label="Round off" value={`${roundOff < 0 ? '−' : '+'} ₹${Math.abs(roundOff).toFixed(2)}`} />
        <BarFigure label="Total" value={money(f.total)} className="text-[26px]" />
        {!f.quote && (
          <BarFigure label="Still to pay" value={money(due)} className={`text-xl ${due > 0.001 ? 'text-[#B42318] dark:text-red-400' : 'text-[#1F6B2D] dark:text-[#8FD49B]'}`} />
        )}
        <span className="flex-auto flex items-center justify-end gap-2.5">
          <button type="button" onClick={f.cancel} className="btn btn-secondary h-[46px] px-5">Cancel</button>
          <button type="submit" title="Alt+S" disabled={f.isSubmitting || items.length === 0} className="btn btn-primary h-[46px] px-[26px] text-[17px]">
            {f.isSubmitting ? f.savingLabel : <><Check size={18} />{f.saveLabel}</>}
          </button>
        </span>
      </div>
    </div>
  )
}
