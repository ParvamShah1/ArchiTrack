'use client'

import { useState, useEffect, useRef } from 'react'
import { useSaveShortcut } from '@/lib/hooks/useSaveShortcut'
import { useSearchParams } from 'next/navigation'
import { createChallan } from '@/app/actions/challans'
import { getRateHistory } from '@/app/actions/rate-history'
import { getSitesByCustomer } from '@/app/actions/sites'
import { laminatePhotoPaths, laminatePhotoUrl } from '@/app/(main)/dashboard/sites/[id]/laminate-photo'
import { getLaminatesBySite } from '@/app/actions/laminates'
import { todayLocal } from '@/lib/utils'
import { useRouter } from 'next/navigation'
import { useEnterNavigation } from '@/lib/hooks/use-enter-navigation'
import { parseWood, resolveRateUnit, normalizeRateUnit, perPieceFactor, parseArea } from '@/lib/units'
import { useItemNames } from '@/components/item-names/use-item-names'
import { customerAddress } from '../walkin-customer-fields'
import ChallanFormView from './challan-form-view'
import { realItemName } from '@/lib/item-name-key'
import { autoPending, formStockError } from '@/lib/pending-items'

export default function CreateChallanForm({ nextChallanNumber, inventory, customers, letterheads = [], saveWalkinCustomers = false, inventoryEnabled = true, salespersonsEnabled = false, salespersons = [], canAddSalesperson = false, igstEnabled = false, itemNamesEnabled = false, pendingEnabled = false, prefill = null, sitesEnabled = true, walkinEnabled = true, notice = null }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const handleEnterNav = useEnterNavigation()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [challanNumber, setChallanNumber] = useState(nextChallanNumber)
  const [letterheadId, setLetterheadId] = useState(() => letterheads.find(l => l.is_default)?.id || '')

  // Walk-in toggle
  const [isWalkin, setIsWalkin] = useState(walkinEnabled && searchParams.get('walkin') === 'true')

  // Form fields
  // `prefill`: delivering a customer's pending items (Pending items → Make challan),
  // or just the customer (`startAtItems`, from the phone Home)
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
  const startCustomerId = prefill?.startAtItems ? prefill.customerId : null
  useEffect(() => { getRateHistory(startCustomerId).then(setRateHistory) }, [startCustomerId])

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

    if (pendingEnabled) newItem.pending = autoPending(items, newItem)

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
      photo: laminatePhotoUrl(laminatePhotoPaths(l)[0]),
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

        // Pending items: the line bills the full quantity; what the stock can't
        // cover (or what's typed in Pending) goes out later
        if (pendingEnabled && field === 'quantity') updated.pending = autoPending(items, updated)
        if (pendingEnabled && field === 'pending') {
          updated.pending = Math.min(value, Number(item.quantity) || 0)
          updated.keepOut = updated.pending > 0 ? item.quantity - updated.pending : null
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

    // Validate inventory quantities
    if (pendingEnabled) {
      const short = formStockError(items)
      if (short) return alert(short)
    } else {
      for (const item of items) {
        if (item.inventory_id && item.quantity > item.maxQuantity) {
          alert(`Insufficient stock for ${item.description}. Available: ${item.maxQuantity}`)
          return
        }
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

  // Everything the layout needs (challan-form-view.js draws it for phone and computer)
  const view = {
    mode: 'create',
    // Note shown above the form (delivering a customer's pending items)
    notice,
    formRef, handleSubmit, handleEnterNav, isSubmitting,
    backHref: '/dashboard/challans',
    cancel: () => router.push('/dashboard/challans'),
    saveLabel: isWalkin ? 'Create receipt' : 'Create challan',
    savingLabel: 'Creating…',
    // Walk-in switch (hidden when walk-ins are switched off for the business)
    showWalkinToggle: walkinEnabled,
    pickExisting: () => {
      setIsWalkin(false)
      setWalkinCustomerId('')
      setCustomerName('')
      setPhone('')
      setSelectedCustomerId('')
      setSiteAddress('')
    },
    pickWalkin: () => {
      setIsWalkin(true)
      setWalkinCustomerId('')
      setSelectedCustomerId('')
      setCustomerName('')
      setPhone('')
      setSites([])
      setSelectedSiteId('')
      setSiteAddress('')
    },
    pendingEnabled, startAtItems: !!prefill?.startAtItems,
    isWalkin, customers, saveWalkinCustomers,
    customerName, setCustomerName, phone, setPhone, walkinCustomerId,
    customerId: isWalkin ? walkinCustomerId : selectedCustomerId,
    selectWalkinCustomer: (c) => {
      setWalkinCustomerId(c?.id || '')
      if (c) {
        setCustomerName(c.name || '')
        setPhone(c.phone || '')
        const addr = customerAddress(c)
        if (addr) setSiteAddress(addr)
      }
    },
    selectedCustomerId, handleCustomerChange,
    sitesEnabled, sites, selectedSiteId, setSelectedSiteId, handleSiteChange,
    siteAddress, setSiteAddress, siteAddressInHindi, setSiteAddressInHindi,
    salespersonsEnabled, salespersons, canAddSalesperson,
    salesperson, setSalesperson, salespersonIds, setSalespersonIds,
    additionalPhone, setAdditionalPhone, date, setDate,
    challanNumber, setChallanNumber, letterheads, letterheadId, setLetterheadId,
    inventoryEnabled, inventory, inventoryOptions, multiWarehouse, recallRate,
    addInventoryItem, siteProductOptions, addSiteProduct, addCustomItem,
    items, updateItem, removeItem, applySuggestion, focusNewItem, itemNames, rateHistory,
    subtotal, hasItemDiscount, total, roundOff,
    taxIncludesCharges, setTaxIncludesCharges, showDiscountedRate, setShowDiscountedRate,
    showTaxMode, taxMode, changeTaxMode, isIgst,
    cgstPercentage, setCgstPercentage, cgstAmount,
    sgstPercentage, setSgstPercentage, sgstAmount,
    igstPercentage, setIgstPercentage, igstAmount,
    transportCharges, setTransportCharges, labourCharges, setLabourCharges,
    lumpsumDiscount, setLumpsumDiscount,
    advancePaid, setAdvancePaid, advancePaymentMethod, setAdvancePaymentMethod,
    notes: internalNotes, setNotes: setInternalNotes,
  }

  return <ChallanFormView f={view} />
}
