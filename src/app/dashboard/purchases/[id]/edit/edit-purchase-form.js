'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { updatePurchase } from '@/app/actions/purchases'
import { getCreditorProducts } from '@/app/actions/creditors'
import { useEnterNavigation } from '@/lib/hooks/use-enter-navigation'
import { useStockOptions, stockLine } from '@/components/purchases/stock-picker'
import PurchaseFormView from '@/components/purchases/purchase-form-view'

export default function EditPurchaseForm({ purchase, creditors, initialProducts, stockEnabled = false }) {
  const router = useRouter()
  const handleEnterNav = useEnterNavigation()
  const [isSubmitting, setIsSubmitting] = useState(false)

  const [selectedCreditorId, setSelectedCreditorId] = useState(purchase.creditor_id || '')
  const [products, setProducts] = useState(initialProducts || [])
  const [loadingProducts, setLoadingProducts] = useState(false)
  const initialCreditorId = purchase.creditor_id

  const [date, setDate] = useState(purchase.date)
  const [purchaseNumber, setPurchaseNumber] = useState(purchase.purchase_number || '')
  const [items, setItems] = useState(
    (purchase.items || []).map((it) => ({
      id: it.id,
      creditor_product_id: it.creditor_product_id,
      inventory_id: it.inventory_id || null,
      po_item_id: it.po_item_id || null,
      description: it.description,
      quantity: Number(it.quantity),
      // a bill saved with "rates later" shows blank rates again
      rate: purchase.rates_pending && it.inventory_id && Number(it.rate) === 0 ? '' : Number(it.rate),
      amount: Number(it.amount),
    }))
  )
  const [cgstPercentage, setCgstPercentage] = useState(Number(purchase.cgst_percentage) || 0)
  const [sgstPercentage, setSgstPercentage] = useState(Number(purchase.sgst_percentage) || 0)
  const [transportCharges, setTransportCharges] = useState(Number(purchase.transport_charges) || 0)
  const [taxIncludesCharges, setTaxIncludesCharges] = useState(!!purchase.tax_includes_charges)
  const [notes, setNotes] = useState(purchase.notes || '')

  useEffect(() => {
    let cancelled = false
    async function loadProducts() {
      if (!selectedCreditorId) {
        setProducts([])
        return
      }
      // Skip refetch if creditor unchanged and we already have products
      if (selectedCreditorId === initialCreditorId && initialProducts?.length) return
      setLoadingProducts(true)
      const list = await getCreditorProducts(selectedCreditorId)
      if (!cancelled) {
        setProducts(list)
        setLoadingProducts(false)
      }
    }
    loadProducts()
    return () => { cancelled = true }
  }, [selectedCreditorId, initialCreditorId, initialProducts])

  function handleCreditorChange(creditorId) {
    if (creditorId === selectedCreditorId) return
    if (items.length > 0 && !confirm('Changing creditor will clear current items. Continue?')) {
      return
    }
    setSelectedCreditorId(creditorId)
    setItems([])
  }

  function addProductItem(productId) {
    const product = products.find(p => p.id === productId)
    if (!product) return
    setItems(prev => [...prev, {
      id: Date.now() + Math.random(),
      creditor_product_id: product.id,
      description: product.name,
      quantity: 1,
      rate: Number(product.rate) || 0,
      amount: Number(product.rate) || 0,
    }])
  }

  function addCustomItem() {
    setItems(prev => [...prev, {
      id: Date.now() + Math.random(),
      creditor_product_id: null,
      description: '',
      quantity: 1,
      rate: 0,
      amount: 0,
    }])
  }

  function updateItem(id, field, value) {
    setItems(prev => prev.map(item => {
      if (item.id !== id) return item
      const updated = { ...item, [field]: value }
      if (field === 'quantity' || field === 'rate') {
        const q = parseFloat(updated.quantity) || 0
        const r = parseFloat(updated.rate) || 0
        updated.amount = q * r
      }
      return updated
    }))
  }

  function removeItem(id) {
    setItems(prev => prev.filter(item => item.id !== id))
  }

  const stockOptions = useStockOptions(stockEnabled)
  function addStockItem(option) {
    if (option) setItems(prev => [...prev, stockLine(option)])
  }

  const subtotal = items.reduce((sum, item) => sum + (item.amount || 0), 0)
  const taxBase = taxIncludesCharges ? subtotal + transportCharges : subtotal
  const cgstAmount = (taxBase * cgstPercentage) / 100
  const sgstAmount = (taxBase * sgstPercentage) / 100
  const total = subtotal + transportCharges + cgstAmount + sgstAmount

  async function handleSubmit(e) {
    e.preventDefault()
    if (!selectedCreditorId) {
      alert('Please select a creditor')
      return
    }
    if (items.length === 0) {
      alert('Add at least one product')
      return
    }
    for (const it of items) {
      if (!String(it.description || '').trim()) {
        alert('Each item needs a description')
        return
      }
      if (!(parseFloat(it.quantity) > 0)) {
        alert('Quantity must be greater than 0')
        return
      }
    }

    setIsSubmitting(true)
    const formData = new FormData()
    formData.append('creditor_id', selectedCreditorId)
    formData.append('purchase_number', purchaseNumber)
    formData.append('date', date)
    formData.append('cgst_percentage', cgstPercentage)
    formData.append('sgst_percentage', sgstPercentage)
    formData.append('transport_charges', transportCharges)
    formData.append('tax_includes_charges', taxIncludesCharges ? 'true' : 'false')
    formData.append('notes', notes)
    formData.append('items', JSON.stringify(items.map(it => ({
      creditor_product_id: it.creditor_product_id,
      inventory_id: it.inventory_id || null,
      po_item_id: it.po_item_id || null,
      description: it.description,
      quantity: it.quantity,
      rate: it.rate,
    }))))

    const result = await updatePurchase(purchase.id, formData)
    if (result.error) {
      alert('Error: ' + result.error)
      setIsSubmitting(false)
    } else {
      router.push(`/dashboard/purchases/${purchase.id}`)
    }
  }

  const productOptions = products.map(p => ({
    value: p.id,
    label: `${p.name} — ₹${Number(p.rate).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
  }))

  return (
    <PurchaseFormView
      onSubmit={handleSubmit}
      onKeyDown={handleEnterNav}
      creditors={creditors}
      selectedCreditorId={selectedCreditorId}
      onCreditorChange={handleCreditorChange}
      purchaseNumber={purchaseNumber}
      onPurchaseNumberChange={setPurchaseNumber}
      date={date}
      onDateChange={setDate}
      stockEnabled={stockEnabled}
      stockOptions={stockOptions}
      onAddStock={addStockItem}
      productOptions={productOptions}
      loadingProducts={loadingProducts}
      onAddProduct={addProductItem}
      onAddCustom={addCustomItem}
      items={items}
      onItemChange={updateItem}
      onItemRemove={removeItem}
      quantityMin={(item) => (item.inventory_id ? 1 : 0.001)}
      cgstPercentage={cgstPercentage}
      onCgstChange={setCgstPercentage}
      sgstPercentage={sgstPercentage}
      onSgstChange={setSgstPercentage}
      transportCharges={transportCharges}
      onTransportChange={setTransportCharges}
      taxIncludesCharges={taxIncludesCharges}
      onTaxIncludesChargesChange={setTaxIncludesCharges}
      subtotal={subtotal}
      cgstAmount={cgstAmount}
      sgstAmount={sgstAmount}
      total={total}
      notes={notes}
      onNotesChange={setNotes}
      onCancel={() => router.push(`/dashboard/purchases/${purchase.id}`)}
      isSubmitting={isSubmitting}
      submitLabel="Save changes"
      submittingLabel="Saving…"
    />
  )
}
