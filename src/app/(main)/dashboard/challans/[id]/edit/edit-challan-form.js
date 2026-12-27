'use client'

import { useState, useEffect, useRef } from 'react'
import { useSaveShortcut } from '@/lib/hooks/useSaveShortcut'
import { updateChallan } from '@/app/actions/challans'
import { getRateHistory } from '@/app/actions/rate-history'
import { getSitesByCustomer } from '@/app/actions/sites'
import { laminatePhotoPaths, laminatePhotoUrl } from '@/app/(main)/dashboard/sites/[id]/laminate-photo'
import { getLaminatesBySite } from '@/app/actions/laminates'
import { todayLocal } from '@/lib/utils'
import { useRouter } from 'next/navigation'
import { useEnterNavigation } from '@/lib/hooks/use-enter-navigation'
import { parseWood, resolveRateUnit, normalizeRateUnit, perPieceFactor, parseArea } from '@/lib/units'
import { useItemNames } from '@/components/item-names/use-item-names'
import { customerAddress } from '../../walkin-customer-fields'
import ChallanFormView from '../../create/challan-form-view'
import { realItemName } from '@/lib/item-name-key'
import { autoPending, deliveredQty, formStockError, pendingFingerprint, stockTaken } from '@/lib/pending-items'

export default function EditChallanForm({ challan, inventory, customers, initialSites, letterheads = [], saveWalkinCustomers = false, inventoryEnabled = true, salespersonsEnabled = false, salespersons = [], canAddSalesperson = false, igstEnabled = false, itemNamesEnabled = false, pendingEnabled = false, sitesEnabled = true, walkinEnabled = true }) {
  const router = useRouter()
  const handleEnterNav = useEnterNavigation()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [challanNumber, setChallanNumber] = useState(challan.challan_number)
  const [letterheadId, setLetterheadId] = useState(challan.letterhead_id || '')

  // Walk-in toggle — initialized from challan
  const [isWalkin, setIsWalkin] = useState(challan.is_walkin || false)

  // Form fields — pre-populated from challan
  const [selectedCustomerId, setSelectedCustomerId] = useState(challan.customer_id || '')
  // Walk-in receipts: the saved customer this receipt is linked to (if any)
  const [walkinCustomerId, setWalkinCustomerId] = useState(challan.is_walkin ? (challan.customer_id || '') : '')
  const [customerName, setCustomerName] = useState(challan.customer_name || '')

  const [sites, setSites] = useState(initialSites || [])
  const [selectedSiteId, setSelectedSiteId] = useState(challan.site_id || '')
  const [siteAddress, setSiteAddress] = useState(challan.site_address || '')
  const [siteAddressInHindi, setSiteAddressInHindi] = useState(challan.site_address_in_hindi || false)

  const [phone, setPhone] = useState(challan.phone || '')
  const [additionalPhone, setAdditionalPhone] = useState(challan.additional_phone || '')
  const [salesperson, setSalesperson] = useState(salespersonsEnabled && challan.salesperson_ids?.length ? '' : (challan.salesperson || ''))
  // Picked salesperson(s) when the Salespersons feature is on; `salesperson`
  // then only holds an old typed name that isn't matched yet.
  const [salespersonIds, setSalespersonIds] = useState(salespersonsEnabled ? (challan.salesperson_ids || []) : [])

  const [date, setDate] = useState(challan.date || todayLocal())

  // What this challan already took out of stock: free for its own lines again
  const [heldStock] = useState(() => stockTaken(challan.challan_items))

  // Initialize items from existing challan items
  const [items, setItems] = useState(
    challan.challan_items.map((item, index) => {
      // Area: prefer the linked inventory row's measurement; fall back to any
      // size embedded in the description (covers deleted inventory + custom items)
      const inv = item.inventory_id ? inventory.find(i => i.id === item.inventory_id) : null
      const area = parseArea(inv?.measurement) || parseArea(item.description)
      const wood = parseWood(item.description)
      return {
        id: Date.now() + index,
        inventory_id: item.inventory_id,
        // Line made from a customer's pending item — kept so it still counts as delivered
        pending_item_id: item.pending_item_id || null,
        description: item.description,
        quantity: item.quantity,
        rate: item.rate || 0,
        rate_unit: resolveRateUnit(item.rate_unit, { area, wood }),
        area,
        wood,
        discount_type: item.discount_type === 'percentage' ? 'percentage' : 'amount',
        discount_value: item.discount_value || 0,
        amount: item.amount || 0,
        // Pending goods: saved as they are; what already went out stays out
        // when the quantity is changed
        pending: Number(item.pending_quantity) || 0,
        keepOut: Number(item.pending_quantity) > 0 ? deliveredQty(item) : null,
        maxQuantity: !item.inventory_id ? null
          : pendingEnabled ? (Number(inv?.quantity) || 0) + (heldStock.get(item.inventory_id) || 0)
          : inv ? inv.quantity + item.quantity : item.quantity,
        warehouseName: inv?.warehouse?.name || null
      }
    })
  )
  // id of a just-added custom item whose description input should grab focus
  const [focusItemId, setFocusItemId] = useState(null)

  const [cgstPercentage, setCgstPercentage] = useState(challan.cgst_percentage || 0)
  const [sgstPercentage, setSgstPercentage] = useState(challan.sgst_percentage || 0)
  // GST type: 'split' = CGST + SGST, 'igst' = IGST (inter-state). The switch
  // shows when the business enabled IGST, or this bill already uses it.
  const [taxMode, setTaxMode] = useState(Number(challan.igst_percentage) > 0 ? 'igst' : 'split')
  const [igstPercentage, setIgstPercentage] = useState(Number(challan.igst_percentage) || 0)
  const [transportCharges, setTransportCharges] = useState(challan.transport_charges || 0)
  const [labourCharges, setLabourCharges] = useState(challan.labour_charges || 0)
  const [lumpsumDiscount, setLumpsumDiscount] = useState(Number(challan.lumpsum_discount) || 0)
  const [taxIncludesCharges, setTaxIncludesCharges] = useState(!!challan.tax_includes_charges)
  const [showDiscountedRate, setShowDiscountedRate] = useState(!!challan.show_discounted_rate)
  const [advancePaid, setAdvancePaid] = useState(Number(challan.advance_paid) || 0)
  const [advancePaymentMethod, setAdvancePaymentMethod] = useState(challan.advance_payment_method || 'Cash')
  const [internalNotes, setInternalNotes] = useState(challan.notes || '')

  // Laminate entries of the selected site, offered as quick-add challan items
  const [siteProducts, setSiteProducts] = useState([])

  // Self-recalling rates: last rate per item, per customer + global.
  // Applies to newly added items only — saved rates are never touched.
  const [rateHistory, setRateHistory] = useState(null)
  useEffect(() => {
    getRateHistory(challan.customer_id || null).then(setRateHistory)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function normalizeDesc(text) {
    return String(text || '').trim().toLowerCase().replace(/\s+/g, ' ')
  }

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

  // Load laminates for the challan's pre-selected site on mount
  useEffect(() => {
    if (!challan.site_id) return
    getLaminatesBySite(challan.site_id).then(laminates => {
      if (Array.isArray(laminates)) setSiteProducts(laminates)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Handle Customer Selection
  async function handleCustomerChange(customerId) {
    setSelectedCustomerId(customerId)

    setSites([])
    setSelectedSiteId('')
    setSiteAddress('')
    setSalesperson('')
    // Switching customer picks that customer's own salesperson
    setSalespersonIds((salespersonsEnabled && customerId && customers.find(c => c.id === customerId)?.salesperson_ids) || [])
    setSiteProducts([])
    getRateHistory(customerId || null).then(setRateHistory)

    if (customerId) {
      const customer = customers.find(c => c.id === customerId)
      if (customer) {
        setCustomerName(customer.name)
        setPhone(customer.phone)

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
      setSalesperson(salespersonsEnabled && site.salesperson_ids?.length ? '' : (site.salesperson || ''))
      setSalespersonIds(site.salesperson_ids || [])

      // Fetch the site's laminate entries so they can be added as items
      const laminates = await getLaminatesBySite(siteId)
      if (Array.isArray(laminates)) setSiteProducts(laminates)
    } else {
      setSiteAddress('')
      setSalesperson('')
      setSalespersonIds([])
    }
  }

  // Add item from inventory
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

  function addInventoryItem(value) {
    const { inventoryId, pickedName } = itemNames.parsePick(value)
    const inventoryItem = inventory.find(i => i.id === inventoryId)
    if (!inventoryItem) return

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
      maxQuantity: inventoryItem.quantity + (pendingEnabled ? heldStock.get(inventoryItem.id) || 0 : 0),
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
      pending_item_id: item.pending_item_id || null,
      description: item.description,
      quantity: item.quantity,
      rate: item.rate,
      rate_unit: normalizeRateUnit(item.rate_unit),
      discount_type: item.discount_type === 'percentage' ? 'percentage' : 'amount',
      discount_value: item.discount_value,
      amount: item.amount,
      pending_quantity: pendingEnabled && item.inventory_id ? (Number(item.pending) || 0) : 0
    }))))
    if (pendingEnabled) formData.append('seen_pending', pendingFingerprint(challan.challan_items))

    const result = await updateChallan(challan.id, formData)

    if (result.error) {
      alert('Error: ' + result.error)
      setIsSubmitting(false)
    } else {
      router.push(`/dashboard/challans/${challan.id}`)
    }
  }

  // Everything the layout needs (create/challan-form-view.js draws it for phone and computer)
  const view = {
    mode: 'edit',
    formRef, handleSubmit, handleEnterNav, isSubmitting,
    backHref: `/dashboard/challans/${challan.id}`,
    cancel: () => router.push(`/dashboard/challans/${challan.id}`),
    saveLabel: 'Save changes',
    savingLabel: 'Saving…',
    // Walk-in switch (hidden when walk-ins are switched off, unless this
    // already is a walk-in receipt, so it can still be moved to a customer)
    showWalkinToggle: walkinEnabled || challan.is_walkin,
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
      setSites([])
      setSelectedSiteId('')
      setSiteAddress('')
    },
    pendingEnabled,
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
