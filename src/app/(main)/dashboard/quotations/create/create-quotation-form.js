'use client'

import { useState, useEffect, useRef } from 'react'
import { useSaveShortcut } from '@/lib/hooks/useSaveShortcut'
import { useSearchParams, useRouter } from 'next/navigation'
import { createQuotation } from '@/app/actions/quotations'
import { getRateHistory } from '@/app/actions/rate-history'
import { getSitesByCustomer } from '@/app/actions/sites'
import { getLaminatesBySite } from '@/app/actions/laminates'
import { laminatePhotoPaths } from '@/app/(main)/dashboard/sites/[id]/laminate-photo'
import { todayLocal } from '@/lib/utils'
import { useEnterNavigation } from '@/lib/hooks/use-enter-navigation'
import { parseWood, resolveRateUnit, normalizeRateUnit, perPieceFactor, parseArea } from '@/lib/units'
import { useItemNames } from '@/components/item-names/use-item-names'
import { realItemName } from '@/lib/item-name-key'
import QuotationFormView from '../quotation-form-view'

// Per-unit discount: 'amount' = ₹ off each unit, '%' = percent off the rate.
// When rateUnit is 'sqft', the rate is per square foot and gets scaled by area.
function computeAmount(qty, rate, discType, discValue, rateUnit, area, wood) {
  const q = parseFloat(qty) || 0
  const r = parseFloat(rate) || 0
  const d = parseFloat(discValue) || 0
  const effRate = discType === 'percentage'
    ? Math.max(0, r * (1 - d / 100))
    : Math.max(0, r - d)
  const perUnit = effRate * perPieceFactor({ rate_unit: rateUnit, area, wood })
  return q * perUnit
}

// Site laminate entries expanded into one option per model
// ("Merino 123, Century 456" in one room → two options)
function buildSiteProductOptions(siteProducts) {
  return siteProducts.flatMap(l =>
    String(l.model_name || '').split(',').map(x => x.trim()).filter(Boolean).map((model, idx) => ({
      value: `${l.id}:${idx}`,
      label: `${model} — ${l.room}`,
      laminateId: l.id,
      model,
      room: l.room,
      laminateDescription: l.description,
    }))
  )
}

export default function CreateQuotationForm({ nextQuotationNumber, inventory, customers, letterheads = [], customersEnabled = true, inventoryEnabled = true, salespersonsEnabled = false, salespersons = [], canAddSalesperson = false, igstEnabled = false, itemNamesEnabled = false, sitesEnabled = true, walkinEnabled = true }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const handleEnterNav = useEnterNavigation()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [letterheadId, setLetterheadId] = useState(() => letterheads.find(l => l.is_default)?.id || '')

  const [isWalkin, setIsWalkin] = useState(!customersEnabled || (walkinEnabled && searchParams.get('walkin') === 'true'))
  // Salesperson(s) picked from the list (Salespersons feature)
  const [salespersonIds, setSalespersonIds] = useState([])

  const [selectedCustomerId, setSelectedCustomerId] = useState('')
  const [customerName, setCustomerName] = useState('')
  const [sites, setSites] = useState([])
  const [selectedSiteId, setSelectedSiteId] = useState('')
  const [siteAddress, setSiteAddress] = useState('')
  // Laminate entries of the selected site, offered as quick-add items
  const [siteProducts, setSiteProducts] = useState([])
  // Optional per-line photo column (saved with the quotation, printed when on)
  const [includePhotos, setIncludePhotos] = useState(false)
  const [phone, setPhone] = useState('')
  const [additionalPhone, setAdditionalPhone] = useState('')

  const [date, setDate] = useState(todayLocal())
  const [items, setItems] = useState([])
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
  const [notes, setNotes] = useState('')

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

  async function handleCustomerChange(customerId) {
    setSelectedCustomerId(customerId)
    setSites([])
    setSelectedSiteId('')
    setSiteProducts([])
    setSiteAddress('')
    getRateHistory(customerId || null).then(setRateHistory)
    if (customerId) {
      const customer = customers.find(c => c.id === customerId)
      if (customer) {
        setCustomerName(customer.name)
        setPhone(customer.phone || '')
        // The customer's own salesperson is picked automatically
        if (salespersonsEnabled && customer.salesperson_ids?.length) setSalespersonIds(customer.salesperson_ids)
        if (sitesEnabled) setSites(await getSitesByCustomer(customerId))
      }
    } else {
      setCustomerName('')
      setPhone('')
    }
  }

  async function handleSiteChange(siteId) {
    setSelectedSiteId(siteId)
    setSiteProducts([])
    const site = sites.find(s => s.id === siteId)
    if (site) {
      setSiteAddress(`${site.flat_number || ''}${site.flat_number ? ', ' : ''}${site.address}`)
      if (salespersonsEnabled && site.salesperson_ids?.length) setSalespersonIds(site.salesperson_ids)
      const laminates = await getLaminatesBySite(siteId)
      if (Array.isArray(laminates)) setSiteProducts(laminates)
    } else {
      setSiteAddress('')
    }
  }

  // Item names: stock lines print the name picked for this customer
  const itemNames = useItemNames({
    enabled: itemNamesEnabled && inventoryEnabled,
    customerId: isWalkin ? '' : selectedCustomerId,
    inventory,
    setItems,
  })

  function addInventoryItem(value) {
    const { inventoryId, pickedName } = itemNames.parsePick(value)
    const invItem = inventory.find(i => i.id === inventoryId)
    if (!invItem) return
    const realName = realItemName(invItem)
    const { description, nameSource } = itemNames.startName(invItem, pickedName)
    const newItem = {
      id: Date.now() + Math.random(),
      inventory_id: invItem.id,
      description,
      nameSource,
      quantity: 1,
      rate: 0,
      rate_unit: 'piece',
      area: parseArea(invItem.measurement),
      wood: parseWood(description) || parseWood(realName),
      discount_type: 'amount',
      discount_value: 0,
      amount: 0,
      maxQuantity: invItem.quantity,
      warehouseName: invItem.warehouse?.name || null,
    }
    const hit = recallRate(invItem.id, description)
    if (hit) {
      newItem.rate = hit.rate
      newItem.rate_unit = resolveRateUnit(hit.rate_unit, newItem)
      newItem.recalled = hit
      newItem.amount = computeAmount(newItem.quantity, newItem.rate, newItem.discount_type, newItem.discount_value, newItem.rate_unit, newItem.area, newItem.wood)
    }
    setItems(prev => [...prev, newItem])
  }

  const siteProductOptions = buildSiteProductOptions(siteProducts)

  function updateItemPhoto(id, patch) {
    setItems(prev => prev.map(item => item.id === id ? { ...item, ...patch } : item))
  }

  // Add item from the selected site's laminate entries
  function addSiteProduct(value) {
    const opt = buildSiteProductOptions(siteProducts).find(o => o.value === value)
    if (!opt) return
    const description = `${opt.model} (${opt.room})`
    const sitePhotos = laminatePhotoPaths(siteProducts.find(l => l.id === opt.laminateId))
    const newItem = {
      id: Date.now() + Math.random(),
      inventory_id: null,
      description,
      quantity: 1,
      rate: 0,
      rate_unit: 'piece',
      area: parseArea(opt.model) || parseArea(opt.laminateDescription),
      wood: parseWood(`${opt.model} ${opt.laminateDescription || ''}`),
      discount_type: 'amount',
      discount_value: 0,
      amount: 0,
      maxQuantity: null,
      photo_path: sitePhotos[0] || null,
      photoOptions: sitePhotos,
    }
    const hit = recallRate(null, description) || recallRate(null, opt.model)
    if (hit) {
      newItem.rate = hit.rate
      newItem.rate_unit = resolveRateUnit(hit.rate_unit, newItem)
      newItem.recalled = hit
      newItem.amount = computeAmount(newItem.quantity, newItem.rate, newItem.discount_type, newItem.discount_value, newItem.rate_unit, newItem.area, newItem.wood)
    }
    setItems(prev => [...prev, newItem])
  }

  // Apply a history suggestion to a custom item: fills the description and
  // recalls its rate (customer-specific first, else the suggestion's own)
  function applySuggestion(id, sug) {
    setItems(prev => prev.map(item => {
      if (item.id !== id) return item
      const hit = recallRate(null, sug.description) || sug
      const updated = { ...item, description: sug.description, area: parseArea(sug.description), wood: parseWood(sug.description) }
      updated.rate = hit.rate
      updated.rate_unit = resolveRateUnit(hit.rate_unit, updated)
      updated.recalled = hit
      updated.amount = computeAmount(updated.quantity, updated.rate, updated.discount_type, updated.discount_value, updated.rate_unit, updated.area, updated.wood)
      return updated
    }))
  }

  function addCustomItem() {
    setItems(prev => [...prev, {
      id: Date.now() + Math.random(),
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
      maxQuantity: null,
    }])
  }

  function updateItem(id, field, value) {
    setItems(prev => prev.map(item => {
      if (item.id !== id) return item
      const updated = { ...item, [field]: value }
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
      if (['quantity', 'rate', 'discount_type', 'discount_value', 'rate_unit', 'description'].includes(field)) {
        updated.amount = computeAmount(updated.quantity, updated.rate, updated.discount_type, updated.discount_value, updated.rate_unit, updated.area, updated.wood)
      }
      return updated
    }))
  }

  function removeItem(id) {
    setItems(prev => prev.filter(item => item.id !== id))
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

  // Alt+S saves the quotation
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
    setIsSubmitting(true)

    const formData = new FormData()
    formData.append('customer_name', customerName)
    formData.append('customer_id', isWalkin ? '' : selectedCustomerId)
    formData.append('site_id', isWalkin ? '' : selectedSiteId)
    formData.append('site_address', siteAddress)
    formData.append('phone', phone)
    formData.append('additional_phone', additionalPhone)
    formData.append('is_walkin', isWalkin ? 'true' : 'false')
    if (salespersonsEnabled) salespersonIds.forEach(id => formData.append('salesperson_ids', id))
    formData.append('letterhead_id', letterheadId)
    formData.append('date', date)
    formData.append('cgst_percentage', isIgst ? 0 : cgstPercentage)
    formData.append('sgst_percentage', isIgst ? 0 : sgstPercentage)
    formData.append('igst_percentage', isIgst ? igstPercentage : 0)
    formData.append('transport_charges', transportCharges)
    formData.append('labour_charges', labourCharges)
    formData.append('lumpsum_discount', lumpsumDiscount)
    formData.append('tax_includes_charges', taxIncludesCharges ? 'true' : 'false')
    formData.append('show_discounted_rate', showDiscountedRate && hasItemDiscount ? 'true' : 'false')
    formData.append('notes', notes)
    formData.append('include_photos', includePhotos ? 'true' : 'false')
    formData.append('items', JSON.stringify(items.map(it => ({
      inventory_id: it.inventory_id,
      description: it.description,
      quantity: it.quantity,
      rate: it.rate,
      rate_unit: normalizeRateUnit(it.rate_unit),
      discount_type: it.discount_type,
      discount_value: it.discount_value,
      photo_path: includePhotos ? (it.photo_path || null) : null,
    }))))
    if (includePhotos) {
      items.forEach((it, i) => { if (it.photoFile) formData.append(`photo_${i}`, it.photoFile) })
    }

    const result = await createQuotation(formData)
    if (result.error) {
      alert('Error: ' + result.error)
      setIsSubmitting(false)
    } else {
      router.push(`/dashboard/quotations/${result.quotationId}`)
    }
  }

  // Customer / walk-in switch: hidden when the Customers section is off,
  // where every quotation is a walk-in
  function pickCustomerMode() {
    setIsWalkin(false)
    setCustomerName('')
    setPhone('')
    setSelectedCustomerId('')
    setSiteAddress('')
  }
  function pickWalkinMode() {
    setIsWalkin(true)
    setSelectedCustomerId('')
    setCustomerName('')
    setPhone('')
    setSites([])
    setSelectedSiteId('')
    setSiteProducts([])
    setSiteAddress('')
  }

  return (
    <QuotationFormView
      formRef={formRef}
      f={{
        title: 'New quotation',
        number: nextQuotationNumber,
        backHref: '/dashboard/quotations',
        onCancel: () => router.push('/dashboard/quotations'),
        submitLabel: 'Create quotation',
        submittingLabel: 'Creating...',
        showWalkinSwitch: customersEnabled && walkinEnabled,
        pickCustomerMode, pickWalkinMode,
        handleSubmit, handleEnterNav, isSubmitting,
        letterheads, letterheadId, setLetterheadId,
        isWalkin, customerName, setCustomerName, phone, setPhone,
        customers, selectedCustomerId, handleCustomerChange,
        sitesEnabled, sites, selectedSiteId, setSelectedSiteId, handleSiteChange,
        siteAddress, setSiteAddress,
        salespersonsEnabled, salespersons, salespersonIds, setSalespersonIds, canAddSalesperson,
        additionalPhone, setAdditionalPhone, date, setDate,
        includePhotos, setIncludePhotos,
        inventoryEnabled, inventory, inventoryOptions, recallRate, addInventoryItem,
        siteProductOptions, addSiteProduct, addCustomItem,
        items, updateItem, updateItemPhoto, removeItem, applySuggestion,
        itemNames, rateHistory, multiWarehouse,
        subtotal, hasItemDiscount, showDiscountedRate, setShowDiscountedRate,
        taxIncludesCharges, setTaxIncludesCharges,
        showTaxMode, taxMode, changeTaxMode, isIgst,
        igstPercentage, setIgstPercentage, igstAmount,
        cgstPercentage, setCgstPercentage, cgstAmount,
        sgstPercentage, setSgstPercentage, sgstAmount,
        transportCharges, setTransportCharges, labourCharges, setLabourCharges,
        lumpsumDiscount, setLumpsumDiscount,
        roundOff, total, notes, setNotes,
      }}
    />
  )
}
