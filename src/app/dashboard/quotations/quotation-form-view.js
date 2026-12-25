'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Plus, Trash2 } from 'lucide-react'
import SearchableSelect from '@/components/searchable-select'
import SalespersonPicker from '@/components/salesperson-picker'
import DescriptionSuggest from '@/components/description-suggest'
import { ItemPhoto } from './item-photo'
import { autoGrowTextarea, formatDate } from '@/lib/utils'
import { rateUnitSuffix } from '@/lib/units'

/**
 * The screen for the create and edit quotation forms. All state, handlers and
 * the submit logic live in the form components; they pass everything in as `f`
 * (and the form's ref on its own).
 *
 * Phone: three steps (who, items, total); steps not showing stay mounted.
 * Computer: one page, customer and items on the left, total and details on the right.
 */

function money(n) {
  return '₹' + (Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })
}

function isPhone() {
  return typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches
}

function firstInvalid(root) {
  return root?.querySelector('input:invalid, select:invalid, textarea:invalid') || null
}

function SumRow({ label, value, strong = false }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 py-2.5 ${strong ? 'text-[19px] font-semibold' : ''}`}>
      <span className={strong ? '' : 'muted'}>{label}</span>
      <span className="tabular-nums font-semibold text-right">{value}</span>
    </div>
  )
}

export default function QuotationFormView({ f, formRef }) {
  const [step, setStep] = useState(1)

  const namesMissing = f.itemNames.enabled && f.items.some(it => it.inventory_id && !String(it.description || '').trim())

  function goTo(n) {
    setStep(n)
    if (typeof window !== 'undefined') window.scrollTo(0, 0)
  }

  // Phone: move on only when this step's fields are filled in properly
  function next() {
    const bad = firstInvalid(formRef.current?.querySelector(`[data-step="${step}"]`))
    if (bad) {
      bad.reportValidity()
      return
    }
    if (step === 2) {
      if (f.items.length === 0) {
        alert('Please add at least one item')
        return
      }
      if (namesMissing) {
        alert('Pick or type the name to print for every stock item')
        return
      }
    }
    goTo(step + 1)
  }

  // The form is noValidate so a field on a step that is not showing cannot
  // block saving without a message: the same browser checks run here, and the
  // phone jumps to the step that has the problem.
  function onSubmit(e) {
    const phone = isPhone()
    if (phone && step < 3) {
      e.preventDefault()
      next()
      return
    }
    const bad = firstInvalid(e.currentTarget)
    if (bad) {
      e.preventDefault()
      const badStep = Number(bad.closest('[data-step]')?.dataset.step) || step
      if (phone && badStep !== step) {
        goTo(badStep)
        setTimeout(() => bad.reportValidity(), 80)
      } else {
        bad.reportValidity()
      }
      return
    }
    if (phone && namesMissing) goTo(2)
    f.handleSubmit(e)
  }

  const addressLabel = f.isWalkin || !f.sitesEnabled ? 'Address' : 'Site address'
  const phoneTitle = step === 1 ? 'Who is it for?' : step === 2 ? (f.customerName || 'Items') : 'Total'
  const showSiteProducts = !f.isWalkin && f.selectedSiteId && f.siteProductOptions.length > 0
  const hidden = (n) => (step === n ? '' : 'hidden md:block')

  return (
    <form ref={formRef} onSubmit={onSubmit} onKeyDown={f.handleEnterNav} noValidate>
      <header className="flex items-center gap-2 min-h-[48px] mb-4 md:mb-5">
        {step > 1 && (
          <button type="button" onClick={() => goTo(step - 1)} aria-label="Back" className="btn-icon-plain -ml-3 md:hidden">
            <ArrowLeft size={24} />
          </button>
        )}
        <Link
          href={f.backHref}
          aria-label="Back"
          className={`btn-icon-plain -ml-3 ${step > 1 ? 'hidden md:inline-grid' : ''}`}
        >
          <ArrowLeft size={24} />
        </Link>
        <div className="flex-1 min-w-0">
          <h1 className="page-title">
            <span className="md:hidden">{phoneTitle}</span>
            <span className="hidden md:inline">{f.title} <span className="tabular-nums">{f.number}</span></span>
          </h1>
          <p className="page-sub md:hidden">{f.title}, step {step} of 3</p>
        </div>
      </header>

      <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_400px] xl:gap-6 xl:items-start">
        <div className="flex flex-col gap-5 min-w-0">
          {/* Step 1: who */}
          <section data-step="1" className={`${hidden(1)} md:card md:p-6`}>
            <h2 className="section-title hidden md:block mb-3">Customer</h2>
            {f.showWalkinSwitch && (
              <div className="chips mb-4">
                <button type="button" className="chip" aria-pressed={!f.isWalkin} onClick={f.pickCustomerMode}>
                  My customers
                </button>
                <button type="button" className="chip" aria-pressed={f.isWalkin} onClick={f.pickWalkinMode}>
                  Walk-in
                </button>
              </div>
            )}

            <div className="flex flex-col gap-4 md:grid md:grid-cols-2">
              {f.isWalkin ? (
                <>
                  <div>
                    <label className="field-label" htmlFor="q-customer-name">Customer name</label>
                    <input
                      id="q-customer-name"
                      type="text"
                      value={f.customerName}
                      onChange={(e) => f.setCustomerName(e.target.value)}
                      required
                      className="field"
                    />
                  </div>
                  <div>
                    <label className="field-label" htmlFor="q-walkin-phone">Phone number (optional)</label>
                    <input
                      id="q-walkin-phone"
                      type="text"
                      inputMode="tel"
                      value={f.phone}
                      onChange={(e) => f.setPhone(e.target.value)}
                      className="field"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="field-label">Customer</label>
                    <SearchableSelect
                      value={f.selectedCustomerId}
                      onChange={f.handleCustomerChange}
                      required
                      placeholder="Search customer"
                      options={(f.customers || []).map(c => ({ value: c.id, label: c.name }))}
                    />
                  </div>
                  {f.sitesEnabled && (
                    <div>
                      <label className="field-label">Site (optional)</label>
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
                    </div>
                  )}
                </>
              )}
              <div className="md:col-span-2">
                <label className="field-label" htmlFor="q-address">{addressLabel} (optional)</label>
                <input
                  id="q-address"
                  type="text"
                  value={f.siteAddress}
                  onChange={(e) => {
                    f.setSiteAddress(e.target.value)
                    if (f.selectedSiteId) f.setSelectedSiteId('')
                  }}
                  placeholder={f.isWalkin || !f.sitesEnabled ? '' : 'Filled from the site, or type it'}
                  className="field"
                />
              </div>
            </div>
          </section>

          {/* Step 2: items */}
          <section data-step="2" className={hidden(2)}>
            <div className="flex flex-wrap items-center justify-between gap-x-4 mb-3">
              <h2 className="section-title">Items</h2>
              <label className="flex items-center gap-3 min-h-[44px] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={f.includePhotos}
                  onChange={(e) => f.setIncludePhotos(e.target.checked)}
                  className="w-5 h-5 shrink-0 accent-brand"
                />
                <span>Include photos <span className="muted">(a photo for each line, printed too)</span></span>
              </label>
            </div>

            {f.items.length === 0 ? (
              <p className="muted py-6">{f.inventoryEnabled ? 'No items yet. Pick from stock or add a custom item.' : 'No items yet. Add a custom item.'}</p>
            ) : (
              <div className="flex flex-col gap-3 mb-4">
                <div className="hidden lg:grid lg:grid-cols-[minmax(0,1fr)_84px_168px_150px_100px_44px] lg:gap-3 px-4 text-sm font-medium muted">
                  <span>Item</span>
                  <span>Qty</span>
                  <span>Rate</span>
                  <span>Discount</span>
                  <span className="text-right">Amount</span>
                  <span />
                </div>
                {f.items.map(item => (
                  <div
                    key={item.id}
                    className="card p-4 grid grid-cols-2 gap-3 lg:grid-cols-[minmax(0,1fr)_84px_168px_150px_100px_44px] lg:items-start"
                  >
                    <div className="col-span-2 lg:col-span-1 min-w-0 flex flex-col gap-2">
                      {f.includePhotos && (
                        <ItemPhoto item={item} onChange={(patch) => f.updateItemPhoto(item.id, patch)} />
                      )}
                      <div>
                        <label className="field-label lg:hidden">Name on the quotation</label>
                        <DescriptionSuggest
                          value={item.description}
                          onChange={(v) => f.updateItem(item.id, 'description', v)}
                          onPick={(sug) => item.inventory_id ? f.updateItem(item.id, 'description', sug.description) : f.applySuggestion(item.id, sug)}
                          suggestions={item.inventory_id ? f.itemNames.lineSuggestions(item) : (f.rateHistory?.suggestions || [])}
                          showAllOnFocus={f.itemNames.enabled && !!item.inventory_id}
                          placeholder={f.itemNames.enabled && item.inventory_id ? 'Pick or type the name to print' : undefined}
                          caption={f.itemNames.stockCaption(item)}
                          // An empty stock-item name is caught on save with a clear message
                          required={!(f.itemNames.enabled && item.inventory_id)}
                          onInput={autoGrowTextarea}
                          className="field field-sm !min-h-[44px] !py-2.5 resize-none overflow-hidden"
                        />
                        {item.maxQuantity != null && (
                          <p className="text-sm muted mt-1">
                            {f.multiWarehouse && item.warehouseName ? `${item.warehouseName}, ` : ''}{item.maxQuantity} in stock
                          </p>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="field-label lg:hidden">Quantity</label>
                      <input
                        type="number"
                        inputMode="decimal"
                        aria-label="Quantity"
                        min={item.inventory_id ? 1 : 0.001}
                        step={item.inventory_id ? 1 : 0.001}
                        value={item.quantity}
                        onChange={(e) => f.updateItem(item.id, 'quantity', item.inventory_id && e.target.value !== '' ? String(Math.trunc(Number(e.target.value))) : e.target.value)}
                        className="field field-sm"
                        required
                      />
                    </div>

                    <div className="min-w-0">
                      <label className="field-label lg:hidden">Rate</label>
                      <div className="flex gap-1.5">
                        <input
                          type="number"
                          inputMode="decimal"
                          aria-label="Rate"
                          min="0"
                          step="0.01"
                          value={item.rate}
                          onChange={(e) => f.updateItem(item.id, 'rate', e.target.value)}
                          className="field field-sm min-w-[64px]"
                        />
                        {(item.area || item.wood) ? (
                          <select
                            value={item.rate_unit}
                            onChange={(e) => f.updateItem(item.id, 'rate_unit', e.target.value)}
                            className="field field-sm w-auto shrink-0 pl-2 !pr-6"
                            aria-label="Rate is per"
                          >
                            <option value="piece">/pc</option>
                            {!item.wood && item.area ? <option value="sqft">/sqft</option> : null}
                            {!item.wood && item.area ? <option value="sqmtr">/sqmtr</option> : null}
                            {item.wood ? <option value="rft">/rft</option> : null}
                            {item.wood?.cftPerPiece ? <option value="cft">/cft</option> : null}
                          </select>
                        ) : null}
                      </div>
                      {item.rate_unit === 'sqft' && item.area ? (
                        <p className="text-xs muted mt-1">
                          {item.area.sqft} sqft/pc → ₹{((parseFloat(item.rate) || 0) * item.area.sqft).toFixed(2)}/pc
                        </p>
                      ) : null}
                      {item.rate_unit === 'sqmtr' && item.area ? (
                        <p className="text-xs muted mt-1">
                          {item.area.sqm.toFixed(3)} sqmtr/pc → ₹{((parseFloat(item.rate) || 0) * item.area.sqm).toFixed(2)}/pc
                        </p>
                      ) : null}
                      {item.rate_unit === 'rft' && item.wood ? (
                        <p className="text-xs muted mt-1">
                          {item.wood.lengthFt} ft/pc → ₹{((parseFloat(item.rate) || 0) * item.wood.lengthFt).toFixed(2)}/pc
                        </p>
                      ) : null}
                      {item.rate_unit === 'cft' && item.wood?.cftPerPiece ? (
                        <p className="text-xs muted mt-1">
                          {item.wood.cftPerPiece.toFixed(3)} cft/pc → ₹{((parseFloat(item.rate) || 0) * item.wood.cftPerPiece).toFixed(2)}/pc
                        </p>
                      ) : null}
                      {item.recalled && Number(item.rate) === Number(item.recalled.rate) && (
                        <p className="text-xs muted mt-1">
                          Last: ₹{item.recalled.rate}{rateUnitSuffix(item.recalled.rate_unit)}{item.recalled.date ? `, ${formatDate(item.recalled.date)}` : ''}
                        </p>
                      )}
                    </div>

                    <div className="min-w-0">
                      <label className="field-label lg:hidden">Discount</label>
                      <div className="flex gap-1.5">
                        <select
                          value={item.discount_type}
                          onChange={(e) => f.updateItem(item.id, 'discount_type', e.target.value)}
                          className="field field-sm w-auto shrink-0 pl-2 !pr-6"
                          aria-label="Discount in"
                        >
                          <option value="amount">₹</option>
                          <option value="percentage">%</option>
                        </select>
                        <input
                          type="number"
                          inputMode="decimal"
                          aria-label="Discount"
                          min="0"
                          step="0.01"
                          value={item.discount_value}
                          onChange={(e) => f.updateItem(item.id, 'discount_value', e.target.value)}
                          className="field field-sm min-w-0"
                        />
                      </div>
                    </div>

                    <div className="flex items-end justify-between gap-2 lg:contents">
                      <div className="lg:pt-2.5 lg:text-right">
                        <span className="field-label lg:hidden">Amount</span>
                        <span className="text-[17px] font-semibold tabular-nums">{money(item.amount)}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => f.removeItem(item.id)}
                        aria-label="Remove item"
                        className="btn-icon-plain text-red-700 dark:text-red-400"
                      >
                        <Trash2 size={20} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Add an item */}
            <div className="flex flex-col gap-3 md:flex-row md:items-end">
              {f.inventoryEnabled && (
                <div className="flex-1 min-w-0">
                  <label className="field-label">From stock</label>
                  <SearchableSelect
                    value=""
                    onChange={(id) => { if (id) f.addInventoryItem(id) }}
                    placeholder="Search stock item"
                    options={f.inventoryOptions}
                  />
                </div>
              )}
              {showSiteProducts && (
                <div className="flex-1 min-w-0">
                  <label className="field-label">From site laminates</label>
                  <SearchableSelect
                    value=""
                    onChange={(v) => { if (v) f.addSiteProduct(v) }}
                    placeholder="Search site laminates"
                    options={f.siteProductOptions.map(({ value, label }) => ({ value, label }))}
                  />
                </div>
              )}
              <button type="button" onClick={f.addCustomItem} className="btn btn-secondary md:h-[54px]">
                <Plus size={20} />
                Custom item
              </button>
            </div>
          </section>
        </div>

        {/* Step 3: total and details */}
        <section data-step="3" className={`${step === 3 ? 'flex' : 'hidden md:flex'} flex-col gap-5 mt-5 xl:mt-0`}>
          <div className="hero md:hidden flex items-end justify-between gap-3">
            <span className="hero-label min-w-0 break-words">{f.customerName || 'Total'}</span>
            <span className="hero-value">{money(f.total)}</span>
          </div>

          <div className="list-card">
            <div className="md:hidden divide-y divide-neutral-100 dark:divide-neutral-800">
              {f.items.map(item => (
                <div key={item.id} className="flex items-baseline justify-between gap-3 py-2.5">
                  <span className="min-w-0 break-words whitespace-pre-line">{item.quantity} × {item.description}</span>
                  <span className="tabular-nums font-semibold shrink-0">{money(item.amount)}</span>
                </div>
              ))}
            </div>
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
            <SumRow label="Total" value={money(f.total)} strong />
          </div>

          <div className="flex flex-col gap-4 md:card md:p-6">
            {f.showTaxMode && (
              <div>
                <span className="field-label">GST</span>
                <div className="chips">
                  <button type="button" aria-pressed={f.taxMode === 'split'} className="chip" onClick={() => f.changeTaxMode('split')}>
                    CGST + SGST
                  </button>
                  <button type="button" aria-pressed={f.taxMode === 'igst'} className="chip" onClick={() => f.changeTaxMode('igst')}>
                    IGST
                  </button>
                </div>
              </div>
            )}
            {f.isIgst ? (
              <div>
                <label className="field-label" htmlFor="q-igst">IGST %</label>
                <input
                  id="q-igst"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  value={f.igstPercentage}
                  onChange={(e) => f.setIgstPercentage(parseFloat(e.target.value) || 0)}
                  className="field"
                />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="field-label" htmlFor="q-cgst">CGST %</label>
                  <input
                    id="q-cgst"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    value={f.cgstPercentage}
                    onChange={(e) => f.setCgstPercentage(parseFloat(e.target.value) || 0)}
                    className="field"
                  />
                </div>
                <div>
                  <label className="field-label" htmlFor="q-sgst">SGST %</label>
                  <input
                    id="q-sgst"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    value={f.sgstPercentage}
                    onChange={(e) => f.setSgstPercentage(parseFloat(e.target.value) || 0)}
                    className="field"
                  />
                </div>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="field-label" htmlFor="q-transport">Transport</label>
                <input
                  id="q-transport"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  value={f.transportCharges}
                  onChange={(e) => f.setTransportCharges(parseFloat(e.target.value) || 0)}
                  className="field"
                />
              </div>
              <div>
                <label className="field-label" htmlFor="q-labour">Labour</label>
                <input
                  id="q-labour"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  value={f.labourCharges}
                  onChange={(e) => f.setLabourCharges(parseFloat(e.target.value) || 0)}
                  className="field"
                />
              </div>
            </div>
            <label className="flex items-center gap-3 min-h-[44px] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={f.taxIncludesCharges}
                onChange={(e) => f.setTaxIncludesCharges(e.target.checked)}
                className="w-5 h-5 shrink-0 accent-brand"
              />
              <span>Charge GST on transport and labour too</span>
            </label>
            <div>
              <label className="field-label" htmlFor="q-lumpsum">Lumpsum discount</label>
              <input
                id="q-lumpsum"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={f.lumpsumDiscount}
                onChange={(e) => f.setLumpsumDiscount(parseFloat(e.target.value) || 0)}
                className="field"
              />
            </div>
            {f.hasItemDiscount && (
              <label className="flex items-center gap-3 min-h-[44px] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={f.showDiscountedRate}
                  onChange={(e) => f.setShowDiscountedRate(e.target.checked)}
                  className="w-5 h-5 shrink-0 accent-brand"
                />
                <span>Show discounted rate column <span className="muted">(on the printed copy)</span></span>
              </label>
            )}
          </div>

          <div className="flex flex-col gap-4 md:card md:p-6">
            <h2 className="section-title">More details</h2>
            {f.salespersonsEnabled && (
              <div>
                <label className="field-label">Salesperson (optional)</label>
                <SalespersonPicker
                  salespersons={f.salespersons}
                  value={f.salespersonIds}
                  onChange={f.setSalespersonIds}
                  canAdd={f.canAddSalesperson}
                />
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="field-label" htmlFor="q-date">Date</label>
                <input
                  id="q-date"
                  type="date"
                  value={f.date}
                  onChange={(e) => f.setDate(e.target.value)}
                  required
                  className="field"
                />
              </div>
              <div>
                <label className="field-label" htmlFor="q-number">Quotation number</label>
                <input id="q-number" type="text" value={f.number} disabled className="field tabular-nums" />
              </div>
            </div>
            {f.letterheads.length > 0 && (
              <div>
                <label className="field-label" htmlFor="q-letterhead">Print header</label>
                <select
                  id="q-letterhead"
                  value={f.letterheadId}
                  onChange={(e) => f.setLetterheadId(e.target.value)}
                  className="field"
                >
                  <option value="">Main (default)</option>
                  {f.letterheads.map(lh => (
                    <option key={lh.id} value={lh.id}>{lh.business_name} ({lh.label})</option>
                  ))}
                </select>
                <p className="text-[15px] muted mt-1">Shop name printed on this quotation</p>
              </div>
            )}
            {!f.isWalkin && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="field-label" htmlFor="q-phone">Phone number</label>
                  <input id="q-phone" type="text" value={f.phone} readOnly className="field bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400" />
                </div>
                <div>
                  <label className="field-label" htmlFor="q-phone2">Additional phone</label>
                  <input
                    id="q-phone2"
                    type="text"
                    inputMode="tel"
                    value={f.additionalPhone}
                    onChange={(e) => f.setAdditionalPhone(e.target.value)}
                    className="field"
                  />
                </div>
              </div>
            )}
            <div>
              <label className="field-label" htmlFor="q-notes">Notes (optional)</label>
              <textarea
                id="q-notes"
                value={f.notes}
                onChange={(e) => f.setNotes(e.target.value)}
                rows={2}
                placeholder="Validity, terms, remarks"
                className="field"
              />
            </div>
          </div>
        </section>
      </div>

      <div className="action-bar">
        {step > 1 && (
          <div className="flex items-baseline justify-between gap-3 md:hidden">
            <span className="muted">{step === 2 ? 'Items total' : 'Total'}</span>
            <span className="text-[22px] font-semibold tabular-nums">{money(step === 2 ? f.subtotal : f.total)}</span>
          </div>
        )}
        {step < 3 && (
          <button type="button" onClick={next} className="btn btn-primary btn-lg md:hidden">
            {step === 1 ? 'Next: items' : 'Next: total'}
          </button>
        )}
        <button type="button" onClick={f.onCancel} className="btn btn-secondary hidden md:inline-flex">
          Cancel
        </button>
        <button
          type="submit"
          title="Alt+S"
          disabled={f.isSubmitting || f.items.length === 0}
          className={`btn btn-primary btn-lg ${step === 3 ? '' : 'hidden md:inline-flex'}`}
        >
          {f.isSubmitting ? f.submittingLabel : f.submitLabel}
        </button>
      </div>
    </form>
  )
}
