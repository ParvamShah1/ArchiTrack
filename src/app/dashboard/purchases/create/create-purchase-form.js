'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createPurchase } from '@/app/actions/purchases'
import { getCreditorProducts } from '@/app/actions/creditors'
import { todayLocal } from '@/lib/utils'
import { useEnterNavigation } from '@/lib/hooks/use-enter-navigation'
import { useStockOptions, stockLine } from '@/components/purchases/stock-picker'
import PurchaseFormView from '@/components/purchases/purchase-form-view'

export default function CreatePurchaseForm({ creditors, stockEnabled = false, prefill = null }) {
  const router = useRouter()
  const handleEnterNav = useEnterNavigation()
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Receiving goods from a PO: supplier fixed, pending lines pre-filled
  const [selectedCreditorId, setSelectedCreditorId] = useState(prefill?.po?.creditor_id || '')
  const [products, setProducts] = useState([])
  const [loadingProducts, setLoadingProducts] = useState(false)

  const [date, setDate] = useState(todayLocal)
  const [purchaseNumber, setPurchaseNumber] = useState('')
  const [items, setItems] = useState(() => (prefill?.lines || []).map((l, i) => {
    const q = Number(l.quantity) || 0
    const r = l.rate === '' || l.rate == null ? '' : Number(l.rate)
    return { id: `po-${i}`, creditor_product_id: null, inventory_id: l.inventory_id, po_item_id: l.po_item_id, description: l.description, quantity: q, rate: r, amount: q * (Number(r) || 0) }
  }))
  const [cgstPercentage, setCgstPercentage] = useState(0)
  const [sgstPercentage, setSgstPercentage] = useState(0)
  const [transportCharges, setTransportCharges] = useState(0)
  const [taxIncludesCharges, setTaxIncludesCharges] = useState(false)
  const [notes, setNotes] = useState(prefill?.po ? `Against ${prefill.po.po_number}` : '')

  useEffect(() => {
    let cancelled = false
    async function loadProducts() {
      if (!selectedCreditorId) {
        setProducts([])
        return
      }
      setLoadingProducts(true)
      const list = await getCreditorProducts(selectedCreditorId)
      if (!cancelled) {
        setProducts(list)
        setLoadingProducts(false)
      }
    }
    loadProducts()
    return () => { cancelled = true }
  }, [selectedCreditorId])

  function handleCreditorChange(creditorId) {
    setSelectedCreditorId(creditorId)
    // Reset items when creditor changes
    setItems([])
  }

  function addProductItem(productId) {
    const product = products.find(p => p.id === productId)
    if (!product) return
    const newItem = {
      id: Date.now() + Math.random(),
      creditor_product_id: product.id,
      description: product.name,
      quantity: 1,
      rate: Number(product.rate) || 0,
      amount: Number(product.rate) || 0,
    }
    setItems(prev => [...prev, newItem])
  }

  function addCustomItem() {
    const newItem = {
      id: Date.now() + Math.random(),
      creditor_product_id: null,
      description: '',
      quantity: 1,
      rate: 0,
      amount: 0,
    }
    setItems(prev => [...prev, newItem])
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

  // Quantity typed as 0: not received, so it's left out when the bill is saved.
  const isSkipped = (item) => item.quantity !== '' && Number(item.quantity) === 0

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
    // A line left at 0 wasn't received this time: it stays out of this
    // purchase (and stays pending on the PO), so part of an order can come in.
    if (items.some(it => parseFloat(it.quantity) < 0)) {
      alert("Quantity can't be less than 0")
      return
    }
    const received = items.filter(it => parseFloat(it.quantity) > 0)
    if (received.length === 0) {
      alert('Enter a quantity for at least one item')
      return
    }
    for (const it of received) {
      if (!String(it.description || '').trim()) {
        alert('Each item needs a description')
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
    formData.append('items', JSON.stringify(received.map(it => ({
      creditor_product_id: it.creditor_product_id,
      inventory_id: it.inventory_id || null,
      po_item_id: it.po_item_id || null,
      description: it.description,
      quantity: it.quantity,
      rate: it.rate,
    }))))

    const result = await createPurchase(formData)
    if (result.error) {
      alert('Error: ' + result.error)
      setIsSubmitting(false)
    } else {
      router.push(result.poId ? `/dashboard/purchases/orders/${result.poId}` : '/dashboard/purchases')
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
      creditorLocked={!!prefill?.po}
      isSkipped={isSkipped}
      quantityMin={() => 0}
      emptyHint={selectedCreditorId ? 'Pick a product above or add a custom item.' : 'Select a creditor to see their products.'}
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
      onCancel={() => router.push('/dashboard/purchases')}
      isSubmitting={isSubmitting}
      submitLabel={prefill?.po ? 'Add to stock' : 'Record purchase'}
      submittingLabel="Recording…"
    />
  )
}
