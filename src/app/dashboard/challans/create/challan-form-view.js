'use client'

// Layout of the challan form, shared by New challan and Edit challan.
// All data, handlers and the save logic live in create-challan-form.js and
// edit-challan-form.js; they hand everything over in one object (`f`).
//
// Phone (below md): three steps. 1 who it is for, 2 items, 3 total. Tapping an
// item opens it on its own; "More details" opens on its own too.
// Computer (md and up): everything on one page, no steps. From 1440px the stock
// list stays open on the left; below that it is a search box above the items.

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Check, ChevronLeft, Minus, Plus, Trash2, User } from 'lucide-react'
import SearchableSelect from '@/components/searchable-select'
import DescriptionSuggest from '@/components/description-suggest'
import SalespersonPicker from '@/components/salesperson-picker'
import TaxModeSwitch from '@/components/tax-mode-switch'
import { autoGrowTextarea, formatDate } from '@/lib/utils'
import { parseArea, parseWood, rateUnitSuffix, resolveRateUnit } from '@/lib/units'
import { realItemName, sameName } from '@/lib/item-name-key'
import ScreenHeader from '@/components/ui/screen-header'
import { useCan } from '@/components/permissions-context'
import { ToggleCard } from '../ui'
import PickList from './pick-list'
import WalkinCustomerFields from '../walkin-customer-fields'
import { deliveredQty, lineStock } from '@/lib/pending-items'
import { formatQty } from '@/lib/stock-levels'

const PAY_METHODS = ['Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Card', 'Other']

const money = (n) => '₹' + (Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })

const isPhone = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches

// A white card on a computer, plain on a phone (the design's phone forms sit on the page)
const deskCard = 'md:rounded-2xl md:bg-white md:border md:border-neutral-200 md:p-5 dark:md:bg-neutral-900 dark:md:border-neutral-800'
const cardTitle = 'hidden md:block text-[17px] font-semibold'
const groupTitle = 'section-title mb-2.5'
const sumRow = 'flex items-center justify-between gap-4 min-h-[48px] md:min-h-[44px] py-1.5 md:py-0'
const stepButton = 'grid place-items-center shrink-0 w-11 h-11 rounded-full bg-[#F5F5F5] text-neutral-950 dark:bg-white/10 dark:text-neutral-50'
const addButton = 'btn-secondary min-h-[50px] px-2.5 py-1 rounded-full font-semibold leading-[1.15]'
const unitSelect = 'h-11 shrink-0 bg-transparent text-base text-neutral-600 dark:text-neutral-400 cursor-pointer rounded-lg focus:outline-none focus:ring-2 focus:ring-brand'
// A box still holding its starting 0 reads like an empty one
const faint = (v) => (parseFloat(v) ? '' : 'text-neutral-500 dark:text-neutral-500')
const th = 'px-2 first:pl-5 last:pr-3 py-2.5 text-sm font-medium text-neutral-600 dark:text-neutral-400 border-b border-neutral-100 dark:border-neutral-800 whitespace-nowrap'
const td = 'px-2 first:pl-5 last:pr-3 py-3 align-top border-b border-neutral-100 dark:border-neutral-800'
const hint = 'mt-1 text-sm text-neutral-600 dark:text-neutral-400 tabular-nums'
const cellArea = 'field field-sm !min-h-[44px] !py-2.5 resize-none overflow-hidden'
const phoneArea = 'field !min-h-[54px] resize-none overflow-hidden'

function unitOptions(item) {
  const list = [['piece', 'pc']]
  if (!item.wood && item.area) list.push(['sqft', 'sqft'], ['sqmtr', 'sqmtr'])
  if (item.wood) list.push(['rft', 'rft'])
  if (item.wood?.cftPerPiece) list.push(['cft', 'cft'])
  return list
}

// What the rate works out to per piece, and the rate it was last sold at
function rateHints(item) {
  const lines = []
  if (item.rate_unit === 'sqft' && item.area) {
    lines.push(`${item.area.sqft} sqft/pc → ₹${((item.rate || 0) * item.area.sqft).toFixed(2)}/pc`)
  }
  if (item.rate_unit === 'sqmtr' && item.area) {
    lines.push(`${item.area.sqm.toFixed(3)} sqmtr/pc → ₹${((item.rate || 0) * item.area.sqm).toFixed(2)}/pc`)
  }
  if (item.rate_unit === 'rft' && item.wood) {
    lines.push(`${item.wood.lengthFt} ft/pc → ₹${((parseFloat(item.rate) || 0) * item.wood.lengthFt).toFixed(2)}/pc`)
  }
  if (item.rate_unit === 'cft' && item.wood?.cftPerPiece) {
    lines.push(`${item.wood.cftPerPiece.toFixed(3)} cft/pc → ₹${((parseFloat(item.rate) || 0) * item.wood.cftPerPiece).toFixed(2)}/pc`)
  }
  if (item.recalled && Number(item.rate) === Number(item.recalled.rate)) {
    lines.push(`Last: ₹${item.recalled.rate}${rateUnitSuffix(item.recalled.rate_unit)}${item.recalled.date ? ` · ${formatDate(item.recalled.date)}` : ''}`)
  }
  return lines
}

function SumRow({ label, value }) {
  return (
    <div className={sumRow}>
      <span className="min-w-0 text-neutral-600 dark:text-neutral-400 break-words">{label}</span>
      <span className="shrink-0 font-semibold text-right md:text-[17px]">{value}</span>
    </div>
  )
}

// One GST or charge box: label above it on a phone, one line on a computer
// (with what it comes to, for a percentage)
function ChargeField({ label, value, onChange, amount }) {
  return (
    <label className="block md:flex md:items-center md:gap-3 md:min-h-[45px]">
      <span className="field-label md:mb-0 md:flex-1">{label}</span>
      <input
        type="number"
        inputMode="decimal"
        min="0"
        step="0.01"
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value) || 0)}
        placeholder="0"
        className={`field md:h-9 md:px-3 md:rounded-xl md:text-base md:text-right ${amount ? 'md:w-[72px]' : 'md:w-[108px]'} ${faint(value)}`}
      />
      {amount && <span className="hidden md:block min-w-[76px] text-right text-[17px] font-semibold">{amount}</span>}
    </label>
  )
}

// Fields the browser refuses (empty required box, quantity over the stock)
function invalidControls(form, stepNo) {
  if (!form) return []
  const selector = stepNo ? `[data-step="${stepNo}"] :invalid` : ':invalid'
  return Array.from(form.querySelectorAll(selector)).filter(el => el.tagName !== 'FIELDSET')
}

const isShown = (el) => el.offsetParent !== null

export default function ChallanFormView({ f }) {
  const { formRef, items } = f
  const can = useCan()

  // Phone only: which step is on screen, the item opened for changes, More details
  const [step, setStep] = useState(1)
  const [editingId, setEditingId] = useState(null)
  const [more, setMore] = useState(false)
  // Phone only: the list to pick an item from ('stock' | 'site')
  const [pickFrom, setPickFrom] = useState(null)
  // Phone only: the opened item is a custom one that was just added
  const [newCustom, setNewCustom] = useState(false)
  // Computer only: the customer's fields are open (closed: one line and Change)
  const [custOpen, setCustOpen] = useState(!(f.isWalkin ? f.customerName : f.selectedCustomerId))
  // Phone only: open the next added item ('always' = custom item, 'unnamed' = stock item with no name yet)
  const [openNew, setOpenNew] = useState(null)
  const [seenCount, setSeenCount] = useState(items.length)
  if (items.length !== seenCount) {
    setSeenCount(items.length)
    if (items.length > seenCount && openNew) {
      const added = items[items.length - 1]
      if (openNew === 'always' || !String(added.description || '').trim()) setEditingId(String(added.id))
    }
    if (openNew) setOpenNew(null)
  }

  const editing = step === 2 && editingId ? items.find(it => String(it.id) === editingId) || null : null
  const picking = step === 2 && !editing ? pickFrom : null
  const moreOpen = step === 3 && more
  const show = (n) => (step === n ? '' : 'hidden md:block')

  const kind = f.isWalkin ? 'receipt' : 'challan'
  const flow = f.mode === 'edit' ? `Edit ${kind} ${f.challanNumber}` : `New ${kind}`
  const hasCustomer = f.isWalkin ? !!f.customerName.trim() : !!f.selectedCustomerId
  const custClosed = hasCustomer && !custOpen
  const due = Math.max(0, f.total - f.advancePaid)

  function closeItem() {
    setEditingId(null)
    setNewCustom(false)
  }

  function go(n) {
    setStep(n)
    closeItem()
    setPickFrom(null)
    setMore(false)
    window.scrollTo(0, 0)
  }

  // Phone: show the step (and the item, or More details) holding a field the
  // browser refused, then let the browser point at it
  function reveal(el) {
    const form = formRef.current
    const stepNo = Number(el.closest('[data-step]')?.getAttribute('data-step')) || step
    setStep(stepNo)
    setEditingId(el.closest('[data-item]')?.getAttribute('data-item') || null)
    setMore(!!el.closest('[data-more]'))
    setTimeout(() => {
      const shown = invalidControls(form).find(isShown)
      if (shown) shown.reportValidity()
    }, 80)
  }

  // Phone: a save attempt can hit a required box on a step that is not on
  // screen, which the browser cannot point at. Take the user there.
  useEffect(() => {
    const form = formRef.current
    if (!form) return
    let timer = null
    function onInvalid() {
      if (timer) return
      timer = setTimeout(() => {
        timer = null
        if (!isPhone()) return
        const bad = invalidControls(form)
        if (!bad.length || bad.some(isShown)) return
        const el = bad[0]
        setStep(s => Number(el.closest('[data-step]')?.getAttribute('data-step')) || s)
        setEditingId(el.closest('[data-item]')?.getAttribute('data-item') || null)
        setMore(!!el.closest('[data-more]'))
        setTimeout(() => {
          const shown = invalidControls(form).find(isShown)
          if (shown) shown.reportValidity()
        }, 80)
      }, 0)
    }
    form.addEventListener('invalid', onInvalid, true)
    return () => {
      form.removeEventListener('invalid', onInvalid, true)
      if (timer) clearTimeout(timer)
    }
  }, [formRef])

  function goNext() {
    const form = formRef.current
    if (step === 1) {
      const bad = invalidControls(form, 1)
      if (bad.length) { (bad.find(isShown) || bad[0]).reportValidity(); return }
      go(2)
      return
    }
    if (step === 2) {
      if (items.length === 0) { alert('Please add at least one item'); return }
      const unnamed = f.itemNames.enabled && items.find(it => it.inventory_id && !String(it.description || '').trim())
      if (unnamed) {
        alert('Pick or type the name to print for every stock item')
        setEditingId(String(unnamed.id))
        return
      }
      const bad = invalidControls(form, 2)
      if (bad.length) {
        const shown = bad.find(isShown)
        if (shown) shown.reportValidity()
        else reveal(bad[0])
        return
      }
      go(3)
    }
  }

  function goBack() {
    if (editing) closeItem()
    else if (picking) setPickFrom(null)
    else if (moreOpen) setMore(false)
    else if (step > 1) go(step - 1)
  }

  // Same checks the save runs (it shows the message); here only to bring the
  // step with the problem on screen
  function problemPlace() {
    if (items.length === 0) return { step: 2 }
    if (f.itemNames.enabled) {
      const unnamed = items.find(it => it.inventory_id && !String(it.description || '').trim())
      if (unnamed) return { step: 2, itemId: String(unnamed.id) }
    }
    const over = f.pendingEnabled
      ? items.find(it => it.inventory_id && (Number(it.quantity) || 0) - (Number(it.pending) || 0) > lineStock(items, it))
      : items.find(it => it.inventory_id && it.quantity > it.maxQuantity)
    if (over) return { step: 2, itemId: String(over.id) }
    return null
  }

  function onSubmit(e) {
    // Phone: Enter on the keyboard before the last step moves on, it does not save
    if (isPhone() && (step !== 3 || moreOpen)) {
      e.preventDefault()
      if (editing) closeItem()
      else if (picking) setPickFrom(null)
      else if (moreOpen) setMore(false)
      else goNext()
      return
    }
    const place = problemPlace()
    if (place) {
      setStep(place.step)
      setEditingId(place.itemId || null)
      setMore(false)
    }
    f.handleSubmit(e)
  }

  function addStock(value) {
    if (!value) return
    if (isPhone()) setOpenNew('unnamed')
    setNewCustom(false)
    if (hasCustomer) setCustOpen(false)
    f.addInventoryItem(value)
  }

  function addCustom() {
    if (isPhone()) { setOpenNew('always'); setNewCustom(true) }
    if (hasCustomer) setCustOpen(false)
    f.addCustomItem()
  }

  // Phone: picking a customer moves straight on to the items
  function pickCustomer(id) {
    if (id !== f.selectedCustomerId) f.handleCustomerChange(id)
    go(2)
  }

  function openPicker(from) {
    setPickFrom(from)
    window.scrollTo(0, 0)
  }

  // Phone: the − and + beside an item
  function bump(item, by) {
    const now = Number(item.quantity) || 0
    const next = Math.round((now + by) * 1000) / 1000
    if (next < (item.inventory_id ? 1 : 0.001)) return
    // More than the stock: only where the business keeps the rest pending
    const keepsPending = f.pendingEnabled && !item.pending_item_id
    if (by > 0 && item.inventory_id && !keepsPending && item.maxQuantity > 0 && next > item.maxQuantity) return
    f.updateItem(item.id, 'quantity', next)
  }

  // (editing counts what this challan already holds, so it is not the stock figure)
  const stockLine = (item) => `${f.multiWarehouse && item.warehouseName ? `${item.warehouseName} · ` : ''}${item.maxQuantity} ${f.mode === 'edit' ? 'available' : 'in stock'}`

  // A stock option as a row: name, then stock and the rate it would start at
  const stockById = useMemo(() => new Map(f.inventory.map(i => [i.id, i])), [f.inventory])
  function describeStock(option) {
    const { inventoryId, pickedName } = f.itemNames.parsePick(option.value)
    const inv = stockById.get(inventoryId)
    const real = realItemName(inv)
    const last = f.recallRate(inventoryId, f.itemNames.startName(inv, pickedName).description)
    const unit = last && resolveRateUnit(last.rate_unit, { area: parseArea(inv.measurement), wood: parseWood(pickedName) || parseWood(real) })
    return {
      title: pickedName || real,
      sub: [
        pickedName && real,
        f.multiWarehouse && inv.warehouse?.name,
        `${inv.quantity} in stock`,
        last && `₹${last.rate}${rateUnitSuffix(unit) || '/pc'}`,
      ].filter(Boolean).join(', '),
      added: items.some(it => it.inventory_id === inventoryId),
    }
  }

  function describeCustomer({ customer: c }) {
    const due = can('customers.ledger')
      ? (Number(c.total_billed) || 0) - (Number(c.total_returned) || 0) - (Number(c.total_paid) || 0)
      : 0
    return {
      title: c.name,
      sub: c.area || c.city || c.phone,
      value: due >= 1 ? '₹' + Math.round(due).toLocaleString('en-IN') : null,
      valueHint: 'due',
    }
  }

  // --- Pieces used in more than one place ---

  function descriptionBox(item, className) {
    return item.inventory_id ? (
      <DescriptionSuggest
        inputRef={(el) => f.focusNewItem(el, item.id)}
        value={item.description}
        onChange={(v) => f.updateItem(item.id, 'description', v)}
        onPick={(s) => f.updateItem(item.id, 'description', s.description)}
        suggestions={f.itemNames.lineSuggestions(item)}
        showAllOnFocus={f.itemNames.enabled}
        placeholder={f.itemNames.enabled ? 'Pick or type the name to print' : undefined}
        caption={f.itemNames.stockCaption(item)}
        // An empty name is caught on save with a clear message (the copy of this
        // box that is not on screen would block the browser's own check silently)
        required={!(f.itemNames.enabled && item.inventory_id)}
        onInput={autoGrowTextarea}
        className={className}
      />
    ) : (
      <DescriptionSuggest
        inputRef={(el) => f.focusNewItem(el, item.id)}
        value={item.description}
        onChange={(v) => f.updateItem(item.id, 'description', v)}
        onPick={(s) => f.applySuggestion(item.id, s)}
        suggestions={f.rateHistory?.suggestions || []}
        onInput={autoGrowTextarea}
        className={className}
      />
    )
  }

  function quantityInput(item, className) {
    return (
      <input
        type="number"
        min={item.inventory_id ? '1' : '0.001'}
        step={item.inventory_id ? '1' : '0.001'}
        max={f.pendingEnabled && !item.pending_item_id ? undefined : item.maxQuantity || undefined}
        value={item.quantity}
        onChange={(e) => f.updateItem(item.id, 'quantity', (item.inventory_id ? parseInt(e.target.value) : parseFloat(e.target.value)) || 0)}
        className={className}
        required
      />
    )
  }

  // How much of a part-pending line leaves with the customer today
  const goingNow = (item) => item.pending > 0
    ? `${formatQty(deliveredQty({ quantity: item.quantity, pending_quantity: item.pending }))} going now` : null

  function pendingInput(item, className) {
    return (
      <input
        type="number"
        inputMode="numeric"
        min="0"
        max={item.quantity || undefined}
        step="any"
        value={item.pending || ''}
        placeholder="0"
        aria-label="Pending quantity"
        onChange={(e) => f.updateItem(item.id, 'pending', Math.max(0, parseInt(e.target.value) || 0))}
        className={className}
      />
    )
  }

  function rateInput(item, className) {
    return (
      <input
        type="number"
        min="0"
        step="0.01"
        value={item.rate}
        onChange={(e) => f.updateItem(item.id, 'rate', parseFloat(e.target.value) || 0)}
        className={`${className} ${faint(item.rate)}`}
      />
    )
  }

  function discountInput(item, className) {
    return (
      <input
        type="number"
        min="0"
        step="0.01"
        value={item.discount_value}
        onChange={(e) => f.updateItem(item.id, 'discount_value', e.target.value)}
        placeholder="0"
        className={`${className} ${faint(item.discount_value)}`}
      />
    )
  }

  function siteSelect() {
    return (
      <SearchableSelect
        value={f.selectedSiteId}
        onChange={f.handleSiteChange}
        disabled={!f.selectedCustomerId || f.sites.length === 0}
        clearable
        placeholder="Search site"
        options={f.sites.map(site => ({
          value: site.id,
          label: `${site.address}${site.flat_number ? ` (${site.flat_number})` : ''}`,
        }))}
      />
    )
  }

  function stockSelect(placeholder) {
    return (
      <SearchableSelect
        value=""
        onChange={addStock}
        placeholder={placeholder}
        options={f.inventoryOptions}
      />
    )
  }

  const showSites = !f.isWalkin && f.sitesEnabled
  const showSiteItems = !f.isWalkin && f.selectedSiteId && f.siteProductOptions.length > 0

  // Address goes with the name for a walk-in, under More details otherwise
  const addressFields = (
    <>
      <label className="block">
        <span className="field-label">{f.isWalkin || !f.sitesEnabled ? 'Address (optional)' : 'Site address'}</span>
        <input
          type="text"
          value={f.siteAddress}
          onChange={(e) => {
            f.setSiteAddress(e.target.value)
            if (f.selectedSiteId) f.setSelectedSiteId('')
          }}
          placeholder={f.isWalkin || !f.sitesEnabled ? '' : 'Filled from the site, or type it'}
          className="field"
        />
      </label>
      <div className="md:self-end">
        <ToggleCard
          title={f.isWalkin || !f.sitesEnabled ? 'Address in Hindi' : 'Site address in Hindi'}
          hint="On the printed copy"
          checked={f.siteAddressInHindi}
          onChange={f.setSiteAddressInHindi}
        />
      </div>
    </>
  )

  function notesField(className) {
    return (
      <label className={className}>
        <span className="field-label">Notes (optional)</span>
        <textarea
          value={f.internalNotes}
          onChange={(e) => f.setInternalNotes(e.target.value)}
          rows={3}
          placeholder="Delivery instructions, special pricing"
          className="field"
        />
        <span className="block mt-1.5 text-[15px] text-neutral-600 dark:text-neutral-400">For your team only. Never printed.</span>
      </label>
    )
  }

  const site = f.selectedSiteId ? f.sites.find(x => x.id === f.selectedSiteId) : null
  const siteName = (x) => `${x.address}${x.flat_number ? ` (${x.flat_number})` : ''}`
  const custLine = site ? `Site: ${siteName(site)}` : [f.phone, f.siteAddress].filter(Boolean).join(', ')

  const savedWalkins = f.isWalkin && f.saveWalkinCustomers && !hasCustomer
    ? (f.customers || []).filter(c => c.is_walkin).slice(0, 6)
    : []

  // Phone: a few sites as chips, more in a search box
  function siteChoice() {
    if (!f.selectedCustomerId || f.sites.length > 8) return siteSelect()
    return (
      <div className="chips">
        <button type="button" className="chip" aria-pressed={!f.selectedSiteId} onClick={() => f.handleSiteChange('')}>None</button>
        {f.sites.map(x => (
          <button key={x.id} type="button" className="chip" aria-pressed={f.selectedSiteId === x.id} onClick={() => f.handleSiteChange(x.id)}>
            {siteName(x)}
          </button>
        ))}
      </div>
    )
  }

  // What the More details row holds, e.g. "Site, salesperson, date, number, print header"
  const moreList = [showSites && 'site', 'salesperson', 'date', 'number', f.letterheads.length > 0 && 'print header'].filter(Boolean).join(', ')
  const moreSummary = moreList.charAt(0).toUpperCase() + moreList.slice(1)

  // --- Phone header: the title follows the step ---
  let title = 'Who is it for?'
  let sub = `${flow}, step 1 of 3`
  if (step === 2) {
    title = f.customerName || (f.isWalkin ? 'Walk-in receipt' : 'Items')
    sub = `${flow}, step 2 of 3`
    if (editing) {
      const inv = editing.inventory_id ? stockById.get(editing.inventory_id) : null
      title = newCustom ? 'Custom item' : editing.description || (inv ? realItemName(inv) : editing.inventory_id ? 'Stock item' : 'Custom item')
      sub = editing.inventory_id ? stockLine(editing) : newCustom ? null : flow
    } else if (picking) {
      title = picking === 'stock' ? 'Pick from stock' : 'Site laminates'
      sub = f.customerName || flow
    }
  } else if (step === 3) {
    title = moreOpen ? 'More details' : 'Total'
    sub = moreOpen ? (f.customerName || flow) : `${flow}, step 3 of 3`
  }
  const atStart = step === 1

  // Computer from 1440px: the stock list is open at the side, so the search box
  // above the items goes
  const wide = f.inventoryEnabled
  const notWide = wide ? 'min-[1440px]:hidden' : ''


  const customerOptions = (f.customers || []).map(c => ({ value: c.id, label: c.name || '', customer: c }))
  // Names this stock item can be billed under
  const names = editing ? f.itemNames.lineSuggestions(editing) : []

  const gstOnChargesToggle = (
    <ToggleCard
      title="Apply GST after transport and labour"
      checked={f.taxIncludesCharges}
      onChange={f.setTaxIncludesCharges}
    />
  )
  const roundOffRow = Math.abs(f.roundOff) >= 0.01
    ? <SumRow label="Round off" value={`${f.roundOff >= 0 ? '+' : '−'} ₹${Math.abs(f.roundOff).toFixed(2)}`} />
    : null

  return (
    <form ref={formRef} onSubmit={onSubmit} onKeyDown={f.handleEnterNav}>
      <div className="hidden md:block">
        <ScreenHeader title={f.mode === 'edit' ? flow : `${flow} ${f.challanNumber}`}>
          <button type="button" onClick={f.cancel} className="btn btn-secondary">Cancel</button>
        </ScreenHeader>
      </div>
      <header className="md:hidden flex items-center gap-2 min-h-[48px] mb-4">
        {atStart ? (
          <Link href={f.backHref} aria-label="Back" className="btn-icon-plain -ml-3">
            <ChevronLeft size={26} />
          </Link>
        ) : (
          <button type="button" onClick={goBack} aria-label="Back" className="btn-icon-plain -ml-3">
            <ChevronLeft size={26} />
          </button>
        )}
        <div className="flex-1 min-w-0">
          <h1 className="page-title">{title}</h1>
          {sub && <p className="page-sub">{sub}</p>}
        </div>
      </header>

      {f.notice}

      <div
        className={`md:grid md:gap-[18px] md:items-start xl:grid-rows-[auto_1fr] xl:grid-cols-[minmax(0,1fr)_323px] ${wide ? 'min-[1440px]:grid-cols-[316px_minmax(0,1fr)_323px]' : ''}`}
      >
        {/* Wide computer: the stock list, always open */}
        {wide && (
          <section className="hidden min-[1440px]:flex flex-col col-start-1 row-start-1 row-span-2 sticky top-[142px] h-[calc(100dvh-166px)] min-h-[420px] card px-5 pt-4 pb-3">
            <h2 className={`${cardTitle} mb-4`}>Pick from stock</h2>
            <PickList
              options={f.inventoryOptions}
              onPick={addStock}
              describe={describeStock}
              placeholder="Company, size or thickness"
              withAdd
              plain
              scroll
            />
          </section>
        )}

        <div className={`md:flex md:flex-col md:gap-[18px] min-w-0 xl:col-start-1 xl:row-start-1 ${wide ? 'min-[1440px]:col-start-2' : ''}`}>
          {/* ---------- Step 1: who it is for ---------- */}
          <section data-step="1" className={`${show(1)} ${deskCard} ${custClosed ? 'md:py-0' : ''}`}>
            {/* Computer: the chosen customer on one line */}
            {custClosed && (
              <div className="hidden md:flex items-center gap-3.5 min-h-[70px] py-2">
                <User size={22} className="shrink-0" />
                <span className="flex-1 min-w-0 flex flex-col">
                  <span className="row-title">{f.customerName}</span>
                  {custLine && <span className="row-sub">{custLine}</span>}
                </span>
                <button type="button" onClick={() => setCustOpen(true)} className="link min-h-[44px]">Change</button>
              </div>
            )}

            <div className={custClosed ? 'md:hidden' : ''}>
              <h2 className={`${cardTitle} mb-3`}>Customer</h2>
              {f.showWalkinToggle && (
                <div className="chips mb-4">
                  <button type="button" className="chip" aria-pressed={!f.isWalkin} onClick={() => { setCustOpen(true); f.pickExisting() }}>
                    My customers
                  </button>
                  <button type="button" className="chip" aria-pressed={f.isWalkin} onClick={() => { setCustOpen(true); f.pickWalkin() }}>
                    Walk-in receipt
                  </button>
                </div>
              )}

              {f.isWalkin ? (
                <div className="flex flex-col gap-4 md:grid md:grid-cols-2">
                  <WalkinCustomerFields
                    enabled={f.saveWalkinCustomers}
                    customers={f.customers || []}
                    customerName={f.customerName}
                    onNameChange={f.setCustomerName}
                    phone={f.phone}
                    onPhoneChange={f.setPhone}
                    selectedCustomerId={f.walkinCustomerId}
                    onSelectCustomer={f.selectWalkinCustomer}
                  />
                  {addressFields}
                  {savedWalkins.length > 0 && (
                    <div className="md:hidden">
                      <h2 className={groupTitle}>Saved walk-in customers</h2>
                      <div className="list-card">
                        {savedWalkins.map(c => (
                          <button key={c.id} type="button" onClick={() => f.selectWalkinCustomer(c)} className="row flex-col !items-start justify-center !gap-px text-left">
                            <span className="row-title">{c.name}</span>
                            <span className="row-sub">{c.phone || 'Tap to use'}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {/* Phone: the customers as a list */}
                  <div className="md:hidden flex flex-col gap-4">
                    {f.selectedCustomerId && (
                      <div className="list-card">
                        <div className="row">
                          <span className="flex-1 min-w-0 flex flex-col gap-px">
                            <span className="row-title">{f.customerName}</span>
                            {f.phone && <span className="row-sub tabular-nums">{f.phone}</span>}
                          </span>
                          <span className="shrink-0 text-[15px] status-ok">Selected</span>
                        </div>
                      </div>
                    )}
                    <PickList
                      options={customerOptions}
                      onPick={pickCustomer}
                      describe={describeCustomer}
                      placeholder="Search customer"
                      emptyText="No customer found"
                      lead={f.mode === 'create' && items.length === 0 && can('customers.create') && (
                        <Link href="/dashboard/customers/new" className="flex flex-col justify-center gap-px min-h-[64px] py-[9px]">
                          <span className="row-title">Add new customer</span>
                          <span className="row-sub">Save their details</span>
                        </Link>
                      )}
                    />
                  </div>
                  <div className="hidden md:grid md:grid-cols-2 gap-4">
                    <div>
                      <span className="field-label">Customer</span>
                      <SearchableSelect
                        value={f.selectedCustomerId}
                        onChange={(v) => { setCustOpen(true); f.handleCustomerChange(v) }}
                        required
                        placeholder="Search customer"
                        options={customerOptions}
                      />
                    </div>
                    {showSites && (
                      <div>
                        <span className="field-label">Site (optional)</span>
                        {siteSelect()}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </section>

          {/* ---------- Step 2: items ---------- */}
          <section data-step="2" className={`${show(2)} ${deskCard} md:!px-0`}>
            <h2 className={`${cardTitle} mb-3 px-5`}>Items</h2>

            {/* Phone: pick from a list */}
            {picking && (
              <div className="md:hidden">
                {picking === 'stock' ? (
                  <PickList
                    key="stock"
                    options={f.inventoryOptions}
                    onPick={addStock}
                    describe={describeStock}
                    placeholder="Search any item"
                    withAdd
                  />
                ) : (
                  <PickList
                    key="site"
                    options={f.siteProductOptions}
                    onPick={f.addSiteProduct}
                    describe={(o) => ({ title: o.model, sub: o.room, added: items.some(it => it.description === `${o.model} (${o.room})`) })}
                    placeholder="Search site laminates"
                    withAdd
                  />
                )}
              </div>
            )}

            {/* Phone: one item opened for changes */}
            {editing && (
              <div data-item={String(editing.id)} className="md:hidden flex flex-col gap-4">
                <div>
                  <span className="field-label">{editing.inventory_id ? 'Name on the bill' : 'Description'}</span>
                  {editing.inventory_id && names.length > 0 && (
                    <div className="chips mt-1 mb-2.5">
                      {names.map(n => (
                        <button
                          key={n.description}
                          type="button"
                          className="chip"
                          aria-pressed={sameName(n.description, editing.description)}
                          onClick={() => f.updateItem(editing.id, 'description', n.description)}
                        >
                          {n.description}
                        </button>
                      ))}
                    </div>
                  )}
                  {descriptionBox(editing, phoneArea)}
                </div>
                <label className="block">
                  <span className="field-label">Quantity</span>
                  {quantityInput(editing, 'field')}
                </label>
                {f.pendingEnabled && editing.inventory_id && !editing.pending_item_id && (
                  <label className="block">
                    <span className="field-label">Keep pending (deliver later)</span>
                    {pendingInput(editing, 'field')}
                    {goingNow(editing) && <span className="block mt-1.5 text-[15px] status-warn tabular-nums">{goingNow(editing)}</span>}
                  </label>
                )}
                {f.pendingEnabled && editing.pending_item_id && (
                  <p className="status-warn">From pending</p>
                )}
                <div>
                  <label className="block">
                    <span className="field-label">Rate</span>
                    {rateInput(editing, 'field')}
                  </label>
                  {rateHints(editing).map(line => <p key={line} className={hint}>{line}</p>)}
                </div>
                {(editing.area || editing.wood) ? (
                  <div>
                    <h2 className={groupTitle}>Rate is per</h2>
                    <div className="chips">
                      {unitOptions(editing).map(([value, label]) => (
                        <button
                          key={value}
                          type="button"
                          className="chip"
                          aria-pressed={editing.rate_unit === value}
                          onClick={() => f.updateItem(editing.id, 'rate_unit', value)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
                <label className="block">
                  <span className="field-label">Discount</span>
                  {discountInput(editing, 'field')}
                </label>
                <div>
                  <h2 className={groupTitle}>Discount in</h2>
                  <div className="chips">
                    <button type="button" className="chip" aria-pressed={editing.discount_type !== 'percentage'} onClick={() => f.updateItem(editing.id, 'discount_type', 'amount')}>₹</button>
                    <button type="button" className="chip" aria-pressed={editing.discount_type === 'percentage'} onClick={() => f.updateItem(editing.id, 'discount_type', 'percentage')}>%</button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => { f.removeItem(editing.id); closeItem() }}
                  className="h-[50px] w-full rounded-full text-[17px] font-semibold bg-[#FBEAE7] text-[#B42318] dark:bg-red-500/15 dark:text-red-400"
                >
                  Remove item
                </button>
              </div>
            )}

            <div className={`${editing || picking ? 'hidden md:flex' : 'flex'} flex-col gap-4`}>
              {/* Phone: the ways to add an item, under the list */}
              <div className="order-2 md:hidden grid grid-cols-2 gap-2.5">
                {f.inventoryEnabled && (
                  <button type="button" onClick={() => openPicker('stock')} className={addButton}>From stock</button>
                )}
                <button type="button" onClick={addCustom} className={addButton}>Custom item</button>
                {showSiteItems && (
                  <button type="button" onClick={() => openPicker('site')} className={addButton}>From site laminates</button>
                )}
              </div>

              {/* Phone: the site here too, so its laminates can be the first items */}
              {showSites && f.sites.length > 0 && (
                <div className="order-3 md:hidden">
                  <h2 className={groupTitle}>Site (optional)</h2>
                  {siteChoice()}
                </div>
              )}

              {/* Computer: above the table */}
              <div className={`hidden md:flex gap-3 items-end px-5 ${showSiteItems ? '' : notWide}`}>
                {f.inventoryEnabled && (
                  <div className={`flex-1 min-w-0 ${notWide}`}>
                    <span className="field-label">From stock</span>
                    {stockSelect('Search stock item')}
                  </div>
                )}
                {showSiteItems && (
                  <div className="flex-1 min-w-0">
                    <span className="field-label">From site laminates</span>
                    <SearchableSelect
                      value=""
                      onChange={(v) => { if (v) f.addSiteProduct(v) }}
                      placeholder="Search site laminates"
                      options={f.siteProductOptions.map(({ value, label }) => ({ value, label }))}
                    />
                  </div>
                )}
                <button type="button" onClick={addCustom} className={`btn btn-secondary h-[54px] shrink-0 ${notWide}`}>
                  <Plus size={20} />
                  Custom item
                </button>
              </div>

              <div className="order-1 md:order-none">
                {items.length === 0 ? (
                  <p className="text-neutral-600 dark:text-neutral-400 py-2 md:px-5">
                    {f.inventoryEnabled ? 'No items yet. Add one from stock, or a custom item.' : 'No items yet. Add a custom item.'}
                  </p>
                ) : (
                  <>
                    {/* Phone: list of items */}
                    <div className="md:hidden flex flex-col gap-2.5">
                      <h2 className="section-title">Tap an item to change its rate or discount</h2>
                      <div className="list-card">
                        {items.map((item) => {
                          const name = String(item.description || '').trim()
                          const discount = parseFloat(item.discount_value) > 0
                            ? `, ${item.discount_type === 'percentage' ? `${item.discount_value}%` : `₹${item.discount_value}`} off`
                            : ''
                          return (
                            <div key={item.id} className="flex items-center gap-1.5 min-h-[72px] py-1">
                              <button
                                type="button"
                                onClick={() => setEditingId(String(item.id))}
                                className="flex-1 min-w-0 min-h-[60px] flex flex-col justify-center gap-px text-left"
                              >
                                {name
                                  ? <span className="row-title">{name}</span>
                                  : <span className="row-title status-warn">{item.inventory_id ? 'Pick the name to print' : 'Add a description'}</span>}
                                <span className="row-sub tabular-nums">
                                  ₹{item.rate || 0}{rateUnitSuffix(item.rate_unit) || '/pc'}{discount}
                                </span>
                                {f.pendingEnabled && item.pending > 0 && (
                                  <span className="text-[15px] status-warn tabular-nums">{formatQty(item.pending)} pending, {goingNow(item)}</span>
                                )}
                                {f.pendingEnabled && item.pending_item_id && (
                                  <span className="text-[15px] status-warn">From pending</span>
                                )}
                              </button>
                              <div className="shrink-0 flex items-center">
                                <button type="button" onClick={() => bump(item, -1)} aria-label={`One less ${name || 'item'}`} className={stepButton}>
                                  <Minus size={20} />
                                </button>
                                <span className="min-w-[36px] px-1 text-center text-xl font-semibold tabular-nums">{item.quantity}</span>
                                <button type="button" onClick={() => bump(item, 1)} aria-label={`One more ${name || 'item'}`} className={stepButton}>
                                  <Plus size={20} />
                                </button>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>

                    {/* Computer: table of items */}
                    <div className="hidden md:block">
                      <table className="w-full table-fixed tabular-nums">
                        <thead>
                          <tr>
                            <th className={`${th} text-left`}>Item</th>
                            <th className={`${th} text-center w-[76px]`}>Qty</th>
                            <th className={`${th} text-center w-[156px]`}>Rate</th>
                            <th className={`${th} text-center w-[124px]`}>Discount</th>
                            <th className={`${th} text-right w-[104px]`}>Amount</th>
                            <th className={`${th} w-14`}><span className="sr-only">Remove</span></th>
                          </tr>
                        </thead>
                        <tbody>
                          {items.map((item) => (
                            <tr key={item.id} data-item={String(item.id)}>
                              <td className={td}>
                                {descriptionBox(item, cellArea)}
                                {item.inventory_id ? <p className={hint}>{stockLine(item)}</p> : null}
                              </td>
                              <td className={td}>
                                {quantityInput(item, 'field field-sm !px-1.5 text-center')}
                                {f.pendingEnabled && item.inventory_id && !item.pending_item_id && (
                                  <label className="mt-1.5 block">
                                    <span className="block text-sm status-warn font-normal mb-1">Keep pending</span>
                                    {pendingInput(item, 'field field-sm')}
                                    {goingNow(item) && <span className="block mt-1 text-sm status-warn font-normal tabular-nums">{goingNow(item)}</span>}
                                  </label>
                                )}
                                {f.pendingEnabled && item.pending_item_id && (
                                  <p className="mt-1 text-sm status-warn">From pending</p>
                                )}
                              </td>
                              <td className={td}>
                                <div className="flex gap-1 items-center">
                                  {rateInput(item, 'field field-sm !px-1.5 text-center min-w-0 flex-1')}
                                  {(item.area || item.wood) ? (
                                    <select
                                      value={item.rate_unit}
                                      onChange={(e) => f.updateItem(item.id, 'rate_unit', e.target.value)}
                                      className={`${unitSelect} w-[70px]`}
                                      title="Rate unit"
                                    >
                                      {unitOptions(item).map(([value, label]) => (
                                        <option key={value} value={value}>/{label}</option>
                                      ))}
                                    </select>
                                  ) : <span className="shrink-0 text-neutral-600 dark:text-neutral-400">/pc</span>}
                                </div>
                                {rateHints(item).map(line => <p key={line} className={hint}>{line}</p>)}
                              </td>
                              <td className={td}>
                                <div className="flex gap-1">
                                  <select
                                    value={item.discount_type}
                                    onChange={(e) => f.updateItem(item.id, 'discount_type', e.target.value)}
                                    className={`${unitSelect} w-10`}
                                    title="Discount type"
                                  >
                                    <option value="amount">₹</option>
                                    <option value="percentage">%</option>
                                  </select>
                                  {discountInput(item, 'field field-sm !px-1.5 text-center min-w-0 flex-1')}
                                </div>
                              </td>
                              <td className={`${td} pt-[22px] text-right font-semibold`}>
                                {money(item.amount)}
                              </td>
                              <td className={td}>
                                <button
                                  type="button"
                                  onClick={() => f.removeItem(item.id)}
                                  aria-label="Remove item"
                                  className="btn-icon-plain text-red-700 dark:text-red-400"
                                >
                                  <Trash2 size={18} />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>

              {/* Computer: add the next item right under the last row */}
              <div className={`hidden ${items.length > 0 ? 'md:flex' : wide ? 'min-[1440px]:flex' : ''} items-center gap-3 px-5`}>
                {f.inventoryEnabled && <div className={`flex-1 min-w-0 ${notWide}`}>{stockSelect('Add from stock')}</div>}
                <button type="button" onClick={addCustom} className="btn btn-secondary shrink-0">
                  <Plus size={20} />
                  Custom item
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* ---------- Step 3: total ---------- */}
        <div data-step="3" className={`${step === 3 ? 'block' : 'hidden'} md:contents`}>
          <section className={`${moreOpen ? 'hidden md:flex' : 'flex'} flex-col gap-4 min-w-0 tabular-nums ${deskCard} md:order-3 xl:order-none xl:col-start-2 xl:row-start-1 xl:row-span-2 ${wide ? 'min-[1440px]:col-start-3' : ''}`}>
            <div className="md:hidden flex flex-col gap-1.5">
              <span className="text-neutral-600 dark:text-neutral-400">{f.customerName || (f.isWalkin ? 'Walk-in receipt' : 'Challan')}</span>
              <span className="text-[42px] font-semibold leading-none tracking-[-0.03em]">{money(f.total)}</span>
            </div>
            <h2 className={cardTitle}>Total</h2>

            {/* Phone: what the total is made of */}
            <div className="md:hidden list-card">
              {items.map(item => (
                <SumRow key={item.id} label={`${item.quantity} × ${item.description || 'Item'}`} value={money(item.amount)} />
              ))}
              <SumRow label="Subtotal" value={money(f.subtotal)} />
              {f.isIgst ? (
                <SumRow label={`IGST ${f.igstPercentage}%`} value={money(f.igstAmount)} />
              ) : (
                <>
                  <SumRow label={`CGST ${f.cgstPercentage}%`} value={money(f.cgstAmount)} />
                  <SumRow label={`SGST ${f.sgstPercentage}%`} value={money(f.sgstAmount)} />
                </>
              )}
              {f.transportCharges > 0 && <SumRow label="Transport" value={money(f.transportCharges)} />}
              {f.labourCharges > 0 && <SumRow label="Labour" value={money(f.labourCharges)} />}
              {f.lumpsumDiscount > 0 && <SumRow label="Lumpsum discount" value={`− ${money(f.lumpsumDiscount)}`} />}
              {roundOffRow}
            </div>

            {/* GST and charges. Phone: after the payment. Computer: the lines of the total. */}
            <div className="order-2 md:order-none flex flex-col gap-4 md:gap-0 md:divide-y md:divide-neutral-100 dark:md:divide-neutral-800">
              <div className="hidden md:block"><SumRow label="Items" value={money(f.subtotal)} /></div>
              {f.showTaxMode && (
                <div className="md:py-2">
                  <h2 className={`${groupTitle} md:hidden`}>GST</h2>
                  <TaxModeSwitch value={f.taxMode} onChange={f.changeTaxMode} />
                </div>
              )}
              {f.isIgst ? (
                <ChargeField label="IGST %" value={f.igstPercentage} onChange={f.setIgstPercentage} amount={money(f.igstAmount)} />
              ) : (
                <div className="grid grid-cols-2 gap-3 md:block md:divide-y md:divide-neutral-100 dark:md:divide-neutral-800">
                  <ChargeField label="CGST %" value={f.cgstPercentage} onChange={f.setCgstPercentage} amount={money(f.cgstAmount)} />
                  <ChargeField label="SGST %" value={f.sgstPercentage} onChange={f.setSgstPercentage} amount={money(f.sgstAmount)} />
                </div>
              )}
              <div className="order-last md:hidden">{gstOnChargesToggle}</div>
              <ChargeField label="Transport" value={f.transportCharges} onChange={f.setTransportCharges} />
              <ChargeField label="Labour" value={f.labourCharges} onChange={f.setLabourCharges} />
              <ChargeField label="Lumpsum discount" value={f.lumpsumDiscount} onChange={f.setLumpsumDiscount} />
              <div className="hidden md:block">{roundOffRow}</div>
            </div>
            <span className="hidden md:block text-[42px] font-semibold leading-none tracking-[-0.03em]">{money(f.total)}</span>

            <div className="order-1 md:order-none flex flex-col gap-4 md:gap-3.5">
              <label className="block">
                <span className="field-label"><span className="md:hidden">Paid now</span><span className="hidden md:inline">Advance paid</span></span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  max={f.total}
                  value={f.advancePaid}
                  onChange={(e) => f.setAdvancePaid(parseFloat(e.target.value) || 0)}
                  placeholder="0"
                  className={`field ${faint(f.advancePaid)}`}
                />
              </label>
              <div>
                <h2 className={`${groupTitle} md:sr-only`}>Paid by</h2>
                <div className="chips md:gap-1.5">
                  {PAY_METHODS.map(method => (
                    <button
                      key={method}
                      type="button"
                      className={`chip md:text-sm md:px-3.5 ${f.advancePaymentMethod === method ? '' : 'md:bg-[#F5F5F5] md:border-transparent dark:md:bg-white/10'}`}
                      aria-pressed={f.advancePaymentMethod === method}
                      onClick={() => f.setAdvancePaymentMethod(method)}
                    >
                      {method}
                    </button>
                  ))}
                </div>
              </div>
              <div className="hidden md:flex items-center justify-between gap-4 min-h-[32px]">
                <span className="text-neutral-600 dark:text-neutral-400">Still to pay</span>
                <span className={`text-[17px] ${due > 0.001 ? 'status-bad' : 'status-ok'}`}>{money(due)}</span>
              </div>
              <button
                type="submit"
                title="Alt+S"
                disabled={f.isSubmitting || items.length === 0}
                className="btn btn-primary btn-lg w-full hidden md:inline-flex"
              >
                {f.isSubmitting ? f.savingLabel : <><Check size={20} />{f.saveLabel}</>}
              </button>
            </div>

            {/* Phone: opens the details below on their own */}
            <button
              type="button"
              onClick={() => { setMore(true); window.scrollTo(0, 0) }}
              className="order-3 md:hidden card flex flex-col justify-center gap-px min-h-[64px] px-4 py-2.5 text-left"
            >
              <span className="row-title">More details</span>
              <span className="row-sub">{moreSummary}</span>
            </button>
            {notesField('order-3 block md:hidden')}
          </section>

          {/* More details (phone: opened from the row above; computer: always shown) */}
          <section data-more className={`${moreOpen ? 'flex' : 'hidden'} flex-col gap-4 md:grid md:grid-cols-2 min-w-0 ${deskCard} xl:col-start-1 xl:row-start-2 ${wide ? 'min-[1440px]:col-start-2' : ''}`}>
            <h2 className={`${cardTitle} md:col-span-2`}>Details</h2>

            {showSites && (
              <div className="md:hidden">
                <h2 className={groupTitle}>Site</h2>
                {siteChoice()}
              </div>
            )}

            <div>
              <span className="field-label">Salesperson</span>
              {f.salespersonsEnabled ? (
                <SalespersonPicker
                  salespersons={f.salespersons}
                  value={f.salespersonIds}
                  onChange={f.setSalespersonIds}
                  legacyText={f.salesperson}
                  onLegacyChange={f.setSalesperson}
                  canAdd={f.canAddSalesperson}
                />
              ) : (
                <input
                  type="text"
                  value={f.salesperson}
                  onChange={(e) => f.setSalesperson(e.target.value)}
                  placeholder={f.sitesEnabled ? 'Filled from the site, or type it' : ''}
                  aria-label="Salesperson"
                  className="field"
                />
              )}
            </div>

            {f.letterheads.length > 0 && (
              <div className="min-w-0">
                <h2 className={groupTitle}>Print header</h2>
                <div className="chips">
                  <button type="button" className="chip" aria-pressed={!f.letterheadId} onClick={() => f.setLetterheadId('')}>Main</button>
                  {f.letterheads.map(lh => (
                    <button key={lh.id} type="button" className="chip" aria-pressed={f.letterheadId === lh.id} onClick={() => f.setLetterheadId(lh.id)}>
                      {lh.business_name} ({lh.label})
                    </button>
                  ))}
                </div>
                <span className="block mt-1.5 text-[15px] text-neutral-600 dark:text-neutral-400">Shop name printed on this {kind}</span>
              </div>
            )}

            <label className="block">
              <span className="field-label">{f.isWalkin ? 'Receipt number' : 'Challan number'}</span>
              <input
                type="text"
                value={f.challanNumber}
                onChange={(e) => f.setChallanNumber(e.target.value)}
                required
                className="field tabular-nums"
              />
              <span className="block mt-1.5 text-[15px] text-neutral-600 dark:text-neutral-400">Set automatically. Change it only if you need a specific number.</span>
            </label>

            <label className="block">
              <span className="field-label">Date</span>
              <input
                type="date"
                value={f.date}
                onChange={(e) => f.setDate(e.target.value)}
                required
                className="field"
              />
            </label>

            {!f.isWalkin && (
              <>
                <label className="block">
                  <span className="field-label">Phone number</span>
                  <input
                    type="text"
                    value={f.phone}
                    readOnly
                    className="field bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400 cursor-not-allowed"
                  />
                </label>
                <label className="block">
                  <span className="field-label">Additional phone</span>
                  <input
                    type="text"
                    inputMode="tel"
                    value={f.additionalPhone}
                    onChange={(e) => f.setAdditionalPhone(e.target.value)}
                    className="field"
                  />
                </label>
                {addressFields}
              </>
            )}

            {f.hasItemDiscount && (
              <ToggleCard
                title="Show discounted rate column"
                hint="On the printed copy"
                checked={f.showDiscountedRate}
                onChange={f.setShowDiscountedRate}
              />
            )}
            <div className="hidden md:block">{gstOnChargesToggle}</div>
            {notesField('hidden md:block col-span-2')}
          </section>
        </div>
      </div>

      {/* Phone: running figure and the way on. Until a customer is picked, the list itself is the way on. */}
      {!(step === 1 && !f.isWalkin && !hasCustomer) && (
        <div className="action-bar md:hidden">
          {(step === 2 || (step === 3 && !moreOpen)) && !newCustom && (
            <div className="flex items-baseline justify-between gap-4">
              <span className="text-neutral-600 dark:text-neutral-400">
                {step === 3 ? 'Still to pay' : editing ? 'Amount' : picking ? `${items.length} ${items.length === 1 ? 'item' : 'items'} picked` : 'Items total'}
              </span>
              <span className="text-2xl leading-none font-semibold tabular-nums">{money(step === 3 ? due : editing ? editing.amount : f.subtotal)}</span>
            </div>
          )}
          {editing ? (
            <button
              type="button"
              onClick={closeItem}
              disabled={newCustom && !String(editing.description || '').trim()}
              className="btn btn-primary btn-lg"
            >
              {newCustom ? 'Add item' : 'Save item'}
            </button>
          ) : picking ? (
            <button type="button" onClick={() => { setPickFrom(null); window.scrollTo(0, 0) }} className="btn btn-primary btn-lg">Done</button>
          ) : moreOpen ? (
            <button type="button" onClick={() => setMore(false)} className="btn btn-primary btn-lg">Done</button>
          ) : step < 3 ? (
            <button type="button" onClick={goNext} disabled={step === 1 && !hasCustomer} className="btn btn-primary btn-lg">
              {step === 1 ? 'Next: items' : 'Next: total'}
            </button>
          ) : (
            // Own key: reusing the "Next" button's element here would turn the same tap into a submit
            <button key="save" type="submit" disabled={f.isSubmitting || items.length === 0} className="btn btn-primary btn-lg">
              {f.isSubmitting ? f.savingLabel : f.saveLabel}
            </button>
          )}
        </div>
      )}
    </form>
  )
}
