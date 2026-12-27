'use client'

// Layout of the challan form, shared by New challan and Edit challan.
// All data, handlers and the save logic live in create-challan-form.js and
// edit-challan-form.js; they hand everything over in one object (`f`).
//
// Phone (below md): three steps. 1 who it is for, 2 items, 3 total. Tapping an
// item opens it on its own; "More details" opens on its own too.
// Computer (md and up): everything on one page, in desk-form.js.

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ChevronLeft, Minus, Plus } from 'lucide-react'
import SearchableSelect from '@/components/searchable-select'
import DescriptionSuggest from '@/components/description-suggest'
import SalespersonPicker from '@/components/salesperson-picker'
import TaxModeSwitch from '@/components/tax-mode-switch'
import { autoGrowTextarea } from '@/lib/utils'
import { rateUnitSuffix } from '@/lib/units'
import { realItemName, sameName } from '@/lib/item-name-key'
import { useCan } from '@/components/permissions-context'
import { ToggleCard } from '../ui'
import PickList from './pick-list'
import StockPicker from './stock-picker'
import DeskForm from './desk-form'
import { PAY_METHODS, faint, money, rateHints, siteName, stockDescriber, unitOptions } from './item-helpers'
import WalkinCustomerFields from '../walkin-customer-fields'
import { deliveredQty, lineStock } from '@/lib/pending-items'
import { formatQty } from '@/lib/stock-levels'

const isPhone = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches

const groupTitle = 'section-title mb-2.5'
const stepButton = 'grid place-items-center shrink-0 w-11 h-11 rounded-xl bg-[#F5F5F5] text-neutral-950 dark:bg-white/10 dark:text-neutral-50'
const addButton = 'btn-secondary min-h-[50px] max-md:min-h-[44px] px-2.5 py-1 rounded-xl font-semibold leading-[1.15]'
const hint = 'mt-1 text-sm max-md:text-[13px] max-md:leading-[1.35] text-neutral-600 dark:text-neutral-400 tabular-nums'
const nameArea = 'field !min-h-[54px] max-md:!min-h-[52px] resize-none overflow-hidden'
// Two fields beside each other are a little smaller
const pair = 'grid grid-cols-2 gap-3 [&_.field]:h-[50px] [&_.field]:rounded-xl [&_.field-label]:text-[15px]'

function SumRow({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-4 min-h-[48px] max-md:min-h-[44px] py-1.5">
      <span className="min-w-0 text-neutral-600 dark:text-neutral-400 break-words">{label}</span>
      <span className="shrink-0 font-semibold text-right">{value}</span>
    </div>
  )
}

// One GST or charge box
function ChargeField({ label, value, onChange }) {
  return (
    <label className="block min-w-0">
      <span className="field-label">{label}</span>
      <input
        type="number"
        inputMode="decimal"
        min="0"
        step="0.01"
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value) || 0)}
        placeholder="0"
        className={`field ${faint(value)}`}
      />
    </label>
  )
}

// Fields the browser refuses (empty required box, quantity over the stock)
function invalidControls(form, stepNo) {
  if (!form) return []
  // An item that is not open on the phone has its boxes only in the computer's
  // table, so step 2 checks that table too
  const selector = !stepNo ? ':invalid'
    : stepNo === 2 ? '[data-step="2"] :invalid, tr[data-item] :invalid' : `[data-step="${stepNo}"] :invalid`
  return Array.from(form.querySelectorAll(selector)).filter(el => el.tagName !== 'FIELDSET')
}

const isShown = (el) => el.offsetParent !== null

// The phone step a box belongs to
const stepOf = (el) => Number(el.closest('[data-step]')?.getAttribute('data-step')) || (el.closest('tr[data-item]') ? 2 : 0)

export default function ChallanFormView({ f }) {
  const { formRef, items } = f
  const can = useCan()

  // Phone only: which step is on screen, the item opened for changes, More details
  const [step, setStep] = useState(f.startAtItems ? 2 : 1)
  const [editingId, setEditingId] = useState(null)
  const [more, setMore] = useState(false)
  // Phone only: the list to pick an item from ('stock' | 'site')
  const [pickFrom, setPickFrom] = useState(null)
  // Phone only: the product, company and size picked there
  const [stockChosen, setStockChosen] = useState({})
  // Phone only: the opened item is a custom one that was just added
  const [newCustom, setNewCustom] = useState(false)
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

  const kind = f.isWalkin ? 'receipt' : 'challan'
  const flow = f.mode === 'edit' ? `Edit ${kind} ${f.challanNumber}` : `New ${kind}`
  const hasCustomer = f.isWalkin ? !!f.customerName.trim() : !!f.selectedCustomerId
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
    const stepNo = stepOf(el) || step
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
        setStep(s => stepOf(el) || s)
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
    f.addInventoryItem(value)
  }

  function addCustom() {
    if (isPhone()) { setOpenNew('always'); setNewCustom(true) }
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

  const stockById = useMemo(() => new Map(f.inventory.map(i => [i.id, i])), [f.inventory])
  const describeStock = stockDescriber(f)

  // A site laminate as a row, with the rate it was last sold at
  function describeSiteItem(o) {
    const last = f.recallRate(null, `${o.model} (${o.room})`) || f.recallRate(null, o.model)
    const added = items.some(it => it.description === `${o.model} (${o.room})`)
    return {
      title: o.model,
      sub: [o.room, o.laminateDescription].filter(Boolean).join(', '),
      photo: o.photo || null,
      value: last ? `₹${Number(last.rate).toLocaleString('en-IN')}` : null,
      action: added ? 'Added' : 'Tap to add',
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

  function descriptionBox(item) {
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
        className={nameArea}
      />
    ) : (
      <DescriptionSuggest
        inputRef={(el) => f.focusNewItem(el, item.id)}
        value={item.description}
        onChange={(v) => f.updateItem(item.id, 'description', v)}
        onPick={(s) => f.applySuggestion(item.id, s)}
        suggestions={f.rateHistory?.suggestions || []}
        placeholder=""
        onInput={autoGrowTextarea}
        className={nameArea}
      />
    )
  }

  function quantityInput(item) {
    return (
      <input
        type="number"
        min={item.inventory_id ? '1' : '0.001'}
        step={item.inventory_id ? '1' : '0.001'}
        max={f.pendingEnabled && !item.pending_item_id ? undefined : item.maxQuantity || undefined}
        value={item.quantity}
        onChange={(e) => f.updateItem(item.id, 'quantity', (item.inventory_id ? parseInt(e.target.value) : parseFloat(e.target.value)) || 0)}
        className="field"
        required
      />
    )
  }

  // How much of a part-pending line leaves with the customer today
  const goingNow = (item) => item.pending > 0
    ? `${formatQty(deliveredQty({ quantity: item.quantity, pending_quantity: item.pending }))} going now` : null

  function pendingInput(item) {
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
        className="field"
      />
    )
  }

  function rateInput(item) {
    return (
      <input
        type="number"
        min="0"
        step="0.01"
        value={item.rate}
        onChange={(e) => f.updateItem(item.id, 'rate', parseFloat(e.target.value) || 0)}
        className={`field ${faint(item.rate)}`}
      />
    )
  }

  function discountInput(item) {
    return (
      <input
        type="number"
        min="0"
        step="0.01"
        value={item.discount_value}
        onChange={(e) => f.updateItem(item.id, 'discount_value', e.target.value)}
        placeholder="0"
        className={`field ${faint(item.discount_value)}`}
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
      <ToggleCard
        title={f.isWalkin || !f.sitesEnabled ? 'Address in Hindi' : 'Site address in Hindi'}
        hint="On the printed copy"
        checked={f.siteAddressInHindi}
        onChange={f.setSiteAddressInHindi}
      />
    </>
  )

  const site = f.selectedSiteId ? f.sites.find(x => x.id === f.selectedSiteId) : null

  const savedWalkins = f.isWalkin && f.saveWalkinCustomers && !hasCustomer
    ? (f.customers || []).filter(c => c.is_walkin).slice(0, 6)
    : []

  // A few sites as chips, more in a search box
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
      title = picking === 'stock' ? 'Pick from stock' : 'From site laminates'
      sub = f.customerName || flow
    }
  } else if (step === 3) {
    title = moreOpen ? 'More details' : 'Total'
    sub = moreOpen ? (f.customerName || flow) : `${flow}, step 3 of 3`
  }
  const atStart = step === 1

  const customerOptions = (f.customers || []).map(c => ({ value: c.id, label: c.name || '', customer: c }))
  // Names this stock item can be billed under
  const names = editing ? f.itemNames.lineSuggestions(editing) : []

  return (
    <form ref={formRef} onSubmit={onSubmit} onKeyDown={f.handleEnterNav}>
      <div className="md:hidden">
        <header className="page-top flex items-center gap-2 min-h-[48px] max-md:min-h-[44px] mb-4 max-md:mb-[11px]">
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

        {/* ---------- Step 1: who it is for ---------- */}
        <section data-step="1" className={step === 1 ? '' : 'hidden'}>
          {f.showWalkinToggle && (
            <div className="chips mb-4">
              <button type="button" className="chip" aria-pressed={!f.isWalkin} onClick={f.pickExisting}>My customers</button>
              <button type="button" className="chip" aria-pressed={f.isWalkin} onClick={f.pickWalkin}>Walk-in receipt</button>
            </div>
          )}

          {f.isWalkin ? (
            <div className="flex flex-col gap-4">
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
                <div>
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
            <div className="flex flex-col gap-4">
              {f.selectedCustomerId && (
                <div className="list-card">
                  <div className="row">
                    <span className="flex-1 min-w-0 flex flex-col gap-px">
                      <span className="row-title">{f.customerName}</span>
                      {f.phone && <span className="row-sub tabular-nums">{f.phone}</span>}
                    </span>
                    <span className="shrink-0 text-[15px] max-md:text-[13px] status-ok">Selected</span>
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
                  <Link href="/dashboard/customers/new" className="flex flex-col justify-center gap-px min-h-[64px] max-md:min-h-[54px] py-[9px]">
                    <span className="row-title">Add new customer</span>
                    <span className="row-sub">Save their details</span>
                  </Link>
                )}
              />
            </div>
          )}
        </section>

        {/* ---------- Step 2: items ---------- */}
        <section data-step="2" className={step === 2 ? '' : 'hidden'}>
          {/* Pick from a list */}
          {picking === 'stock' && (
            <StockPicker
              inventory={f.inventory}
              options={f.inventoryOptions}
              onPick={addStock}
              describe={describeStock}
              chosen={stockChosen}
              onChoose={setStockChosen}
            />
          )}
          {picking === 'site' && (
            <PickList
              options={f.siteProductOptions}
              onPick={f.addSiteProduct}
              describe={describeSiteItem}
              placeholder="Search laminates"
              listTitle={site ? siteName(site) : null}
            />
          )}

          {/* One item opened for changes */}
          {editing && (
            <div data-item={String(editing.id)} className="flex flex-col gap-4">
              <div>
                <span className="field-label">{editing.inventory_id ? 'Name on the bill' : 'Description'}</span>
                {editing.inventory_id && names.length > 0 && (
                  <div className="chips mt-1 mb-2.5">
                    {names.map(n => (
                      <button
                        key={n.description}
                        type="button"
                        className="chip !h-auto min-h-[44px] py-1.5 !whitespace-normal text-left leading-tight"
                        aria-pressed={sameName(n.description, editing.description)}
                        onClick={() => f.updateItem(editing.id, 'description', n.description)}
                      >
                        {n.description}
                      </button>
                    ))}
                  </div>
                )}
                {descriptionBox(editing)}
              </div>
              <label className="block">
                <span className="field-label">Quantity</span>
                {quantityInput(editing)}
              </label>
              {f.pendingEnabled && editing.inventory_id && !editing.pending_item_id && (
                <label className="block">
                  <span className="field-label">Keep pending (deliver later)</span>
                  {pendingInput(editing)}
                  {goingNow(editing) && <span className="block mt-1.5 text-[15px] max-md:text-[13px] status-warn tabular-nums">{goingNow(editing)}</span>}
                </label>
              )}
              {f.pendingEnabled && editing.pending_item_id && (
                <p className="status-warn">From pending</p>
              )}
              <div>
                <label className="block">
                  <span className="field-label">Rate</span>
                  {rateInput(editing)}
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
                {discountInput(editing)}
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
                className="btn btn-danger h-[50px] max-md:h-[44px] w-full text-[17px] max-md:text-[15px]"
              >
                Remove item
              </button>
            </div>
          )}

          {!editing && !picking && (
            <div className="flex flex-col gap-4">
              {items.length === 0 ? (
                <p className="text-neutral-600 dark:text-neutral-400 py-2">
                  {f.inventoryEnabled ? 'No items yet. Add one from stock, or a custom item.' : 'No items yet. Add a custom item.'}
                </p>
              ) : (
                <div className="flex flex-col gap-2.5">
                  <h2 className="section-title">Tap an item to change its rate or discount</h2>
                  <div className="list-card">
                    {items.map((item) => {
                      const name = String(item.description || '').trim()
                      const discount = parseFloat(item.discount_value) > 0
                        ? `, ${item.discount_type === 'percentage' ? `${item.discount_value}%` : `₹${item.discount_value}`} off`
                        : ''
                      return (
                        <div key={item.id} className="flex items-center gap-1.5 min-h-[72px] max-md:min-h-[58px] py-1">
                          <button
                            type="button"
                            onClick={() => setEditingId(String(item.id))}
                            className="flex-1 min-w-0 min-h-[60px] max-md:min-h-[54px] flex flex-col justify-center gap-px text-left"
                          >
                            {name
                              ? <span className="row-title">{name}</span>
                              : <span className="row-title status-warn">{item.inventory_id ? 'Pick the name to print' : 'Add a description'}</span>}
                            <span className="row-sub tabular-nums">
                              ₹{item.rate || 0}{rateUnitSuffix(item.rate_unit) || '/pc'}{discount}
                            </span>
                            {f.pendingEnabled && item.pending > 0 && (
                              <span className="text-[15px] max-md:text-[13px] status-warn tabular-nums">{formatQty(item.pending)} pending, {goingNow(item)}</span>
                            )}
                            {f.pendingEnabled && item.pending_item_id && (
                              <span className="text-[15px] max-md:text-[13px] status-warn">From pending</span>
                            )}
                          </button>
                          <div className="shrink-0 flex items-center">
                            <button type="button" onClick={() => bump(item, -1)} aria-label={`One less ${name || 'item'}`} className={stepButton}>
                              <Minus size={20} />
                            </button>
                            <span className="min-w-[36px] px-1 text-center text-xl max-md:text-[18px] max-md:leading-[1.35] font-semibold tabular-nums">{item.quantity}</span>
                            <button type="button" onClick={() => bump(item, 1)} aria-label={`One more ${name || 'item'}`} className={stepButton}>
                              <Plus size={20} />
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* The ways to add an item, under the list */}
              <div className="grid grid-cols-2 gap-2.5">
                {f.inventoryEnabled && (
                  <button type="button" onClick={() => openPicker('stock')} className={addButton}>From stock</button>
                )}
                <button type="button" onClick={addCustom} className={addButton}>Custom item</button>
                {showSiteItems && (
                  <button type="button" onClick={() => openPicker('site')} className={addButton}>From site laminates</button>
                )}
              </div>

              {/* The site here too, so its laminates can be the first items */}
              {showSites && f.sites.length > 0 && (
                <div>
                  <h2 className={groupTitle}>Site (optional)</h2>
                  {siteChoice()}
                </div>
              )}
            </div>
          )}
        </section>

        {/* ---------- Step 3: total ---------- */}
        <div data-step="3" className={step === 3 ? '' : 'hidden'}>
          <section className={`${moreOpen ? 'hidden' : 'flex'} flex-col gap-4 min-w-0 tabular-nums`}>
            <div className="flex flex-col gap-1.5">
              <span className="text-neutral-600 dark:text-neutral-400">{f.customerName || (f.isWalkin ? 'Walk-in receipt' : 'Challan')}</span>
              <span className="text-[42px] max-md:text-[30px] font-semibold leading-none tracking-[-0.03em]">{money(f.total)}</span>
            </div>

            {/* What the total is made of */}
            <div className="list-card">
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
              {Math.abs(f.roundOff) >= 0.01 && (
                <SumRow label="Round off" value={`${f.roundOff >= 0 ? '+' : '−'} ₹${Math.abs(f.roundOff).toFixed(2)}`} />
              )}
            </div>

            <label className="block">
              <span className="field-label">Paid now</span>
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
              <h2 className={groupTitle}>Paid by</h2>
              <div className="chips">
                {PAY_METHODS.map(method => (
                  <button key={method} type="button" className="chip" aria-pressed={f.advancePaymentMethod === method} onClick={() => f.setAdvancePaymentMethod(method)}>
                    {method}
                  </button>
                ))}
              </div>
            </div>

            {f.showTaxMode && (
              <div>
                <h2 className={groupTitle}>GST</h2>
                <TaxModeSwitch value={f.taxMode} onChange={f.changeTaxMode} />
              </div>
            )}
            <div className={pair}>
              {f.isIgst ? (
                <ChargeField label="IGST %" value={f.igstPercentage} onChange={f.setIgstPercentage} />
              ) : (
                <>
                  <ChargeField label="CGST %" value={f.cgstPercentage} onChange={f.setCgstPercentage} />
                  <ChargeField label="SGST %" value={f.sgstPercentage} onChange={f.setSgstPercentage} />
                </>
              )}
            </div>
            <ToggleCard title="Apply GST after transport and labour" checked={f.taxIncludesCharges} onChange={f.setTaxIncludesCharges} />

            <div>
              <h2 className={groupTitle}>Charges and discount</h2>
              <div className={pair}>
                <ChargeField label="Transport" value={f.transportCharges} onChange={f.setTransportCharges} />
                <ChargeField label="Labour" value={f.labourCharges} onChange={f.setLabourCharges} />
                <ChargeField label="Lumpsum discount" value={f.lumpsumDiscount} onChange={f.setLumpsumDiscount} />
              </div>
            </div>

            {/* Opens the details below on their own */}
            <button
              type="button"
              onClick={() => { setMore(true); window.scrollTo(0, 0) }}
              className="card flex flex-col justify-center gap-px min-h-[64px] max-md:min-h-[54px] px-4 py-2.5 text-left"
            >
              <span className="row-title">More details</span>
              <span className="row-sub">{moreSummary}</span>
            </button>
            <label className="block">
              <span className="field-label">Notes (optional)</span>
              <textarea
                value={f.notes}
                onChange={(e) => f.setNotes(e.target.value)}
                rows={3}
                placeholder="Delivery instructions, special pricing"
                className="field"
              />
              <span className="block mt-1.5 text-[15px] max-md:text-[13px] text-neutral-600 dark:text-neutral-400">For your team only. Never printed.</span>
            </label>
          </section>

          {/* More details, opened from the row above */}
          <section data-more className={`${moreOpen ? 'flex' : 'hidden'} flex-col gap-4 min-w-0`}>
            {showSites && (
              <div>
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
              </div>
            )}

            <div className={pair}>
              <label className="block min-w-0">
                <span className="field-label">{f.isWalkin ? 'Receipt number' : 'Challan number'}</span>
                <input
                  type="text"
                  value={f.challanNumber}
                  onChange={(e) => f.setChallanNumber(e.target.value)}
                  required
                  className="field tabular-nums"
                />
              </label>
              <label className="block min-w-0">
                <span className="field-label">Date</span>
                <input type="date" value={f.date} onChange={(e) => f.setDate(e.target.value)} required className="field" />
              </label>
              {!f.isWalkin && (
                <>
                  <label className="block min-w-0">
                    <span className="field-label">Phone number</span>
                    <input
                      type="text"
                      value={f.phone}
                      readOnly
                      className="field !bg-neutral-100 text-neutral-600 dark:!bg-neutral-800 dark:text-neutral-400"
                    />
                  </label>
                  <label className="block min-w-0">
                    <span className="field-label">Second phone</span>
                    <input
                      type="text"
                      inputMode="tel"
                      value={f.additionalPhone}
                      onChange={(e) => f.setAdditionalPhone(e.target.value)}
                      className="field"
                    />
                  </label>
                </>
              )}
            </div>
            {!f.isWalkin && addressFields}

            {f.hasItemDiscount && (
              <ToggleCard
                title="Show discounted rate column"
                hint="On the printed copy"
                checked={f.showDiscountedRate}
                onChange={f.setShowDiscountedRate}
              />
            )}
          </section>
        </div>

        {/* Running figure and the way on. Until a customer is picked, the list itself is the way on. */}
        {!(step === 1 && !f.isWalkin && !hasCustomer) && (
          <div className="action-bar">
            {(step === 2 || (step === 3 && !moreOpen)) && !newCustom && picking !== 'site' && (
              <div className="bar-fact">
                <span>
                  {step === 3 ? 'Still to pay' : editing ? 'Amount' : picking ? `${items.length} ${items.length === 1 ? 'item' : 'items'} picked` : 'Items total'}
                </span>
                <b>{money(step === 3 ? due : editing ? editing.amount : f.subtotal)}</b>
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
      </div>

      <DeskForm
        f={f}
        title={flow}
        backHref="/dashboard/challans"
        backLabel="Challans"
        customerOptions={customerOptions}
        describeStock={describeStock}
        addStock={addStock}
      />
    </form>
  )
}
