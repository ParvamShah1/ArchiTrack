'use client'

import { useState, useEffect, useRef } from 'react'
import { useSaveShortcut } from '@/lib/hooks/useSaveShortcut'
import { useRouter } from 'next/navigation'
import { updateQuotation } from '@/app/actions/quotations'
import { getRateHistory } from '@/app/actions/rate-history'
import { getSitesByCustomer } from '@/app/actions/sites'
import { getLaminatesBySite } from '@/app/actions/laminates'
import { laminatePhotoPaths } from '@/app/(main)/dashboard/sites/[id]/laminate-photo'
import { useEnterNavigation } from '@/lib/hooks/use-enter-navigation'
import { parseWood, resolveRateUnit, normalizeRateUnit, perPieceFactor, parseArea } from '@/lib/units'
import { useItemNames } from '@/components/item-names/use-item-names'
import { realItemName } from '@/lib/item-name-key'
import QuotationFormView from '../../quotation-form-view'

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

export default function EditQuotationForm({ quotation, inventory, customers, initialSites, letterheads = [], customersEnabled = true, inventoryEnabled = true, salespersonsEnabled = false, salespersons = [], canAddSalesperson = false, igstEnabled = false, itemNamesEnabled = false, sitesEnabled = true, walkinEnabled = true }) {
  const router = useRouter()
  const handleEnterNav = useEnterNavigation()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [letterheadId, setLetterheadId] = useState(quotation.letterhead_id || '')

  const [isWalkin, setIsWalkin] = useState(!customersEnabled || !!quotation.is_walkin)
  // Salesperson(s) picked from the list (Salespersons feature)
  const [salespersonIds, setSalespersonIds] = useState((quotation.salesperson_ids || []))

  const [selectedCustomerId, setSelectedCustomerId] = useState(quotation.customer_id || '')
  const [customerName, setCustomerName] = useState(quotation.customer_name || '')
  const [sites, setSites] = useState(initialSites || [])
  const [selectedSiteId, setSelectedSiteId] = useState(quotation.site_id || '')
  const [siteAddress, setSiteAddress] = useState(quotation.site_address || '')
  // Laminate entries of the selected site, offered as quick-add items
  const [siteProducts, setSiteProducts] = useState([])
  // Optional per-line photo column (saved with the quotation, printed when on)
  const [includePhotos, setIncludePhotos] = useState(!!quotation.include_photos)
  useEffect(() => {
    let cancelled = false
    if (!quotation.site_id) return
    getLaminatesBySite(quotation.site_id).then(l => { if (!cancelled && Array.isArray(l)) setSiteProducts(l) })
    return () => { cancelled = true }
  }, [quotation.site_id])
  const [phone, setPhone] = useState(quotation.phone || '')
  const [additionalPhone, setAdditionalPhone] = useState(quotation.additional_phone || '')

  const [date, setDate] = useState(quotation.date)
  const [items, setItems] = useState(
    (quotation.quotation_items || []).map(it => {
      // Stock lines size from their inventory row first (the printed name may
      // not contain the size) — same as the server's amount math
      const inv = it.inventory_id ? inventory.find(i => i.id === it.inventory_id) : null
      const area = parseArea(inv?.measurement) || parseArea(it.description)
      const wood = parseWood(it.description) || (inv ? parseWood(realItemName(inv)) : null)
      return {
        id: it.id,
        inventory_id: it.inventory_id,
        description: it.description,
        quantity: Number(it.quantity),
        rate: Number(it.rate),
        rate_unit: resolveRateUnit(it.rate_unit, { area, wood }),
        area,
        wood,
        discount_type: it.discount_type || 'amount',
        discount_value: Number(it.discount_value) || 0,
        amount: Number(it.amount),
        maxQuantity: null,
        photo_path: it.photo_path || null,
        photoOptions: [],
      }
    })
  )
  // Once the site's laminates load, lines using one of their photos get the
  // full set to pick from.
  useEffect(() => {
    if (siteProducts.length === 0) return
    setItems(prev => prev.map(item => {
      if (!item.photo_path || item.photoOptions?.length) return item
      const lam = siteProducts.find(l => laminatePhotoPaths(l).includes(item.photo_path))
      return lam ? { ...item, photoOptions: laminatePhotoPaths(lam) } : item
    }))
  }, [siteProducts])
  const [cgstPercentage, setCgstPercentage] = useState(Number(quotation.cgst_percentage) || 0)
  const [sgstPercentage, setSgstPercentage] = useState(Number(quotation.sgst_percentage) || 0)
  // GST type: 'split' = CGST + SGST, 'igst' = IGST (inter-state). The switch
  // shows when the business enabled IGST, or this bill already uses it.
  const [taxMode, setTaxMode] = useState(Number(quotation.igst_percentage) > 0 ? 'igst' : 'split')
  const [igstPercentage, setIgstPercentage] = useState(Number(quotation.igst_percentage) || 0)
  const [transportCharges, setTransportCharges] = useState(Number(quotation.transport_charges) || 0)
  const [labourCharges, setLabourCharges] = useState(Number(quotation.labour_charges) || 0)
  const [lumpsumDiscount, setLumpsumDiscount] = useState(Number(quotation.lumpsum_discount) || 0)
  const [taxIncludesCharges, setTaxIncludesCharges] = useState(!!quotation.tax_includes_charges)
  const [showDiscountedRate, setShowDiscountedRate] = useState(!!quotation.show_discounted_rate)
  const [notes, setNotes] = useState(quotation.notes || '')

  // Self-recalling rates: last rate per item, per customer + global.
  // Applies to newly added items only — saved rates are never touched.
  const [rateHistory, setRateHistory] = useState(null)
  useEffect(() => {
    getRateHistory(quotation.customer_id || null).then(setRateHistory)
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

    const result = await updateQuotation(quotation.id, formData)
    if (result.error) {
      alert('Error: ' + result.error)
      setIsSubmitting(false)
    } else {
      router.push(`/dashboard/quotations/${quotation.id}`)
    }
  }

  // Customer / walk-in switch: hidden when the Customers section is off,
  // where every quotation is a walk-in
  function pickCustomerMode() { setIsWalkin(false) }
  function pickWalkinMode() { setIsWalkin(true) }

  return (
    <QuotationFormView
      formRef={formRef}
      f={{
        title: 'Edit quotation',
        number: quotation.quotation_number,
        backHref: `/dashboard/quotations/${quotation.id}`,
        onCancel: () => router.push(`/dashboard/quotations/${quotation.id}`),
        submitLabel: 'Save changes',
        submittingLabel: 'Saving...',
        showWalkinSwitch: customersEnabled && (walkinEnabled || quotation.is_walkin),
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
