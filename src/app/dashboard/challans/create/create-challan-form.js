'use client'

import { useState, useEffect, useRef } from 'react'
import { useSaveShortcut } from '@/lib/hooks/useSaveShortcut'
import { useSearchParams } from 'next/navigation'
import { createChallan } from '@/app/actions/challans'
import { getRateHistory } from '@/app/actions/rate-history'
import { getSitesByCustomer } from '@/app/actions/sites'
import { getLaminatesBySite } from '@/app/actions/laminates'
import { todayLocal, autoGrowTextarea, formatDate } from '@/lib/utils'
import { useRouter } from 'next/navigation'
import { Plus, Trash2, Package, UserX, Users } from 'lucide-react'
import { useEnterNavigation } from '@/lib/hooks/use-enter-navigation'
import SearchableSelect from '@/components/searchable-select'
import { parseWood, resolveRateUnit, normalizeRateUnit, perPieceFactor, rateUnitSuffix, parseArea } from '@/lib/units'
import DescriptionSuggest from '@/components/description-suggest'
import { useItemNames } from '@/components/item-names/use-item-names'
import SalespersonPicker from '@/components/salesperson-picker'
import TaxModeSwitch from '@/components/tax-mode-switch'
import WalkinCustomerFields, { customerAddress } from '../walkin-customer-fields'
import { realItemName } from '@/lib/item-name-key'

export default function CreateChallanForm({ nextChallanNumber, inventory, customers, letterheads = [], saveWalkinCustomers = false, inventoryEnabled = true, salespersonsEnabled = false, salespersons = [], canAddSalesperson = false, igstEnabled = false, itemNamesEnabled = false, pendingEnabled = false, prefill = null, sitesEnabled = true, walkinEnabled = true }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const handleEnterNav = useEnterNavigation()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [challanNumber, setChallanNumber] = useState(nextChallanNumber)
  const [letterheadId, setLetterheadId] = useState(() => letterheads.find(l => l.is_default)?.id || '')

  // Walk-in toggle
  const [isWalkin, setIsWalkin] = useState(walkinEnabled && searchParams.get('walkin') === 'true')

  // Form fields
  // `prefill`: delivering a customer's pending items (Pending items → Make challan)
  const [selectedCustomerId, setSelectedCustomerId] = useState(prefill?.customerId || '')
  // Walk-in receipts: saved customer picked from the suggestions (if any)
  const [walkinCustomerId, setWalkinCustomerId] = useState('')
  const [customerName, setCustomerName] = useState(prefill?.customerName || '')

  const [sites, setSites] = useState([])
  const [selectedSiteId, setSelectedSiteId] = useState('')
  const [siteAddress, setSiteAddress] = useState('')
  const [siteAddressInHindi, setSiteAddressInHindi] = useState(false)
  // Laminate entries of the selected site, offered as quick-add challan items
  const [siteProducts, setSiteProducts] = useState([])

  const [phone, setPhone] = useState(prefill?.phone || '')
  const [additionalPhone, setAdditionalPhone] = useState('')
  const [salesperson, setSalesperson] = useState('')
  // Picked salesperson(s) when the Salespersons feature is on; `salesperson`
  // then only holds an old typed name that isn't matched yet.
  const [salespersonIds, setSalespersonIds] = useState(salespersonsEnabled ? (prefill?.salespersonIds || []) : [])

  const [date, setDate] = useState(todayLocal)
  const [items, setItems] = useState(() => (prefill?.lines || []).map(l => {
    const inv = inventory.find(i => i.id === l.inventoryId)
    const description = realItemName(inv)
    return {
      id: `pending-${l.pendingItemId}`,
      inventory_id: l.inventoryId,
      pending_item_id: l.pendingItemId,
      description,
      quantity: l.quantity,
      rate: 0,
      rate_unit: 'piece',
      area: parseArea(inv?.measurement),
      wood: parseWood(description),
      discount_type: 'amount',
      discount_value: 0,
      amount: 0,
      maxQuantity: inv?.quantity ?? l.quantity,
      warehouseName: inv?.warehouse?.name || null,
    }
  }))
  // Sites of the pre-picked customer
  useEffect(() => {
    if (sitesEnabled && prefill?.customerId) getSitesByCustomer(prefill.customerId).then(r => setSites(r || []))
  }, [prefill?.customerId, sitesEnabled])
  // id of a just-added custom item whose description input should grab focus
  const [focusItemId, setFocusItemId] = useState(null)
  const [cgstPercentage, setCgstPercentage] = useState(0)
  const [sgstPercentage, setSgstPercentage] = useState(0)
  // GST type: 'split' = CGST + SGST, 'igst' = IGST (inter-state). The switch
  // shows when the business enabled IGST, or this bill already uses it.
  const [taxMode, setTaxMode] = useState('split')
  const [igstPercentage, setIgstPercentage] = useState(0)

  const [transportCharges, setTransportCharges] = useState(0)
  const [labourCharges, setLabourCharges] = useState(0)
  const [lumpsumDiscount, setLumpsumDiscount] = useState(0)
  const [taxIncludesCharges, setTaxIncludesCharges] = useState(false)
  const [showDiscountedRate, setShowDiscountedRate] = useState(false)
  const [advancePaid, setAdvancePaid] = useState(0)
  const [advancePaymentMethod, setAdvancePaymentMethod] = useState('Cash')
  const [internalNotes, setInternalNotes] = useState('')

  // Self-recalling rates: last rate per item, per customer + global, mined
  // from past challans/quotations. Reloaded when the customer changes.
  const [rateHistory, setRateHistory] = useState(null)
  useEffect(() => { getRateHistory(null).then(setRateHistory) }, [])

  function normalizeDesc(text) {
    return String(text || '').trim().toLowerCase().replace(/\s+/g, ' ')
  }

  // Most recent rate for an item: this customer's first, then anyone's.
  function recallRate(inventoryId, descText) {
    if (!rateHistory) return null
    const keys = []
    if (inventoryId) keys.push(`inv:${inventoryId}`)
    const d = normalizeDesc(descText)
    if (d) keys.push(`desc:${d}`)
    for (const scope of ['customer', 'global']) {
      for (const key of keys) {
        const hit = rateHistory[scope]?.[key]
        if (hit) return hit
      }
    }
    return null
  }

  // Salespersons feature: the salesperson(s) saved on a customer
  function customerSalespersonIds(customerId) {
    if (!salespersonsEnabled || !customerId) return []
    return customers.find(c => c.id === customerId)?.salesperson_ids || []
  }

  // Handle Customer Selection
  async function handleCustomerChange(customerId) {
    setSelectedCustomerId(customerId)

    // Reset site selection
    setSites([])
    setSelectedSiteId('')
    setSiteAddress('')
    setSalesperson('')
    // The customer's own salesperson (set on the customer) is picked automatically
    setSalespersonIds(customerSalespersonIds(customerId))
    setSiteProducts([])
    getRateHistory(customerId || null).then(setRateHistory)

    if (customerId) {
        const customer = customers.find(c => c.id === customerId)
        if (customer) {
            setCustomerName(customer.name)
            setPhone(customer.phone)

            // Fetch sites (not when the Sites section is off)
            if (sitesEnabled) setSites(await getSitesByCustomer(customerId))
        }
    } else {
        setCustomerName('')
        setPhone('')
    }
  }

  // Handle Site Selection
  async function handleSiteChange(siteId) {
      setSelectedSiteId(siteId)
      setSiteProducts([])

      const site = sites.find(s => s.id === siteId)
      if (site) {
          setSiteAddress(`${site.flat_number}, ${site.address}`)
          // The site's salesperson wins; a site without one keeps the customer's
          const fromCustomer = customerSalespersonIds(selectedCustomerId)
          if (site.salesperson_ids?.length) {
            setSalesperson(salespersonsEnabled ? '' : (site.salesperson || ''))
            setSalespersonIds(site.salesperson_ids)
          } else if (site.salesperson || !fromCustomer.length) {
            setSalesperson(site.salesperson || '')
            setSalespersonIds([])
          } else {
            setSalesperson('')
            setSalespersonIds(fromCustomer)
          }

          // Fetch the site's laminate entries so they can be added as items
          const laminates = await getLaminatesBySite(siteId)
          if (Array.isArray(laminates)) setSiteProducts(laminates)
      } else {
          setSiteAddress('')
          setSalesperson('')
          setSalespersonIds(customerSalespersonIds(selectedCustomerId))
      }
  }

  // Per-unit discount: 'amount' = ₹ off each unit, 'percentage' = % off the rate.
  // When rate_unit is 'sqft', the effective rate is per square foot and scaled by area.
  function computeAmount(item) {
    const qty = parseFloat(item.quantity) || 0
    const rate = parseFloat(item.rate) || 0
    const d = parseFloat(item.discount_value) || 0
    const effRate = item.discount_type === 'percentage'
      ? Math.max(0, rate * (1 - d / 100))
      : Math.max(0, rate - d)
    const perUnit = effRate * perPieceFactor(item)
    return qty * perUnit
  }

  // Item names: stock lines print the name picked for this customer
  const itemNames = useItemNames({
    enabled: itemNamesEnabled && inventoryEnabled,
    customerId: isWalkin ? walkinCustomerId : selectedCustomerId,
    inventory,
    setItems,
  })

  // Add item from inventory
  function addInventoryItem(value) {
    const { inventoryId, pickedName } = itemNames.parsePick(value)
    const inventoryItem = inventory.find(i => i.id === inventoryId)
    if (!inventoryItem) return

    // Build description
    const realName = realItemName(inventoryItem)
    const { description, nameSource } = itemNames.startName(inventoryItem, pickedName)

    const newItem = {
      id: Date.now(),
      inventory_id: inventoryItem.id,
      description,
      nameSource,
      quantity: 1,
      rate: 0,
      rate_unit: 'piece',
      area: parseArea(inventoryItem.measurement),
      wood: parseWood(description) || parseWood(realName),
      discount_type: 'amount',
      discount_value: 0,
      amount: 0,
      maxQuantity: inventoryItem.quantity,
      warehouseName: inventoryItem.warehouse?.name || null
    }

    const hit = recallRate(inventoryItem.id, description)
    if (hit) {
      newItem.rate = hit.rate
      newItem.rate_unit = resolveRateUnit(hit.rate_unit, newItem)
      newItem.recalled = hit
      newItem.amount = computeAmount(newItem)
    }

    // No name to start with → put the cursor in the name box (its list opens)
    if (!description) setFocusItemId(newItem.id)
    setItems([...items, newItem])
  }

  // Site laminate entries expanded into one option per model
  // ("Merino 123, Century 456" in one room → two options)
  const siteProductOptions = siteProducts.flatMap(l =>
    String(l.model_name || '').split(',').map(s => s.trim()).filter(Boolean).map((model, idx) => ({
      value: `${l.id}:${idx}`,
      label: `${model} — ${l.room}`,
      model,
      room: l.room,
      laminateDescription: l.description,
    }))
  )

  // Add item from the selected site's laminate entries
  function addSiteProduct(value) {
    const opt = siteProductOptions.find(o => o.value === value)
    if (!opt) return

    const newItem = {
      id: Date.now(),
      inventory_id: null,
      description: `${opt.model} (${opt.room})`,
      quantity: 1,
      rate: 0,
      rate_unit: 'piece',
      area: parseArea(opt.model) || parseArea(opt.laminateDescription),
      wood: parseWood(`${opt.model} ${opt.laminateDescription || ''}`),
      discount_type: 'amount',
      discount_value: 0,
      amount: 0,
      maxQuantity: null
    }

    const hit = recallRate(null, `${opt.model} (${opt.room})`) || recallRate(null, opt.model)
    if (hit) {
      newItem.rate = hit.rate
      newItem.rate_unit = resolveRateUnit(hit.rate_unit, newItem)
      newItem.recalled = hit
      newItem.amount = computeAmount(newItem)
    }

    setItems([...items, newItem])
  }

  // Apply a history suggestion to a custom item: fills the description and
  // recalls its rate (customer-specific first, else the suggestion's own)
  function applySuggestion(id, s) {
    setItems(items.map(item => {
      if (item.id !== id) return item
      const hit = recallRate(null, s.description) || s
      const updated = { ...item, description: s.description, area: parseArea(s.description), wood: parseWood(s.description) }
      updated.rate = hit.rate
      updated.rate_unit = resolveRateUnit(hit.rate_unit, updated)
      updated.recalled = hit
      updated.amount = computeAmount(updated)
      return updated
    }))
  }

  // Add custom item
  function addCustomItem() {
    const newItem = {
      id: Date.now(),
      inventory_id: null,
      description: '',
      quantity: 1,
      rate: 0,
      rate_unit: 'piece',
      area: null,
      wood: null,
      discount_type: 'amount',
      discount_value: 0,
      amount: 0,
      maxQuantity: null
    }

    setItems([...items, newItem])
    setFocusItemId(newItem.id)
  }

  // Focus + scroll the freshly-added custom row into view. Guarded by
  // offsetParent so only the currently-visible input (mobile card OR desktop
  // table — both render the same id) claims focus.
  function focusNewItem(el, itemId) {
    if (el && itemId === focusItemId && el.offsetParent !== null) {
      el.focus()
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      setFocusItemId(null)
    }
  }

  // Update item
  function updateItem(id, field, value) {
    setItems(items.map(item => {
      if (item.id === id) {
        const updated = { ...item, [field]: value }

        // Pending items: more than the stock → bill what's there, keep the rest pending
        if (pendingEnabled && field === 'quantity' && item.inventory_id && !item.pending_item_id
            && item.maxQuantity > 0 && value > item.maxQuantity) {
          updated.quantity = item.maxQuantity
          updated.pending = value - item.maxQuantity
        }

        // Re-derive size from the description. Inventory lines keep their own
        // measurement; ones without it (e.g. grade × thickness) take a size typed in.
        if (field === 'description') {
          const inv = updated.inventory_id ? inventory.find(i => i.id === updated.inventory_id) : null
          updated.area = parseArea(inv?.measurement) || parseArea(value)
          updated.wood = parseWood(value) || (inv ? parseWood(itemNames.realName(inv)) : null)
          // Edited by hand → no longer follows the customer's last-billed name
          if (updated.nameSource) updated.nameSource = 'typed'
          updated.rate_unit = resolveRateUnit(updated.rate_unit, updated)
        }

        // Auto-calculate amount
        if (['quantity', 'rate', 'rate_unit', 'description', 'discount_type', 'discount_value'].includes(field)) {
          updated.amount = computeAmount(updated)
        }

        return updated
      }
      return item
    }))
  }

  // Remove item
  function removeItem(id) {
    setItems(items.filter(item => item.id !== id))
  }

  // Shared by the top add bar and the bottom add controls (mobile + desktop)
  // Show the warehouse on each pick only when the business runs more than one
  const multiWarehouse = new Set(inventory.map(i => i.warehouse_id).filter(Boolean)).size > 1
  const inventoryLabel = (item) => realItemName(item) + (multiWarehouse && item.warehouse?.name ? ` [${item.warehouse.name}]` : '') + ` (Stock: ${item.quantity})`
  const inventoryOptions = [
    ...inventory.map(item => ({ value: item.id, label: inventoryLabel(item) })),
    // Other names find the item too (only once something is typed)
    ...itemNames.searchOptions(inventoryLabel),
  ]

  // Calculate totals
  const subtotal = items.reduce((sum, item) => sum + (item.amount || 0), 0)
  // The print-side "Disc. Rate" column only applies when a line has a discount
  const hasItemDiscount = items.some(it => parseFloat(it.discount_value) > 0)
  const taxBase = taxIncludesCharges ? subtotal + transportCharges + labourCharges : subtotal
  const isIgst = taxMode === 'igst'
  const showTaxMode = igstEnabled || isIgst
  // Switching carries the rate across: 9% + 9% ⇄ 18% IGST
  function changeTaxMode(mode) {
    if (mode === taxMode) return
    if (mode === 'igst' && !igstPercentage) setIgstPercentage(cgstPercentage + sgstPercentage)
    if (mode === 'split' && !cgstPercentage && !sgstPercentage && igstPercentage) {
      setCgstPercentage(igstPercentage / 2)
      setSgstPercentage(igstPercentage / 2)
    }
    setTaxMode(mode)
  }
  const cgstAmount = isIgst ? 0 : (taxBase * cgstPercentage) / 100
  const sgstAmount = isIgst ? 0 : (taxBase * sgstPercentage) / 100
  const igstAmount = isIgst ? (taxBase * igstPercentage) / 100 : 0
  // Grand total is rounded to the nearest rupee; roundOff is the shown adjustment.
  // Lumpsum discount is the last line on the bill, so it comes off the grand
  // total after charges and tax. Clamped so the bill can't go negative.
  const grossTotal = subtotal + transportCharges + labourCharges + cgstAmount + sgstAmount + igstAmount
  const appliedDiscount = Math.min(Math.max(lumpsumDiscount, 0), grossTotal)
  const rawTotal = grossTotal - appliedDiscount
  const total = Math.round(rawTotal)
  const roundOff = total - rawTotal

  // Submit form
  // Alt+S saves the challan
  const formRef = useRef(null)
  useSaveShortcut(formRef)

  async function handleSubmit(e) {
    e.preventDefault()

    if (items.length === 0) {
      alert('Please add at least one item')
      return
    }
    if (itemNames.enabled && items.some(it => it.inventory_id && !String(it.description || '').trim())) {
      alert('Pick or type the name to print for every stock item')
      return
    }

    if (pendingEnabled && items.some(it => it.pending > 0) && !(isWalkin ? walkinCustomerId : selectedCustomerId)) {
      alert('Pick a customer to keep items pending')
      return
    }

    // Validate inventory quantities
    for (const item of items) {
      if (item.inventory_id && item.quantity > item.maxQuantity) {
        alert(`Insufficient stock for ${item.description}. Available: ${item.maxQuantity}`)
        return
      }
    }

    setIsSubmitting(true)

    const formData = new FormData()
    formData.append('customer_name', customerName)
    formData.append('customer_id', isWalkin ? walkinCustomerId : selectedCustomerId)
    formData.append('site_id', isWalkin ? '' : selectedSiteId)
    formData.append('site_address', siteAddress)
    formData.append('site_address_in_hindi', siteAddressInHindi ? 'true' : 'false')
    formData.append('phone', phone)
    formData.append('additional_phone', additionalPhone)
    formData.append('salesperson', salesperson)
    if (salespersonsEnabled) {
      salespersonIds.forEach(id => formData.append('salesperson_ids', id))
      formData.append('salesperson_legacy', salesperson)
    }
    formData.append('is_walkin', isWalkin ? 'true' : 'false')
    formData.append('letterhead_id', letterheadId)
    formData.append('challan_number', challanNumber)
    // Send the untouched suggestion too, so the server can tell a number the
    // user actually typed from the one it suggested at page load. Only an
    // edited number is honoured as-is; otherwise the server allocates a fresh
    // one at save time, which is what keeps the series free of skipped numbers.
    formData.append('prefilled_challan_number', nextChallanNumber || '')
    formData.append('date', date)
    formData.append('cgst_percentage', isIgst ? 0 : cgstPercentage)
    formData.append('sgst_percentage', isIgst ? 0 : sgstPercentage)
    formData.append('igst_percentage', isIgst ? igstPercentage : 0)
    formData.append('transport_charges', transportCharges)
    formData.append('labour_charges', labourCharges)
    formData.append('lumpsum_discount', lumpsumDiscount)
    formData.append('tax_includes_charges', taxIncludesCharges ? 'true' : 'false')
    formData.append('show_discounted_rate', showDiscountedRate && hasItemDiscount ? 'true' : 'false')
    formData.append('advance_paid', advancePaid)
    formData.append('advance_payment_method', advancePaymentMethod)
    formData.append('notes', internalNotes.trim())
    formData.append('items', JSON.stringify(items.map(item => ({
      inventory_id: item.inventory_id,
      description: item.description,
      quantity: item.quantity,
      rate: item.rate,
      rate_unit: normalizeRateUnit(item.rate_unit),
      discount_type: item.discount_type === 'percentage' ? 'percentage' : 'amount',
      discount_value: item.discount_value,
      amount: item.amount,
      pending_item_id: item.pending_item_id || null,
      pending_quantity: pendingEnabled && item.inventory_id ? (Number(item.pending) || 0) : 0
    }))))

    const result = await createChallan(formData)

    if (result.error) {
      alert('Error: ' + result.error)
      setIsSubmitting(false)
    } else {
      router.push(`/dashboard/challans/${result.challanId}`)
    }
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} onKeyDown={handleEnterNav} className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4 sm:p-6 md:p-8">
      {/* Walk-in Toggle (hidden when walk-ins are switched off for the business) */}
      {walkinEnabled && (
      <div className="flex flex-wrap items-center gap-2 sm:gap-3 mb-6 p-3 sm:p-4 bg-neutral-50 dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-neutral-800">
        <button
          type="button"
          onClick={() => {
            setIsWalkin(false)
            setWalkinCustomerId('')
            setCustomerName('')
            setPhone('')
            setSelectedCustomerId('')
            setSiteAddress('')
          }}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm transition-colors ${
            !isWalkin ? 'bg-brand text-brand-contrast shadow-sm' : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
          }`}
        >
          <Users size={16} />
          Existing Customer
        </button>
        <button
          type="button"
          onClick={() => {
            setIsWalkin(true)
            setWalkinCustomerId('')
            setSelectedCustomerId('')
            setCustomerName('')
            setPhone('')
            setSites([])
            setSelectedSiteId('')
            setSiteAddress('')
          }}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm transition-colors ${
            isWalkin ? 'bg-brand text-brand-contrast shadow-sm' : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
          }`}
        >
          <UserX size={16} />
          Walk-in Customer
        </button>
      </div>
      )}

      {/* Header Fields */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        {/* Challan Number */}
        <div>
          <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
            {isWalkin ? 'Receipt No.' : 'Challan No.'}
          </label>
          <input
            type="text"
            value={challanNumber}
            onChange={(e) => setChallanNumber(e.target.value)}
            required
            className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-xl font-mono font-bold text-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            Auto-generated — edit only if you need a specific number
          </p>
        </div>

        {letterheads.length > 0 && (
          <div>
            <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
              Print Header
            </label>
            <select
              value={letterheadId}
              onChange={(e) => setLetterheadId(e.target.value)}
              className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Main (default)</option>
              {letterheads.map(lh => (
                <option key={lh.id} value={lh.id}>{lh.business_name} ({lh.label})</option>
              ))}
            </select>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
              Shop name printed on this challan
            </p>
          </div>
        )}

        {isWalkin ? (
          <WalkinCustomerFields
            enabled={saveWalkinCustomers}
            customers={customers || []}
            customerName={customerName}
            onNameChange={setCustomerName}
            phone={phone}
            onPhoneChange={setPhone}
            selectedCustomerId={walkinCustomerId}
            onSelectCustomer={(c) => {
              setWalkinCustomerId(c?.id || '')
              if (c) {
                setCustomerName(c.name || '')
                setPhone(c.phone || '')
                const addr = customerAddress(c)
                if (addr) setSiteAddress(addr)
              }
            }}
          />
        ) : (
          <>
            {/* Existing: Customer Selection */}
            <div>
              <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
                Select Customer <span className="text-red-500">*</span>
              </label>
              <SearchableSelect
                value={selectedCustomerId}
                onChange={handleCustomerChange}
                required
                placeholder="Search customer..."
                options={(customers || []).map(c => ({ value: c.id, label: c.name }))}
              />
            </div>

            {/* Existing: Site Selection (hidden when the Sites section is off) */}
            {sitesEnabled && (
            <div>
                <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
                    Select Site (Optional)
                </label>
                <SearchableSelect
                    value={selectedSiteId}
                    onChange={handleSiteChange}
                    disabled={!selectedCustomerId || sites.length === 0}
                    clearable
                    placeholder="Search site..."
                    options={sites.map(site => ({
                      value: site.id,
                      label: `${site.address}${site.flat_number ? ` (${site.flat_number})` : ''}`
                    }))}
                />
            </div>
            )}
          </>
        )}

        {/* Site Address */}
        <div>
            <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
                {isWalkin || !sitesEnabled ? 'Address' : 'Site Address'}
            </label>
            <input
                type="text"
                value={siteAddress}
                onChange={(e) => {
                    setSiteAddress(e.target.value)
                    if (selectedSiteId) {
                        setSelectedSiteId('')
                    }
                }}
                placeholder={isWalkin || !sitesEnabled ? 'Enter address (optional)' : 'Auto-filled from site or type manually'}
                className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <label className="mt-2 flex items-center gap-2 text-sm text-neutral-600 dark:text-neutral-400 cursor-pointer">
                <input
                    type="checkbox"
                    checked={siteAddressInHindi}
                    onChange={(e) => setSiteAddressInHindi(e.target.checked)}
                    className="h-4 w-4 rounded border-neutral-300 dark:border-neutral-600 text-blue-600 focus:ring-blue-500"
                />
                Show site address in Hindi on the challan
            </label>
        </div>

        {/* Salesperson (auto-filled from site, editable) */}
        {salespersonsEnabled ? (
          <div>
            <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
              Salesperson <span className="text-neutral-400 dark:text-neutral-500">(Optional)</span>
            </label>
            <SalespersonPicker
              salespersons={salespersons}
              value={salespersonIds}
              onChange={setSalespersonIds}
              legacyText={salesperson}
              onLegacyChange={setSalesperson}
              canAdd={canAddSalesperson}
            />
          </div>
        ) : (
          <div>
              <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
                  Salesperson <span className="text-neutral-400 dark:text-neutral-500">(Optional)</span>
              </label>
              <input
                  type="text"
                  value={salesperson}
                  onChange={(e) => setSalesperson(e.target.value)}
                  placeholder="Auto-filled from site or type manually"
                  className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
          </div>
        )}

        {!isWalkin && (
          <>
            {/* Phone Number (read-only for existing) */}
            <div>
                <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
                    Phone Number
                </label>
                <input
                    type="text"
                    value={phone}
                    readOnly
                    className="w-full px-4 py-3 bg-neutral-100 dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 rounded-xl text-neutral-500 dark:text-neutral-400 cursor-not-allowed"
                />
            </div>

            {/* Additional Phone */}
            <div>
                <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
                    Additional Phone
                </label>
                <input
                    type="text"
                    value={additionalPhone}
                    onChange={(e) => setAdditionalPhone(e.target.value)}
                    placeholder="Enter alternate number"
                    className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
            </div>
          </>
        )}

        {/* Date */}
        <div>
          <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
            Date <span className="text-red-500">*</span>
          </label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
            className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* Add Item Buttons */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        {inventoryEnabled && (
          <div className="flex-1">
            <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
              Add from Inventory
            </label>
            <SearchableSelect
              value=""
              onChange={(id) => { if (id) addInventoryItem(id) }}
              placeholder="Search inventory item..."
              options={inventoryOptions}
            />
          </div>
        )}

        {!isWalkin && selectedSiteId && siteProductOptions.length > 0 && (
          <div className="flex-1">
            <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
              Add from Site Details
            </label>
            <SearchableSelect
              value=""
              onChange={(v) => { if (v) addSiteProduct(v) }}
              placeholder="Search site laminates..."
              options={siteProductOptions.map(({ value, label }) => ({ value, label }))}
            />
          </div>
        )}

        <div className="flex items-end">
          <button
            type="button"
            onClick={addCustomItem}
            className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-3 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium transition-colors whitespace-nowrap"
          >
            <Plus size={20} />
            Add Custom Item
          </button>
        </div>
      </div>

      {/* Items Table */}
      <div className="mb-8">
        <h3 className="text-lg font-semibold mb-4">Items</h3>

        {items.length === 0 ? (
          <div className="border-2 border-dashed border-neutral-300 dark:border-neutral-700 rounded-xl p-12 text-center">
            <Package size={48} className="mx-auto text-neutral-400 dark:text-neutral-500 mb-4" />
            <p className="text-neutral-600 dark:text-neutral-400">No items added yet</p>
            <p className="text-neutral-500 dark:text-neutral-400 text-sm mt-2">{inventoryEnabled ? 'Add items from inventory or create custom entries' : 'Add items with Add Custom Item'}</p>
          </div>
        ) : (
          <>
            {/* Mobile View (Cards) */}
            <div className="md:hidden space-y-4">
              {items.map((item) => (
                <div key={item.id} className="bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 space-y-4">
                  {/* Description */}
                  <div>
                    <label className="block text-xs font-semibold text-neutral-500 dark:text-neutral-400 uppercase mb-1">Description</label>
                    {item.inventory_id ? (
                      <div>
                        <DescriptionSuggest
                          inputRef={(el) => focusNewItem(el, item.id)}
                          value={item.description}
                          onChange={(v) => updateItem(item.id, 'description', v)}
                          onPick={(s) => updateItem(item.id, 'description', s.description)}
                          suggestions={itemNames.lineSuggestions(item)}
                          showAllOnFocus={itemNames.enabled}
                          placeholder={itemNames.enabled ? 'Pick or type the name to print' : undefined}
                          caption={itemNames.stockCaption(item)}
                          // Empty name is caught on save with a clear message (the hidden
                          // mobile/desktop copy would block the browser's own check silently)
                          required={!(itemNames.enabled && item.inventory_id)}
                          onInput={autoGrowTextarea}
                          className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-neutral-900 resize-none overflow-hidden"
                        />
                        <div className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
                          {multiWarehouse && item.warehouseName ? `${item.warehouseName} · ` : ''}Available: {item.maxQuantity}
                        </div>
                      </div>
                    ) : (
                      <DescriptionSuggest
                        inputRef={(el) => focusNewItem(el, item.id)}
                        value={item.description}
                        onChange={(v) => updateItem(item.id, 'description', v)}
                        onPick={(s) => applySuggestion(item.id, s)}
                        suggestions={rateHistory?.suggestions || []}
                        onInput={autoGrowTextarea}
                        className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-neutral-900 resize-none overflow-hidden"
                      />
                    )}
                  </div>

                  {/* Qty & Rate Grid */}
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-500 dark:text-neutral-400 uppercase mb-1">Qty</label>
                      <input
                        type="number"
                        min={item.inventory_id ? '1' : '0.001'}
                        step={item.inventory_id ? '1' : '0.001'}
                        max={item.maxQuantity || undefined}
                        value={item.quantity}
                        onChange={(e) => updateItem(item.id, 'quantity', (item.inventory_id ? parseInt(e.target.value) : parseFloat(e.target.value)) || 0)}
                        className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-neutral-900"
                        required
                      />
                      {pendingEnabled && item.inventory_id && !item.pending_item_id && (
                        <label className="mt-1.5 flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400">
                          <span className="whitespace-nowrap">Pending</span>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={item.pending || ''}
                            placeholder="0"
                            aria-label="Pending quantity"
                            onChange={(e) => updateItem(item.id, 'pending', Math.max(0, parseInt(e.target.value) || 0))}
                            className="w-full min-w-[56px] px-2 py-1.5 text-base md:text-sm border border-amber-300 dark:border-amber-500/40 rounded-lg bg-white dark:bg-neutral-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                          />
                        </label>
                      )}
                      {item.pending_item_id && (
                        <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">From pending</p>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-500 dark:text-neutral-400 uppercase mb-1">Rate</label>
                      <div className="flex gap-1">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.rate}
                          onChange={(e) => updateItem(item.id, 'rate', parseFloat(e.target.value) || 0)}
                          className="w-full min-w-[72px] px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-neutral-900"
                        />
                        {(item.area || item.wood) ? (
                          <select
                            value={item.rate_unit}
                            onChange={(e) => updateItem(item.id, 'rate_unit', e.target.value)}
                            className="shrink-0 px-1.5 py-2 border border-neutral-300 dark:border-neutral-700 rounded-lg text-base md:text-xs bg-white dark:bg-neutral-900"
                            title="Rate unit"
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
                        <p className="text-[10px] text-neutral-500 dark:text-neutral-400 mt-1">
                          {item.area.sqft} sqft/pc → ₹{((item.rate || 0) * item.area.sqft).toFixed(2)}/pc
                        </p>
                      ) : null}
                      {item.rate_unit === 'sqmtr' && item.area ? (
                        <p className="text-[10px] text-neutral-500 dark:text-neutral-400 mt-1">
                          {item.area.sqm.toFixed(3)} sqmtr/pc → ₹{((item.rate || 0) * item.area.sqm).toFixed(2)}/pc
                        </p>
                      ) : null}
                      {item.rate_unit === 'rft' && item.wood ? (
                        <p className="text-[10px] text-neutral-500 dark:text-neutral-400 mt-1">
                          {item.wood.lengthFt} ft/pc → ₹{((parseFloat(item.rate) || 0) * item.wood.lengthFt).toFixed(2)}/pc
                        </p>
                      ) : null}
                      {item.rate_unit === 'cft' && item.wood?.cftPerPiece ? (
                        <p className="text-[10px] text-neutral-500 dark:text-neutral-400 mt-1">
                          {item.wood.cftPerPiece.toFixed(3)} cft/pc → ₹{((parseFloat(item.rate) || 0) * item.wood.cftPerPiece).toFixed(2)}/pc
                        </p>
                      ) : null}
                      {item.recalled && Number(item.rate) === Number(item.recalled.rate) && (
                        <p className="text-[10px] text-neutral-500 dark:text-neutral-400 mt-1">Last: ₹{item.recalled.rate}{rateUnitSuffix(item.recalled.rate_unit)}{item.recalled.date ? ` · ${formatDate(item.recalled.date)}` : ''}</p>
                      )}
                    </div>
                  </div>

                  {/* Discount */}
                  <div>
                    <label className="block text-xs font-semibold text-neutral-500 dark:text-neutral-400 uppercase mb-1">Discount</label>
                    <div className="flex gap-2">
                      <select
                        value={item.discount_type}
                        onChange={(e) => updateItem(item.id, 'discount_type', e.target.value)}
                        className="px-2 py-2 border border-neutral-300 dark:border-neutral-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-neutral-900 text-base md:text-sm"
                      >
                        <option value="amount">₹</option>
                        <option value="percentage">%</option>
                      </select>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.discount_value}
                        onChange={(e) => updateItem(item.id, 'discount_value', e.target.value)}
                        className="flex-1 px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-neutral-900"
                      />
                    </div>
                  </div>

                  {/* Amount & Action */}
                  <div className="flex justify-between items-center pt-3 border-t border-neutral-200 dark:border-neutral-800">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-500 dark:text-neutral-400 uppercase">Amount</label>
                      <span className="text-lg font-bold text-neutral-900 dark:text-neutral-100">₹{item.amount.toFixed(2)}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      className="text-red-600 dark:text-red-400 hover:text-red-700 p-2 hover:bg-red-50 rounded-lg transition-colors"
                    >
                      <Trash2 size={20} />
                    </button>
                  </div>
                </div>
              ))}

              {/* Bottom add controls — keep "Add" reachable right under the
                  last row on mobile so you don't scroll back up after each item */}
              {inventoryEnabled && (
                <SearchableSelect
                  value=""
                  onChange={(id) => { if (id) addInventoryItem(id) }}
                  placeholder="Add from inventory..."
                  options={inventoryOptions}
                />
              )}
              <button
                type="button"
                onClick={addCustomItem}
                className="w-full flex items-center justify-center gap-2 px-5 py-3 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium transition-colors"
              >
                <Plus size={20} />
                Add Custom Item
              </button>
            </div>

            {/* Mobile Summary Section */}
            <div className="md:hidden mt-4 bg-neutral-50 dark:bg-neutral-900 p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 space-y-3">
              <label className="flex items-start gap-2 text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={taxIncludesCharges}
                  onChange={(e) => setTaxIncludesCharges(e.target.checked)}
                  className="mt-0.5 accent-brand"
                />
                <span>Apply GST after Transport &amp; Labour <span className="text-neutral-500 dark:text-neutral-500">(tax base = subtotal + charges)</span></span>
              </label>
              {hasItemDiscount && (
                <label className="flex items-start gap-2 text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showDiscountedRate}
                    onChange={(e) => setShowDiscountedRate(e.target.checked)}
                    className="mt-0.5 accent-brand"
                  />
                  <span>Show discounted rate column on print</span>
                </label>
              )}

              <div className="flex justify-between text-sm">
                <span className="text-neutral-600 dark:text-neutral-400">Subtotal</span>
                <span className="font-semibold">₹{subtotal.toFixed(2)}</span>
              </div>

              {showTaxMode && (
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-neutral-600 dark:text-neutral-400">GST type</span>
                  <TaxModeSwitch value={taxMode} onChange={changeTaxMode} />
                </div>
              )}
              {isIgst ? (
                <div className="flex justify-between items-center text-sm gap-4">
                  <div className="flex items-center gap-2">
                    <span className="text-neutral-600 dark:text-neutral-400">IGST %</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={igstPercentage}
                      onChange={(e) => setIgstPercentage(parseFloat(e.target.value) || 0)}
                      className="w-16 px-2 py-1 border border-neutral-300 dark:border-neutral-700 rounded text-base md:text-sm text-center focus:outline-none focus:ring-1 focus:ring-brand"
                      placeholder="0"
                    />
                  </div>
                  <span>₹{igstAmount.toFixed(2)}</span>
                </div>

              ) : (
                <>
                  <div className="flex justify-between items-center text-sm gap-4">
                    <div className="flex items-center gap-2">
                      <span className="text-neutral-600 dark:text-neutral-400">CGST %</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={cgstPercentage}
                        onChange={(e) => setCgstPercentage(parseFloat(e.target.value) || 0)}
                        className="w-16 px-2 py-1 border border-neutral-300 dark:border-neutral-700 rounded text-base md:text-sm text-center focus:outline-none focus:ring-1 focus:ring-brand"
                        placeholder="0"
                      />
                    </div>
                    <span>₹{cgstAmount.toFixed(2)}</span>
                  </div>

                  <div className="flex justify-between items-center text-sm gap-4">
                    <div className="flex items-center gap-2">
                      <span className="text-neutral-600 dark:text-neutral-400">SGST %</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={sgstPercentage}
                        onChange={(e) => setSgstPercentage(parseFloat(e.target.value) || 0)}
                        className="w-16 px-2 py-1 border border-neutral-300 dark:border-neutral-700 rounded text-base md:text-sm text-center focus:outline-none focus:ring-1 focus:ring-brand"
                        placeholder="0"
                      />
                    </div>
                    <span>₹{sgstAmount.toFixed(2)}</span>
                  </div>

                </>
              )}
              <div className="flex justify-between items-center text-sm gap-4">
                <span className="text-neutral-600 dark:text-neutral-400">Transport</span>
                <div className="flex items-center gap-2">
                  <span className="text-neutral-400 dark:text-neutral-500">₹</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={transportCharges}
                    onChange={(e) => setTransportCharges(parseFloat(e.target.value) || 0)}
                    className="w-24 px-2 py-1 border border-neutral-300 dark:border-neutral-700 rounded text-base md:text-sm text-right focus:outline-none focus:ring-1 focus:ring-brand"
                    placeholder="0.00"
                  />
                </div>
              </div>

              <div className="flex justify-between items-center text-sm gap-4">
                <span className="text-neutral-600 dark:text-neutral-400">Labour</span>
                <div className="flex items-center gap-2">
                  <span className="text-neutral-400 dark:text-neutral-500">₹</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={labourCharges}
                    onChange={(e) => setLabourCharges(parseFloat(e.target.value) || 0)}
                    className="w-24 px-2 py-1 border border-neutral-300 dark:border-neutral-700 rounded text-base md:text-sm text-right focus:outline-none focus:ring-1 focus:ring-brand"
                    placeholder="0.00"
                  />
                </div>
              </div>
              <div className="flex justify-between items-center text-sm gap-4">
                <span className="text-neutral-600 dark:text-neutral-400">Lumpsum Discount</span>
                <div className="flex items-center gap-2">
                  <span className="text-neutral-400 dark:text-neutral-500">− ₹</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={lumpsumDiscount}
                    onChange={(e) => setLumpsumDiscount(parseFloat(e.target.value) || 0)}
                    className="w-24 px-2 py-1 border border-neutral-300 dark:border-neutral-700 rounded text-base md:text-sm text-right focus:outline-none focus:ring-1 focus:ring-brand"
                    placeholder="0.00"
                  />
                </div>
              </div>

              {Math.abs(roundOff) >= 0.01 && (
                <div className="flex justify-between items-center text-sm gap-4">
                  <span className="text-neutral-600 dark:text-neutral-400">Round Off</span>
                  <span>{roundOff >= 0 ? '+' : '−'}₹{Math.abs(roundOff).toFixed(2)}</span>
                </div>
              )}

              <div className="flex justify-between items-center pt-3 border-t border-neutral-300 dark:border-neutral-700 font-bold text-lg">
                <span>Total</span>
                <span>₹{total.toFixed(2)}</span>
              </div>

              <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 space-y-2">
                <label className="block text-xs font-semibold text-neutral-500 dark:text-neutral-400 uppercase">Advance Paid</label>
                <div className="flex gap-2">
                  <select
                    value={advancePaymentMethod}
                    onChange={(e) => setAdvancePaymentMethod(e.target.value)}
                    className="px-2 py-1.5 border border-neutral-300 dark:border-neutral-700 rounded text-base md:text-sm bg-white dark:bg-neutral-900"
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cheque">Cheque</option>
                    <option value="Card">Card</option>
                    <option value="Other">Other</option>
                  </select>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    max={total}
                    value={advancePaid}
                    onChange={(e) => setAdvancePaid(parseFloat(e.target.value) || 0)}
                    className="flex-1 px-3 py-1.5 border border-neutral-300 dark:border-neutral-700 rounded text-base md:text-sm text-right focus:outline-none focus:ring-1 focus:ring-brand"
                    placeholder="0.00"
                  />
                </div>
                {advancePaid > 0 && (
                  <div className="flex justify-between items-center text-sm pt-1">
                    <span className="text-neutral-600 dark:text-neutral-400">Pending</span>
                    <span className={`font-semibold ${total - advancePaid > 0.001 ? 'text-orange-600 dark:text-orange-400' : 'text-green-600 dark:text-green-400'}`}>
                      ₹{Math.max(0, total - advancePaid).toFixed(2)}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Desktop View (Table) */}
            <div className="hidden md:block border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-hidden">
              <table className="w-full">
                <thead className="bg-neutral-100 dark:bg-neutral-800">
                  <tr>
                    <th className="px-4 py-3 text-left text-sm font-semibold">Description</th>
                    <th className="px-4 py-3 text-center text-sm font-semibold w-32">Qty</th>
                    <th className="px-4 py-3 text-right text-sm font-semibold w-44">Rate</th>
                    <th className="px-4 py-3 text-center text-sm font-semibold w-40">Discount</th>
                    <th className="px-4 py-3 text-right text-sm font-semibold w-32">Amount</th>
                    <th className="px-4 py-3 w-16"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-4 py-3 align-top">
                        {item.inventory_id ? (
                          <div>
                            <DescriptionSuggest
                              inputRef={(el) => focusNewItem(el, item.id)}
                              value={item.description}
                              onChange={(v) => updateItem(item.id, 'description', v)}
                              onPick={(s) => updateItem(item.id, 'description', s.description)}
                              suggestions={itemNames.lineSuggestions(item)}
                              showAllOnFocus={itemNames.enabled}
                              placeholder={itemNames.enabled ? 'Pick or type the name to print' : undefined}
                              caption={itemNames.stockCaption(item)}
                              // Empty name is caught on save with a clear message (the hidden
                              // mobile/desktop copy would block the browser's own check silently)
                              required={!(itemNames.enabled && item.inventory_id)}
                              onInput={autoGrowTextarea}
                              className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none overflow-hidden"
                            />
                            <div className="text-sm text-neutral-500 dark:text-neutral-400">
                              From {multiWarehouse && item.warehouseName ? item.warehouseName : 'inventory'} (Available: {item.maxQuantity})
                            </div>
                          </div>
                        ) : (
                          <DescriptionSuggest
                            inputRef={(el) => focusNewItem(el, item.id)}
                            value={item.description}
                            onChange={(v) => updateItem(item.id, 'description', v)}
                            onPick={(s) => applySuggestion(item.id, s)}
                            suggestions={rateHistory?.suggestions || []}
                            onInput={autoGrowTextarea}
                            className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none overflow-hidden"
                          />
                        )}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <input
                          type="number"
                          min={item.inventory_id ? '1' : '0.001'}
                          step={item.inventory_id ? '1' : '0.001'}
                          max={item.maxQuantity || undefined}
                          value={item.quantity}
                          onChange={(e) => updateItem(item.id, 'quantity', (item.inventory_id ? parseInt(e.target.value) : parseFloat(e.target.value)) || 0)}
                          className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded-lg text-center focus:outline-none focus:ring-2 focus:ring-blue-500"
                          required
                        />
                        {pendingEnabled && item.inventory_id && !item.pending_item_id && (
                          <label className="mt-1.5 flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400">
                            <span className="whitespace-nowrap">Pending</span>
                            <input
                              type="number"
                              min="0"
                              step="1"
                              value={item.pending || ''}
                              placeholder="0"
                              aria-label="Pending quantity"
                              onChange={(e) => updateItem(item.id, 'pending', Math.max(0, parseInt(e.target.value) || 0))}
                              className="w-full min-w-[56px] px-2 py-1.5 text-base md:text-sm border border-amber-300 dark:border-amber-500/40 rounded-lg text-center bg-white dark:bg-neutral-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                            />
                          </label>
                        )}
                        {item.pending_item_id && (
                          <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">From pending</p>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="flex gap-1 items-center">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.rate}
                            onChange={(e) => updateItem(item.id, 'rate', parseFloat(e.target.value) || 0)}
                            className="w-full min-w-[72px] px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded-lg text-right focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                          {(item.area || item.wood) ? (
                            <select
                              value={item.rate_unit}
                              onChange={(e) => updateItem(item.id, 'rate_unit', e.target.value)}
                              className="shrink-0 px-1.5 py-2 border border-neutral-300 dark:border-neutral-700 rounded-lg text-base md:text-xs bg-white dark:bg-neutral-900"
                              title="Rate unit"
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
                          <p className="text-[10px] text-neutral-500 dark:text-neutral-400 mt-1 text-right">
                            {item.area.sqft} sqft/pc → ₹{((item.rate || 0) * item.area.sqft).toFixed(2)}/pc
                          </p>
                        ) : null}
                        {item.rate_unit === 'sqmtr' && item.area ? (
                          <p className="text-[10px] text-neutral-500 dark:text-neutral-400 mt-1 text-right">
                            {item.area.sqm.toFixed(3)} sqmtr/pc → ₹{((item.rate || 0) * item.area.sqm).toFixed(2)}/pc
                          </p>
                        ) : null}
                        {item.rate_unit === 'rft' && item.wood ? (
                          <p className="text-[10px] text-neutral-500 dark:text-neutral-400 mt-1 text-right">
                            {item.wood.lengthFt} ft/pc → ₹{((parseFloat(item.rate) || 0) * item.wood.lengthFt).toFixed(2)}/pc
                          </p>
                        ) : null}
                        {item.rate_unit === 'cft' && item.wood?.cftPerPiece ? (
                          <p className="text-[10px] text-neutral-500 dark:text-neutral-400 mt-1 text-right">
                            {item.wood.cftPerPiece.toFixed(3)} cft/pc → ₹{((parseFloat(item.rate) || 0) * item.wood.cftPerPiece).toFixed(2)}/pc
                          </p>
                        ) : null}
                        {item.recalled && Number(item.rate) === Number(item.recalled.rate) && (
                        <p className="text-[10px] text-neutral-500 dark:text-neutral-400 mt-1 text-right">Last: ₹{item.recalled.rate}{rateUnitSuffix(item.recalled.rate_unit)}{item.recalled.date ? ` · ${formatDate(item.recalled.date)}` : ''}</p>
                      )}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="flex gap-1">
                          <select
                            value={item.discount_type}
                            onChange={(e) => updateItem(item.id, 'discount_type', e.target.value)}
                            className="px-2 py-2 border border-neutral-300 dark:border-neutral-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-neutral-900 text-base md:text-sm"
                            title="Discount type"
                          >
                            <option value="amount">₹</option>
                            <option value="percentage">%</option>
                          </select>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.discount_value}
                            onChange={(e) => updateItem(item.id, 'discount_value', e.target.value)}
                            className="w-full px-2 py-2 border border-neutral-300 dark:border-neutral-700 rounded-lg text-right focus:outline-none focus:ring-2 focus:ring-blue-500"
                            placeholder="0"
                          />
                        </div>
                      </td>
                      <td className="px-4 py-3 align-top pt-[21px] text-right font-semibold">
                        ₹{item.amount.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                        className="p-2 hover:bg-red-100 text-red-600 dark:text-red-400 rounded-lg transition-colors"
                      >
                        <Trash2 size={18} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-neutral-50 dark:bg-neutral-900">
                {/* Bottom add controls — same as mobile: add the next item
                    right under the last row without scrolling back up */}
                <tr className="border-t border-neutral-200 dark:border-neutral-800">
                  <td colSpan="6" className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="flex-1">
                        {inventoryEnabled && (
                          <SearchableSelect
                            value=""
                            onChange={(id) => { if (id) addInventoryItem(id) }}
                            placeholder="Add from inventory..."
                            options={inventoryOptions}
                          />
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={addCustomItem}
                        className="flex items-center justify-center gap-2 px-5 py-3 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium transition-colors whitespace-nowrap"
                      >
                        <Plus size={20} />
                        Add Custom Item
                      </button>
                    </div>
                  </td>
                </tr>
                <tr className="border-t border-neutral-200 dark:border-neutral-800">
                  <td colSpan="6" className="px-4 py-2">
                    <label className="flex items-center gap-2 text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer justify-end">
                      <input
                        type="checkbox"
                        checked={taxIncludesCharges}
                        onChange={(e) => setTaxIncludesCharges(e.target.checked)}
                        className="accent-brand"
                      />
                      <span>Apply GST after Transport &amp; Labour <span className="text-neutral-500 dark:text-neutral-500">(tax base includes charges)</span></span>
                    </label>
                  </td>
                </tr>
                {hasItemDiscount && (
                  <tr className="border-t border-neutral-200 dark:border-neutral-800">
                    <td colSpan="6" className="px-4 py-2">
                      <label className="flex items-center gap-2 text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer justify-end">
                        <input
                          type="checkbox"
                          checked={showDiscountedRate}
                          onChange={(e) => setShowDiscountedRate(e.target.checked)}
                          className="accent-brand"
                        />
                        <span>Show discounted rate column on print</span>
                      </label>
                    </td>
                  </tr>
                )}
                <tr>
                  <td colSpan="4" className="px-4 py-2 text-right text-sm">
                    Subtotal
                  </td>
                  <td className="px-4 py-2 text-right font-semibold">
                    ₹{subtotal.toFixed(2)}
                  </td>
                  <td></td>
                </tr>
                {showTaxMode && (
                  <tr>
                    <td colSpan="6" className="px-4 py-2">
                      <div className="flex items-center justify-end gap-3 text-sm">
                        <span className="text-neutral-600 dark:text-neutral-400">GST type</span>
                        <TaxModeSwitch value={taxMode} onChange={changeTaxMode} />
                      </div>
                    </td>
                  </tr>
                )}
                {isIgst ? (
                  <tr>
                    <td colSpan="3" className="px-4 py-2">
                      <div className="flex items-center gap-2">
                        <label className="text-sm text-neutral-600 dark:text-neutral-400">IGST %</label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={igstPercentage}
                          onChange={(e) => setIgstPercentage(parseFloat(e.target.value) || 0)}
                          className="w-20 px-2 py-1 border border-neutral-300 dark:border-neutral-700 rounded text-sm text-center"
                          placeholder="0"
                        />
                      </div>
                    </td>
                    <td className="px-4 py-2 text-right text-sm">
                      IGST ({igstPercentage}%)
                    </td>
                    <td className="px-4 py-2 text-right">
                      ₹{igstAmount.toFixed(2)}
                    </td>
                    <td></td>
                  </tr>
                ) : (
                  <>
                    <tr>
                      <td colSpan="3" className="px-4 py-2">
                        <div className="flex items-center gap-2">
                          <label className="text-sm text-neutral-600 dark:text-neutral-400">CGST %</label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={cgstPercentage}
                            onChange={(e) => setCgstPercentage(parseFloat(e.target.value) || 0)}
                            className="w-20 px-2 py-1 border border-neutral-300 dark:border-neutral-700 rounded text-sm text-center"
                            placeholder="0"
                          />
                        </div>
                      </td>
                      <td className="px-4 py-2 text-right text-sm">
                        CGST ({cgstPercentage}%)
                      </td>
                      <td className="px-4 py-2 text-right">
                        ₹{cgstAmount.toFixed(2)}
                      </td>
                      <td></td>
                    </tr>
                    <tr>
                      <td colSpan="3" className="px-4 py-2">
                        <div className="flex items-center gap-2">
                          <label className="text-sm text-neutral-600 dark:text-neutral-400">SGST %</label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={sgstPercentage}
                            onChange={(e) => setSgstPercentage(parseFloat(e.target.value) || 0)}
                            className="w-20 px-2 py-1 border border-neutral-300 dark:border-neutral-700 rounded text-sm text-center"
                            placeholder="0"
                          />
                        </div>
                      </td>
                      <td className="px-4 py-2 text-right text-sm">
                        SGST ({sgstPercentage}%)
                      </td>
                      <td className="px-4 py-2 text-right">
                        ₹{sgstAmount.toFixed(2)}
                      </td>
                      <td></td>
                    </tr>
                  </>
                )}
                <tr>
                  <td colSpan="3" className="px-4 py-2">
                    <div className="flex items-center gap-2">
                      <label className="text-sm text-neutral-600 dark:text-neutral-400">Transport</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={transportCharges}
                        onChange={(e) => setTransportCharges(parseFloat(e.target.value) || 0)}
                        className="w-32 px-2 py-1 border border-neutral-300 dark:border-neutral-700 rounded text-sm text-right"
                        placeholder="0.00"
                      />
                    </div>
                  </td>
                  <td className="px-4 py-2 text-right text-sm">
                    Transport Charges
                  </td>
                  <td className="px-4 py-2 text-right">
                    ₹{transportCharges.toFixed(2)}
                  </td>
                  <td></td>
                </tr>
                <tr>
                  <td colSpan="3" className="px-4 py-2">
                    <div className="flex items-center gap-2">
                      <label className="text-sm text-neutral-600 dark:text-neutral-400">Labour</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={labourCharges}
                        onChange={(e) => setLabourCharges(parseFloat(e.target.value) || 0)}
                        className="w-32 px-2 py-1 border border-neutral-300 dark:border-neutral-700 rounded text-sm text-right"
                        placeholder="0.00"
                      />
                    </div>
                  </td>
                  <td className="px-4 py-2 text-right text-sm">
                    Labour Charges
                  </td>
                  <td className="px-4 py-2 text-right">
                    ₹{labourCharges.toFixed(2)}
                  </td>
                  <td></td>
                </tr>
                <tr>
                  <td colSpan="3" className="px-4 py-2">
                    <div className="flex items-center gap-2">
                      <label className="text-sm text-neutral-600 dark:text-neutral-400">Lumpsum Discount</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={lumpsumDiscount}
                        onChange={(e) => setLumpsumDiscount(parseFloat(e.target.value) || 0)}
                        className="w-32 px-2 py-1 border border-neutral-300 dark:border-neutral-700 rounded text-base md:text-sm text-right"
                        placeholder="0.00"
                      />
                    </div>
                  </td>
                  <td className="px-4 py-2 text-right text-sm">Lumpsum Discount</td>
                  <td className="px-4 py-2 text-right">− ₹{lumpsumDiscount.toFixed(2)}</td>
                  <td></td>
                </tr>
                {Math.abs(roundOff) >= 0.01 && (
                  <tr>
                    <td colSpan="4" className="px-4 py-2 text-right text-sm">Round Off</td>
                    <td className="px-4 py-2 text-right tabular-nums">
                      {roundOff >= 0 ? '+' : '−'}₹{Math.abs(roundOff).toFixed(2)}
                    </td>
                    <td></td>
                  </tr>
                )}
                <tr className="border-t-2 border-neutral-300 dark:border-neutral-700">
                  <td colSpan="4" className="px-4 py-4 text-right font-semibold text-lg">
                    Total
                  </td>
                  <td className="px-4 py-4 text-right font-bold text-xl">
                    ₹{total.toFixed(2)}
                  </td>
                  <td></td>
                </tr>
                <tr className="border-t border-neutral-200 dark:border-neutral-800">
                  <td colSpan="3" className="px-4 py-2">
                    <div className="flex items-center gap-2">
                      <label className="text-sm text-neutral-600 dark:text-neutral-400">Advance Paid</label>
                      <select
                        value={advancePaymentMethod}
                        onChange={(e) => setAdvancePaymentMethod(e.target.value)}
                        className="px-2 py-1 border border-neutral-300 dark:border-neutral-700 rounded text-base md:text-sm bg-white dark:bg-neutral-900"
                      >
                        <option value="Cash">Cash</option>
                        <option value="UPI">UPI</option>
                        <option value="Bank Transfer">Bank Transfer</option>
                        <option value="Cheque">Cheque</option>
                        <option value="Card">Card</option>
                        <option value="Other">Other</option>
                      </select>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        max={total}
                        value={advancePaid}
                        onChange={(e) => setAdvancePaid(parseFloat(e.target.value) || 0)}
                        className="w-32 px-2 py-1 border border-neutral-300 dark:border-neutral-700 rounded text-sm text-right"
                        placeholder="0.00"
                      />
                    </div>
                  </td>
                  <td className="px-4 py-2 text-right text-sm">Paid</td>
                  <td className="px-4 py-2 text-right tabular-nums">
                    ₹{advancePaid.toFixed(2)}
                  </td>
                  <td></td>
                </tr>
                {advancePaid > 0 && (
                  <tr>
                    <td colSpan="4" className="px-4 py-2 text-right text-sm">Pending</td>
                    <td className={`px-4 py-2 text-right font-semibold tabular-nums ${total - advancePaid > 0.001 ? 'text-orange-600 dark:text-orange-400' : 'text-green-600 dark:text-green-400'}`}>
                      ₹{Math.max(0, total - advancePaid).toFixed(2)}
                    </td>
                    <td></td>
                  </tr>
                )}
              </tfoot>
            </table>
          </div>
          </>
        )}
      </div>

      {/* Internal Notes */}
      <div className="mb-8">
        <label className="block text-sm font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
          Notes
        </label>
        <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-2">
          For your team&apos;s reference only — never printed on the challan
        </p>
        <textarea
          value={internalNotes}
          onChange={(e) => setInternalNotes(e.target.value)}
          rows={3}
          placeholder="e.g. delivery instructions, pending items, special pricing reason..."
          className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-neutral-900 resize-y"
        />
      </div>

      {/* Submit Button */}
      <div className="flex justify-end gap-3">
        <button
          type="button"
          onClick={() => router.push('/dashboard/challans')}
          className="px-6 py-3 bg-neutral-200 dark:bg-neutral-700 hover:bg-neutral-300 rounded-xl font-medium transition-colors"
        >
          Cancel
        </button>
        <button
          type="submit"
          title="Alt+S"
          disabled={isSubmitting || items.length === 0}
          className="px-6 py-3 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isSubmitting ? 'Creating...' : (isWalkin ? 'Create Receipt' : 'Create Challan')}
          {!isSubmitting && <span className="ml-2 text-xs opacity-70 hidden sm:inline">Alt+S</span>}
        </button>
      </div>
    </form>
  )
}
