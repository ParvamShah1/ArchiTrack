'use client'

// Layout of the challan form, shared by New challan and Edit challan.
// All data, handlers and the save logic live in create-challan-form.js and
// edit-challan-form.js; they hand everything over in one object (`f`).
//
// Phone (below md): three steps. 1 who it is for, 2 items, 3 total. Tapping an
// item opens it on its own; "More details" opens on its own too.
// Computer (md and up): everything on one page, no steps.

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, ChevronRight, Minus, Plus, Trash2 } from 'lucide-react'
import SearchableSelect from '@/components/searchable-select'
import DescriptionSuggest from '@/components/description-suggest'
import SalespersonPicker from '@/components/salesperson-picker'
import TaxModeSwitch from '@/components/tax-mode-switch'
import { autoGrowTextarea, formatDate } from '@/lib/utils'
import { rateUnitSuffix } from '@/lib/units'
import WalkinCustomerFields from '../walkin-customer-fields'

const PAY_METHODS = ['Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Card', 'Other']

const money = (n) => '₹' + (Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })

const isPhone = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches

// A white card on a computer, plain on a phone (the design's phone forms sit on the page)
const deskCard = 'md:rounded-2xl md:bg-white md:border md:border-neutral-200 md:p-5 dark:md:bg-neutral-900 dark:md:border-neutral-800'
const sumRow = 'flex items-center justify-between gap-4 min-h-[48px] py-1.5'
const checkRow = 'flex items-center gap-3 min-h-[44px] cursor-pointer'
const checkBox = 'h-5 w-5 shrink-0 accent-brand'
const th = 'px-2 py-2.5 text-sm font-medium text-neutral-600 dark:text-neutral-400 border-b border-neutral-100 dark:border-neutral-800 whitespace-nowrap'
const td = 'px-2 py-3 align-top border-b border-neutral-100 dark:border-neutral-800'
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

// Fields the browser refuses (empty required box, quantity over the stock)
function invalidControls(form, stepNo) {
  if (!form) return []
  const selector = stepNo ? `[data-step="${stepNo}"] :invalid` : ':invalid'
  return Array.from(form.querySelectorAll(selector)).filter(el => el.tagName !== 'FIELDSET')
}

const isShown = (el) => el.offsetParent !== null

export default function ChallanFormView({ f }) {
  const { formRef, items } = f

  // Phone only: which step is on screen, the item opened for changes, More details
  const [step, setStep] = useState(1)
  const [editingId, setEditingId] = useState(null)
  const [more, setMore] = useState(false)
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
  const moreOpen = step === 3 && more
  const show = (n) => (step === n ? '' : 'hidden md:block')

  const kind = f.isWalkin ? 'receipt' : 'challan'
  const flow = f.mode === 'edit' ? `Edit ${kind} ${f.challanNumber}` : `New ${kind}`
  const due = Math.max(0, f.total - f.advancePaid)

  function go(n) {
    setStep(n)
    setEditingId(null)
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
    if (editing) setEditingId(null)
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
    if (f.pendingEnabled && items.some(it => it.pending > 0) && !f.customerId) return { step: 1 }
    const over = items.find(it => it.inventory_id && it.quantity > it.maxQuantity)
    if (over) return { step: 2, itemId: String(over.id) }
    return null
  }

  function onSubmit(e) {
    // Phone: Enter on the keyboard before the last step moves on, it does not save
    if (isPhone() && (step !== 3 || moreOpen)) {
      e.preventDefault()
      if (editing) setEditingId(null)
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
    f.addInventoryItem(value)
  }

  function addCustom() {
    if (isPhone()) setOpenNew('always')
    f.addCustomItem()
  }

  // Phone: the − and + beside an item
  function bump(item, by) {
    const now = Number(item.quantity) || 0
    let next = Math.round((now + by) * 1000) / 1000
    if (next < (item.inventory_id ? 1 : 0.001)) return
    if (by > 0 && item.inventory_id && item.maxQuantity > 0 && next > item.maxQuantity) {
      // More than the stock: the extra is kept pending, where the business uses pending items
      if (!(f.pendingEnabled && !item.pending_item_id)) return
      next = item.maxQuantity + (Number(item.pending) || 0) + 1
    }
    f.updateItem(item.id, 'quantity', next)
  }

  const stockLine = (item) => `${f.multiWarehouse && item.warehouseName ? `${item.warehouseName} · ` : ''}${item.maxQuantity} available`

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
        max={item.maxQuantity || undefined}
        value={item.quantity}
        onChange={(e) => f.updateItem(item.id, 'quantity', (item.inventory_id ? parseInt(e.target.value) : parseFloat(e.target.value)) || 0)}
        className={className}
        required
      />
    )
  }

  function pendingInput(item, className) {
    return (
      <input
        type="number"
        min="0"
        step="1"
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
        className={className}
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
        className={className}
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
      <label className={checkRow}>
        <input
          type="checkbox"
          checked={f.siteAddressInHindi}
          onChange={(e) => f.setSiteAddressInHindi(e.target.checked)}
          className={checkBox}
        />
        <span className="flex flex-col">
          <span className="font-semibold">{f.isWalkin || !f.sitesEnabled ? 'Address in Hindi' : 'Site address in Hindi'}</span>
          <span className="text-[15px] text-neutral-600 dark:text-neutral-400">On the printed copy</span>
        </span>
      </label>
    </>
  )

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
      title = editing.description || (editing.inventory_id ? 'Stock item' : 'Custom item')
      sub = editing.inventory_id ? stockLine(editing) : flow
    }
  } else if (step === 3) {
    title = moreOpen ? 'More details' : 'Total'
    sub = moreOpen ? (f.customerName || flow) : `${flow}, step 3 of 3`
  }
  const atStart = step === 1 && !editing && !moreOpen

  return (
    <form ref={formRef} onSubmit={onSubmit} onKeyDown={f.handleEnterNav}>
      <header className="md:hidden flex items-center gap-2 min-h-[48px] mb-4">
        {atStart ? (
          <Link href={f.backHref} aria-label="Back" className="btn-icon-plain -ml-3">
            <ArrowLeft size={24} />
          </Link>
        ) : (
          <button type="button" onClick={goBack} aria-label="Back" className="btn-icon-plain -ml-3">
            <ArrowLeft size={24} />
          </button>
        )}
        <div className="flex-1 min-w-0">
          <h1 className="page-title">{title}</h1>
          <p className="page-sub">{sub}</p>
        </div>
      </header>

      {f.notice}

      <div className="md:space-y-6 xl:space-y-0 xl:grid xl:grid-cols-[minmax(0,1fr)_380px] xl:gap-6 xl:items-start">
        <div className="md:space-y-6 min-w-0">
          {/* ---------- Step 1: who it is for ---------- */}
          <section data-step="1" className={`${show(1)} ${deskCard}`}>
            <h2 className="section-title hidden md:block mb-3">Customer</h2>
            {f.showWalkinToggle && (
              <div className="chips mb-4">
                <button type="button" className="chip" aria-pressed={!f.isWalkin} onClick={f.pickExisting}>
                  My customers
                </button>
                <button type="button" className="chip" aria-pressed={f.isWalkin} onClick={f.pickWalkin}>
                  Walk-in receipt
                </button>
              </div>
            )}

            <div className="flex flex-col gap-4 md:grid md:grid-cols-2">
              {f.isWalkin ? (
                <>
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
                  <div className="flex flex-col gap-2 md:col-span-2">{addressFields}</div>
                </>
              ) : (
                <>
                  <div>
                    <span className="field-label">Customer</span>
                    <SearchableSelect
                      value={f.selectedCustomerId}
                      onChange={f.handleCustomerChange}
                      required
                      placeholder="Search customer"
                      options={(f.customers || []).map(c => ({ value: c.id, label: c.name }))}
                    />
                    {f.selectedCustomerId && f.phone && (
                      <p className="md:hidden mt-1.5 text-[15px] text-neutral-600 dark:text-neutral-400 tabular-nums">{f.phone}</p>
                    )}
                  </div>
                  {/* Computer: the site sits beside the customer. Phone: under More details. */}
                  {showSites && (
                    <div className="hidden md:block">
                      <span className="field-label">Site (optional)</span>
                      {siteSelect()}
                    </div>
                  )}
                </>
              )}
            </div>
          </section>

          {/* ---------- Step 2: items ---------- */}
          <section data-step="2" className={`${show(2)} ${deskCard}`}>
            <h2 className="section-title hidden md:block mb-3">Items</h2>

            {/* Phone: one item opened for changes */}
            {editing && (
              <div data-item={String(editing.id)} className="md:hidden flex flex-col gap-4">
                <div>
                  <span className="field-label">{editing.inventory_id ? 'Name on the bill' : 'Description'}</span>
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
                    <span className="field-label">Rate is per</span>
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
                  <span className="field-label">Discount in</span>
                  <div className="chips">
                    <button type="button" className="chip" aria-pressed={editing.discount_type !== 'percentage'} onClick={() => f.updateItem(editing.id, 'discount_type', 'amount')}>₹</button>
                    <button type="button" className="chip" aria-pressed={editing.discount_type === 'percentage'} onClick={() => f.updateItem(editing.id, 'discount_type', 'percentage')}>%</button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => { f.removeItem(editing.id); setEditingId(null) }}
                  className="btn btn-danger self-start mt-2"
                >
                  <Trash2 size={18} />
                  Remove item
                </button>
              </div>
            )}

            <div className={`${editing ? 'hidden md:flex' : 'flex'} flex-col gap-4`}>
              {/* Add an item. Phone: under the list. Computer: above the table. */}
              <div className="order-2 md:order-1 flex flex-col gap-3 md:flex-row md:items-end">
                {f.inventoryEnabled && (
                  <div className="md:flex-1 min-w-0">
                    <span className="field-label">From stock</span>
                    {stockSelect('Search stock item')}
                  </div>
                )}
                {showSiteItems && (
                  <div className="md:flex-1 min-w-0">
                    <span className="field-label">From site laminates</span>
                    <SearchableSelect
                      value=""
                      onChange={(v) => { if (v) f.addSiteProduct(v) }}
                      placeholder="Search site laminates"
                      options={f.siteProductOptions.map(({ value, label }) => ({ value, label }))}
                    />
                  </div>
                )}
                <button type="button" onClick={addCustom} className="btn btn-secondary md:h-[54px] shrink-0">
                  <Plus size={20} />
                  Custom item
                </button>
              </div>

              <div className="order-1 md:order-2">
                {items.length === 0 ? (
                  <p className="text-neutral-600 dark:text-neutral-400 py-2">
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
                            ? ` · ${item.discount_type === 'percentage' ? `${item.discount_value}%` : `₹${item.discount_value}`} off`
                            : ''
                          return (
                            <div key={item.id} className="flex items-center gap-1.5 min-h-[72px] py-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingId(String(item.id))}
                                className="flex-1 min-w-0 min-h-[60px] flex flex-col justify-center gap-px text-left"
                              >
                                {name
                                  ? <span className="row-title">{name}</span>
                                  : <span className="row-title status-warn">{item.inventory_id ? 'Pick the name to print' : 'Add a description'}</span>}
                                <span className="row-sub tabular-nums">
                                  ₹{item.rate || 0}{rateUnitSuffix(item.rate_unit) || '/pc'}{discount} · {money(item.amount)}
                                </span>
                                {f.pendingEnabled && item.pending > 0 && (
                                  <span className="text-[15px] status-warn tabular-nums">{item.pending} kept pending</span>
                                )}
                                {f.pendingEnabled && item.pending_item_id && (
                                  <span className="text-[15px] status-warn">From pending</span>
                                )}
                              </button>
                              <div className="shrink-0 flex items-center">
                                <button type="button" onClick={() => bump(item, -1)} aria-label={`One less ${name || 'item'}`} className="btn-icon">
                                  <Minus size={20} />
                                </button>
                                <span className="min-w-[40px] px-1 text-center text-xl font-semibold tabular-nums">{item.quantity}</span>
                                <button type="button" onClick={() => bump(item, 1)} aria-label={`One more ${name || 'item'}`} className="btn-icon">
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
                      <table className="w-full tabular-nums">
                        <thead>
                          <tr>
                            <th className={`${th} text-left`}>Item</th>
                            <th className={`${th} text-left w-28`}>Qty</th>
                            <th className={`${th} text-left w-48`}>Rate</th>
                            <th className={`${th} text-left w-40`}>Discount</th>
                            <th className={`${th} text-right w-28`}>Amount</th>
                            <th className={`${th} w-12`}><span className="sr-only">Remove</span></th>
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
                                {quantityInput(item, 'field field-sm')}
                                {f.pendingEnabled && item.inventory_id && !item.pending_item_id && (
                                  <label className="mt-1.5 block">
                                    <span className="block text-sm status-warn font-normal mb-1">Keep pending</span>
                                    {pendingInput(item, 'field field-sm')}
                                  </label>
                                )}
                                {f.pendingEnabled && item.pending_item_id && (
                                  <p className="mt-1 text-sm status-warn">From pending</p>
                                )}
                              </td>
                              <td className={td}>
                                <div className="flex gap-1 items-center">
                                  {rateInput(item, 'field field-sm min-w-[72px]')}
                                  {(item.area || item.wood) ? (
                                    <select
                                      value={item.rate_unit}
                                      onChange={(e) => f.updateItem(item.id, 'rate_unit', e.target.value)}
                                      className="field field-sm w-auto shrink-0"
                                      title="Rate unit"
                                    >
                                      {unitOptions(item).map(([value, label]) => (
                                        <option key={value} value={value}>/{label}</option>
                                      ))}
                                    </select>
                                  ) : null}
                                </div>
                                {rateHints(item).map(line => <p key={line} className={hint}>{line}</p>)}
                              </td>
                              <td className={td}>
                                <div className="flex gap-1">
                                  <select
                                    value={item.discount_type}
                                    onChange={(e) => f.updateItem(item.id, 'discount_type', e.target.value)}
                                    className="field field-sm w-auto shrink-0"
                                    title="Discount type"
                                  >
                                    <option value="amount">₹</option>
                                    <option value="percentage">%</option>
                                  </select>
                                  {discountInput(item, 'field field-sm')}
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
              {items.length > 0 && (
                <div className="order-3 hidden md:flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    {f.inventoryEnabled && stockSelect('Add from stock')}
                  </div>
                  <button type="button" onClick={addCustom} className="btn btn-secondary md:h-[54px] shrink-0">
                    <Plus size={20} />
                    Custom item
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* ---------- Step 3: total ---------- */}
        <div data-step="3" className={`${show(3)} md:space-y-6 min-w-0`}>
          <section className={`${moreOpen ? 'hidden md:flex' : 'flex'} flex-col gap-4 ${deskCard}`}>
            <h2 className="section-title hidden md:block">Total</h2>
            <div className="md:hidden flex flex-col gap-1.5">
              <span className="text-neutral-600 dark:text-neutral-400">{f.customerName || (f.isWalkin ? 'Walk-in receipt' : 'Challan')}</span>
              <span className="text-[42px] font-semibold leading-none tracking-tight tabular-nums">{money(f.total)}</span>
            </div>

            <div className="list-card md:border-0 md:px-0 md:rounded-none md:bg-transparent dark:md:bg-transparent tabular-nums">
              {items.map(item => (
                <div key={item.id} className={`${sumRow} md:hidden`}>
                  <span className="min-w-0 text-neutral-600 dark:text-neutral-400 break-words">{item.quantity} × {item.description || 'Item'}</span>
                  <span className="shrink-0 font-semibold">{money(item.amount)}</span>
                </div>
              ))}
              <div className={sumRow}>
                <span className="text-neutral-600 dark:text-neutral-400">Subtotal</span>
                <span className="font-semibold">{money(f.subtotal)}</span>
              </div>
              {f.isIgst ? (
                <div className={sumRow}>
                  <span className="text-neutral-600 dark:text-neutral-400">IGST {f.igstPercentage}%</span>
                  <span className="font-semibold">{money(f.igstAmount)}</span>
                </div>
              ) : (
                <>
                  <div className={sumRow}>
                    <span className="text-neutral-600 dark:text-neutral-400">CGST {f.cgstPercentage}%</span>
                    <span className="font-semibold">{money(f.cgstAmount)}</span>
                  </div>
                  <div className={sumRow}>
                    <span className="text-neutral-600 dark:text-neutral-400">SGST {f.sgstPercentage}%</span>
                    <span className="font-semibold">{money(f.sgstAmount)}</span>
                  </div>
                </>
              )}
              {f.transportCharges > 0 && (
                <div className={sumRow}>
                  <span className="text-neutral-600 dark:text-neutral-400">Transport</span>
                  <span className="font-semibold">{money(f.transportCharges)}</span>
                </div>
              )}
              {f.labourCharges > 0 && (
                <div className={sumRow}>
                  <span className="text-neutral-600 dark:text-neutral-400">Labour</span>
                  <span className="font-semibold">{money(f.labourCharges)}</span>
                </div>
              )}
              {f.lumpsumDiscount > 0 && (
                <div className={sumRow}>
                  <span className="text-neutral-600 dark:text-neutral-400">Lumpsum discount</span>
                  <span className="font-semibold">− {money(f.lumpsumDiscount)}</span>
                </div>
              )}
              {Math.abs(f.roundOff) >= 0.01 && (
                <div className={sumRow}>
                  <span className="text-neutral-600 dark:text-neutral-400">Round off</span>
                  <span className="font-semibold">{f.roundOff >= 0 ? '+' : '−'} ₹{Math.abs(f.roundOff).toFixed(2)}</span>
                </div>
              )}
              <div className={`${sumRow} hidden md:flex`}>
                <span className="font-semibold">Total</span>
                <span className="text-[28px] font-semibold leading-none tracking-tight">{money(f.total)}</span>
              </div>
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
                className="field"
              />
            </label>
            <div>
              <span className="field-label">Paid by</span>
              <div className="chips">
                {PAY_METHODS.map(method => (
                  <button
                    key={method}
                    type="button"
                    className="chip"
                    aria-pressed={f.advancePaymentMethod === method}
                    onClick={() => f.setAdvancePaymentMethod(method)}
                  >
                    {method}
                  </button>
                ))}
              </div>
            </div>
            <div className="hidden md:flex items-baseline justify-between gap-4">
              <span className="text-neutral-600 dark:text-neutral-400">Still to pay</span>
              <span className={`text-xl tabular-nums ${due > 0.001 ? 'status-warn' : 'status-ok'}`}>{money(due)}</span>
            </div>

            <div>
              <span className="field-label">GST</span>
              {f.showTaxMode && (
                <div className="mb-3">
                  <TaxModeSwitch value={f.taxMode} onChange={f.changeTaxMode} />
                </div>
              )}
              {f.isIgst ? (
                <label className="block">
                  <span className="field-label">IGST %</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    value={f.igstPercentage}
                    onChange={(e) => f.setIgstPercentage(parseFloat(e.target.value) || 0)}
                    placeholder="0"
                    className="field"
                  />
                </label>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="field-label">CGST %</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="0.01"
                      value={f.cgstPercentage}
                      onChange={(e) => f.setCgstPercentage(parseFloat(e.target.value) || 0)}
                      placeholder="0"
                      className="field"
                    />
                  </label>
                  <label className="block">
                    <span className="field-label">SGST %</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="0.01"
                      value={f.sgstPercentage}
                      onChange={(e) => f.setSgstPercentage(parseFloat(e.target.value) || 0)}
                      placeholder="0"
                      className="field"
                    />
                  </label>
                </div>
              )}
              <label className={`${checkRow} mt-2`}>
                <input
                  type="checkbox"
                  checked={f.taxIncludesCharges}
                  onChange={(e) => f.setTaxIncludesCharges(e.target.checked)}
                  className={checkBox}
                />
                <span>Apply GST after transport and labour</span>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="field-label">Transport</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  value={f.transportCharges}
                  onChange={(e) => f.setTransportCharges(parseFloat(e.target.value) || 0)}
                  placeholder="0"
                  className="field"
                />
              </label>
              <label className="block">
                <span className="field-label">Labour</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  value={f.labourCharges}
                  onChange={(e) => f.setLabourCharges(parseFloat(e.target.value) || 0)}
                  placeholder="0"
                  className="field"
                />
              </label>
            </div>
            <label className="block">
              <span className="field-label">Lumpsum discount</span>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={f.lumpsumDiscount}
                onChange={(e) => f.setLumpsumDiscount(parseFloat(e.target.value) || 0)}
                placeholder="0"
                className="field"
              />
            </label>

            {/* Phone: opens the details below on their own */}
            <button
              type="button"
              onClick={() => { setMore(true); window.scrollTo(0, 0) }}
              className="md:hidden card flex items-center gap-3 min-h-[64px] px-4 py-2.5 text-left"
            >
              <span className="flex-1 min-w-0 flex flex-col gap-px">
                <span className="row-title">More details</span>
                <span className="row-sub">
                  {moreSummary}
                </span>
              </span>
              <ChevronRight size={20} className="shrink-0 text-neutral-600 dark:text-neutral-400" />
            </button>

            <label className="block">
              <span className="field-label">Notes (optional)</span>
              <textarea
                value={f.internalNotes}
                onChange={(e) => f.setInternalNotes(e.target.value)}
                rows={3}
                className="field"
              />
              <span className="block mt-1.5 text-[15px] text-neutral-600 dark:text-neutral-400">For your team only. Never printed.</span>
            </label>
          </section>

          {/* More details (phone: opened from the row above; computer: always shown) */}
          <section data-more className={`${moreOpen ? 'flex' : 'hidden md:flex'} flex-col gap-4 ${deskCard}`}>
            <h2 className="section-title hidden md:block">Details</h2>

            {showSites && (
              <div className="md:hidden">
                <span className="field-label">Site (optional)</span>
                {siteSelect()}
              </div>
            )}
            {!f.isWalkin && addressFields}

            <div>
              <span className="field-label">Salesperson (optional)</span>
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
              <label className="block">
                <span className="field-label">Print header</span>
                <select
                  value={f.letterheadId}
                  onChange={(e) => f.setLetterheadId(e.target.value)}
                  className="field"
                >
                  <option value="">Main (default)</option>
                  {f.letterheads.map(lh => (
                    <option key={lh.id} value={lh.id}>{lh.business_name} ({lh.label})</option>
                  ))}
                </select>
                <span className="block mt-1.5 text-[15px] text-neutral-600 dark:text-neutral-400">Shop name printed on this {kind}</span>
              </label>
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
              </>
            )}

            {f.hasItemDiscount && (
              <label className={checkRow}>
                <input
                  type="checkbox"
                  checked={f.showDiscountedRate}
                  onChange={(e) => f.setShowDiscountedRate(e.target.checked)}
                  className={checkBox}
                />
                <span className="flex flex-col">
                  <span className="font-semibold">Show discounted rate column</span>
                  <span className="text-[15px] text-neutral-600 dark:text-neutral-400">On the printed copy</span>
                </span>
              </label>
            )}
          </section>
        </div>
      </div>

      <div className="action-bar">
        {/* Phone: running figure and the way on */}
        {step === 2 && (
          <div className="md:hidden flex items-baseline justify-between gap-4">
            <span className="text-neutral-600 dark:text-neutral-400">{editing ? 'Amount' : 'Items total'}</span>
            <span className="text-[22px] font-semibold tabular-nums">{money(editing ? editing.amount : f.subtotal)}</span>
          </div>
        )}
        {step === 3 && !moreOpen && (
          <div className="md:hidden flex items-baseline justify-between gap-4">
            <span className="text-neutral-600 dark:text-neutral-400">Still to pay</span>
            <span className={`text-[22px] tabular-nums ${due > 0.001 ? '' : 'status-ok'} font-semibold`}>{money(due)}</span>
          </div>
        )}
        {editing ? (
          <button type="button" onClick={() => setEditingId(null)} className="btn btn-primary btn-lg md:hidden">Save item</button>
        ) : moreOpen ? (
          <button type="button" onClick={() => setMore(false)} className="btn btn-primary btn-lg md:hidden">Done</button>
        ) : step < 3 ? (
          <button type="button" onClick={goNext} className="btn btn-primary btn-lg md:hidden">
            {step === 1 ? 'Next: items' : 'Next: total'}
          </button>
        ) : null}

        <button
          type="button"
          onClick={f.cancel}
          className="btn btn-secondary hidden md:inline-flex"
        >
          Cancel
        </button>
        <button
          type="submit"
          title="Alt+S"
          disabled={f.isSubmitting || items.length === 0}
          className={`btn btn-primary btn-lg ${step === 3 && !moreOpen ? '' : 'hidden md:inline-flex'}`}
        >
          {f.isSubmitting ? f.savingLabel : f.saveLabel}
          {!f.isSubmitting && <span className="hidden md:inline text-sm font-normal opacity-70">Alt+S</span>}
        </button>
      </div>
    </form>
  )
}
