'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createSalesInvoice, getCustomerChallansForInvoice } from '@/app/actions/sales-invoices'
import { INDIAN_STATES, GST_UNITS, GST_RATES, summariseInvoice, isInterState, amountInWords, mergeChallanItems } from '@/lib/gst'
import { todayLocal } from '@/lib/utils'
import SearchableSelect from '@/components/searchable-select'
import { Plus, Trash2, ChevronDown, FileText, AlertTriangle } from 'lucide-react'

export default function CreateInvoiceForm({ customers, products, sellerStateCode }) {
  const router = useRouter()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [showMore, setShowMore] = useState(false)

  const [customerId, setCustomerId] = useState('')
  const [invoiceDate, setInvoiceDate] = useState(todayLocal())
  const [placeOfSupply, setPlaceOfSupply] = useState('')
  const [items, setItems] = useState([])
  const [extra, setExtra] = useState({})
  // Challan → invoice
  const [challans, setChallans] = useState([])
  const [loadingChallans, setLoadingChallans] = useState(false)
  const [selectedChallans, setSelectedChallans] = useState([])
  const [rateConflicts, setRateConflicts] = useState([])

  const customer = customers.find(c => c.id === customerId) || null
  const igst = isInterState(sellerStateCode, placeOfSupply)
  const totals = summariseInvoice(items, igst)

  async function pickCustomer(id) {
    setCustomerId(id || '')
    const c = customers.find(x => x.id === id)
    setPlaceOfSupply(c?.state_code || '')
    setError(null)
    setChallans([])
    setSelectedChallans([])
    setRateConflicts([])
    if (!id) return
    setLoadingChallans(true)
    const rows = await getCustomerChallansForInvoice(id)
    setChallans(Array.isArray(rows) ? rows : [])
    setLoadingChallans(false)
  }

  function toggleChallan(id) {
    setSelectedChallans(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])
  }

  // Pull the selected challans' lines in as invoice items.
  // Same item + same rate merges (quantities added); same item at a different
  // rate stays on its own row and is reported as a conflict.
  function loadFromChallans() {
    const lines = challans
      .filter(c => selectedChallans.includes(c.id))
      .flatMap(c => (c.challan_items || []).map(li => ({ ...li, challan_number: c.challan_number })))

    if (lines.length === 0) return

    const { items: merged, conflicts } = mergeChallanItems(lines)
    setRateConflicts(conflicts)
    setItems(merged.map(m => ({
      key: Date.now() + Math.random(),
      product_id: null,          // user picks a product to supply HSN/GST
      description: m.description,
      hsn_sac: '',
      unit: m.unit,
      gst_rate: 18,
      quantity: m.quantity,
      rate: m.rate,
      discount_percent: 0,
      from_challan: true,
    })))
    setError(null)
  }

  // Picking a product on a row fills its HSN, unit and GST rate
  function applyProduct(key, productId) {
    const p = products.find(x => x.id === productId)
    if (!p) return
    setItems(prev => prev.map(it => it.key === key ? {
      ...it,
      product_id: p.id,
      hsn_sac: p.hsn_sac,
      unit: p.unit,
      gst_rate: Number(p.gst_rate),
    } : it))
  }

  function addItem(productId) {
    const p = products.find(x => x.id === productId)
    setItems(prev => [...prev, {
      key: Date.now() + Math.random(),
      product_id: p?.id || null,
      description: p?.name || '',
      hsn_sac: p?.hsn_sac || '',
      unit: p?.unit || 'NOS',
      gst_rate: p?.gst_rate != null ? Number(p.gst_rate) : 18,
      quantity: 1,
      rate: 0,
      discount_percent: 0,
    }])
  }

  function updateItem(key, field, value) {
    setItems(prev => prev.map(it => (it.key === key ? { ...it, [field]: value } : it)))
  }

  function removeItem(key) {
    setItems(prev => prev.filter(it => it.key !== key))
  }

  function setExtraField(name, value) {
    setExtra(prev => ({ ...prev, [name]: value }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!customerId) return setError('Select a customer')
    if (items.length === 0) return setError('Add at least one item')
    if (items.some(it => !String(it.hsn_sac || '').trim())) {
      return setError('Every item needs an HSN/SAC — pick a product for the highlighted rows')
    }

    setSaving(true)
    setError(null)
    const result = await createSalesInvoice({
      customer_id: customerId,
      invoice_date: invoiceDate,
      place_of_supply_code: placeOfSupply,
      items: items.map(({ key, from_challan, ...rest }) => rest),
      source_challan_ids: selectedChallans,
      ...extra,
    })
    setSaving(false)

    if (result?.error) setError(result.error)
    else router.push(`/dashboard/accounting/sales/${result.id}`)
  }

  const input = 'w-full px-3 py-2 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand'
  const bigInput = 'w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand'

  const MORE_FIELDS = [
    ['delivery_note', 'Delivery Note'],
    ['payment_terms', 'Mode/Terms of Payment'],
    ['supplier_ref', "Supplier's Ref"],
    ['other_references', 'Other Reference(s)'],
    ['buyer_order_no', "Buyer's Order No."],
    ['despatch_doc_no', 'Despatch Document No.'],
    ['despatched_through', 'Despatched through'],
    ['destination', 'Destination'],
    ['terms_of_delivery', 'Terms of Delivery'],
    ['eway_bill_no', 'e-Way Bill No.'],
    ['transporter_name', 'Transporter Name'],
    ['vehicle_no', 'Vehicle No.'],
  ]

  return (
    <form onSubmit={handleSubmit} className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4 sm:p-6 md:p-8">
      {/* Buyer + date */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="md:col-span-2">
          <label className="block text-sm font-medium mb-2">Buyer <span className="text-red-500">*</span></label>
          {customers.length === 0 ? (
            <p className="text-sm text-red-600 dark:text-red-400 py-3">
              No accounting-enabled customers yet. Edit a customer and tick &ldquo;Use this customer for Accounting (GST)&rdquo;.
            </p>
          ) : (
            <SearchableSelect
              value={customerId}
              onChange={pickCustomer}
              placeholder="Search customer..."
              options={customers.map(c => ({
                value: c.id,
                label: `${c.firm_name || c.name}${c.gstin ? ` — ${c.gstin}` : ''}`,
              }))}
            />
          )}
          {customer && (
            <div className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
              {customer.address_line1}{customer.address_line2 ? `, ${customer.address_line2}` : ''}
              {customer.city ? `, ${customer.city}` : ''}
              {customer.pincode ? ` - ${customer.pincode}` : ''}
              <br />
              {customer.gstin ? <>GSTIN: <span className="font-mono">{customer.gstin}</span></> : <>PAN: <span className="font-mono">{customer.pan}</span></>}
              {customer.state ? ` · ${customer.state}` : ''}
            </div>
          )}
        </div>
        <div>
          <label className="block text-sm font-medium mb-2">Invoice Date <span className="text-red-500">*</span></label>
          <input type="date" required value={invoiceDate} onChange={e => setInvoiceDate(e.target.value)} className={bigInput} />

          <label className="block text-sm font-medium mb-2 mt-4">Place of Supply <span className="text-red-500">*</span></label>
          <select value={placeOfSupply} onChange={e => setPlaceOfSupply(e.target.value)} required className={bigInput}>
            <option value="">Select state</option>
            {INDIAN_STATES.map(s => <option key={s.code} value={s.code}>{s.name}</option>)}
          </select>
          {placeOfSupply && (
            <p className="text-xs mt-1 text-neutral-500 dark:text-neutral-400">
              {igst ? 'Inter-state → IGST' : 'Intra-state → CGST + SGST'}
            </p>
          )}
        </div>
      </div>

      {/* Build from challans */}
      {customerId && (
        <div className="mb-6 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1">
            <FileText size={16} className="text-brand" />
            <h3 className="font-semibold">Build from Challans</h3>
          </div>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-3">
            Select challans to pull their items in. Identical items at the same rate are merged;
            the same item at a different rate stays on its own line.
          </p>

          {loadingChallans ? (
            <p className="text-sm text-neutral-500 dark:text-neutral-400 py-2">Loading challans...</p>
          ) : challans.length === 0 ? (
            <p className="text-sm text-neutral-500 dark:text-neutral-400 py-2">No challans for this customer.</p>
          ) : (
            <>
              <div className="max-h-56 overflow-y-auto divide-y divide-neutral-200 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-lg">
                {challans.map(c => (
                  <label key={c.id} className="flex items-center gap-3 px-3 py-2.5 cursor-pointer hover:bg-neutral-50 dark:hover:bg-white/5">
                    <input
                      type="checkbox"
                      checked={selectedChallans.includes(c.id)}
                      onChange={() => toggleChallan(c.id)}
                      className="w-4 h-4 flex-shrink-0 accent-brand"
                    />
                    <span className="flex-1 min-w-0">
                      <span className="font-mono font-medium">#{c.challan_number}</span>
                      <span className="text-neutral-500 dark:text-neutral-400 text-sm ml-2">
                        {new Date(c.date).toLocaleDateString('en-IN')} · {(c.challan_items || []).length} items
                      </span>
                      {c.invoiced_on && (
                        <span className="ml-2 text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">
                          Already on {c.invoiced_on}
                        </span>
                      )}
                    </span>
                    <span className="text-sm tabular-nums flex-shrink-0">
                      ₹{Number(c.total_amount || 0).toLocaleString('en-IN')}
                    </span>
                  </label>
                ))}
              </div>

              <button
                type="button"
                onClick={loadFromChallans}
                disabled={selectedChallans.length === 0}
                className="mt-3 inline-flex items-center gap-2 px-4 py-2.5 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium text-sm transition-colors disabled:opacity-50"
              >
                <Plus size={16} />
                Load Items ({selectedChallans.length} challan{selectedChallans.length === 1 ? '' : 's'})
              </button>

              {selectedChallans.some(id => challans.find(c => c.id === id)?.invoiced_on) && (
                <p className="mt-2 text-xs text-amber-700 dark:text-amber-400">
                  Some selected challans were already invoiced — check before proceeding.
                </p>
              )}
            </>
          )}
        </div>
      )}

      {/* Rate conflicts from merging */}
      {rateConflicts.length > 0 && (
        <div className="mb-4 p-3 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-lg">
          <p className="text-sm font-medium text-amber-800 dark:text-amber-300 flex items-center gap-2">
            <AlertTriangle size={16} />
            Same item billed at different rates — kept on separate lines
          </p>
          <ul className="mt-1 text-xs text-amber-800 dark:text-amber-300 list-disc list-inside">
            {rateConflicts.map((c, i) => (
              <li key={i}>{c.description} — ₹{c.rates.join(' and ₹')}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Add item */}
      <div className="mb-4">
        <label className="block text-sm font-medium mb-2">Add Item</label>
        {products.length === 0 ? (
          <p className="text-sm text-red-600 dark:text-red-400">
            No products yet. Add products (with HSN, unit and GST rate) in Settings first.
          </p>
        ) : (
          <SearchableSelect
            value=""
            onChange={(id) => { if (id) addItem(id) }}
            placeholder="Search product to add..."
            options={products.map(p => ({
              value: p.id,
              label: `${p.name} — HSN ${p.hsn_sac} · ${Number(p.gst_rate)}%`,
            }))}
          />
        )}
      </div>

      {/* Items */}
      {items.length > 0 && (
        <div className="mb-6 border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-x-auto">
          <table className="w-full min-w-[720px]">
            <thead className="bg-neutral-100 dark:bg-neutral-800">
              <tr>
                <th className="px-3 py-2 text-left text-xs font-semibold">Description</th>
                <th className="px-2 py-2 text-left text-xs font-semibold w-40">Product (HSN)</th>
                <th className="px-2 py-2 text-left text-xs font-semibold w-24">HSN</th>
                <th className="px-2 py-2 text-center text-xs font-semibold w-24">Qty</th>
                <th className="px-2 py-2 text-center text-xs font-semibold w-24">Unit</th>
                <th className="px-2 py-2 text-right text-xs font-semibold w-28">Rate</th>
                <th className="px-2 py-2 text-center text-xs font-semibold w-20">GST%</th>
                <th className="px-2 py-2 text-right text-xs font-semibold w-28">Taxable</th>
                <th className="px-2 py-2 w-12"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {items.map(it => {
                const line = summariseInvoice([it], igst)
                return (
                  <tr key={it.key}>
                    <td className="px-3 py-2 align-top">
                      <input value={it.description} onChange={e => updateItem(it.key, 'description', e.target.value)} className={input} required />
                    </td>
                    <td className="px-2 py-2 align-top">
                      <select
                        value={it.product_id || ''}
                        onChange={e => applyProduct(it.key, e.target.value)}
                        className={`${input} ${!it.hsn_sac ? 'border-amber-400 dark:border-amber-500' : ''}`}
                      >
                        <option value="">Select product...</option>
                        {products.map(p => (
                          <option key={p.id} value={p.id}>{p.name} ({p.hsn_sac})</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2 py-2 align-top">
                      <input value={it.hsn_sac} onChange={e => updateItem(it.key, 'hsn_sac', e.target.value)} className={`${input} font-mono`} required />
                    </td>
                    <td className="px-2 py-2 align-top">
                      <input type="number" min="0.001" step="0.001" value={it.quantity}
                        onChange={e => updateItem(it.key, 'quantity', e.target.value)} className={`${input} text-center`} required />
                    </td>
                    <td className="px-2 py-2 align-top">
                      <select value={it.unit} onChange={e => updateItem(it.key, 'unit', e.target.value)} className={input}>
                        {GST_UNITS.map(u => <option key={u.code} value={u.code}>{u.code}</option>)}
                      </select>
                    </td>
                    <td className="px-2 py-2 align-top">
                      <input type="number" min="0" step="0.01" value={it.rate}
                        onChange={e => updateItem(it.key, 'rate', e.target.value)} className={`${input} text-right`} required />
                    </td>
                    <td className="px-2 py-2 align-top">
                      <select value={it.gst_rate} onChange={e => updateItem(it.key, 'gst_rate', e.target.value)} className={input}>
                        {GST_RATES.map(r => <option key={r} value={r}>{r}</option>)}
                      </select>
                    </td>
                    <td className="px-2 py-2 align-top pt-4 text-right tabular-nums text-sm">
                      ₹{line.taxable_value.toFixed(2)}
                    </td>
                    <td className="px-2 py-2 align-top">
                      <button type="button" onClick={() => removeItem(it.key)}
                        className="p-2 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg transition-colors">
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Totals */}
      {items.length > 0 && (
        <div className="mb-6 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 space-y-2 text-sm">
          <div className="flex justify-between"><span>Taxable Value</span><span className="tabular-nums">₹{totals.taxable_value.toFixed(2)}</span></div>
          {igst ? (
            <div className="flex justify-between"><span>IGST</span><span className="tabular-nums">₹{totals.igst_amount.toFixed(2)}</span></div>
          ) : (
            <>
              <div className="flex justify-between"><span>CGST</span><span className="tabular-nums">₹{totals.cgst_amount.toFixed(2)}</span></div>
              <div className="flex justify-between"><span>SGST</span><span className="tabular-nums">₹{totals.sgst_amount.toFixed(2)}</span></div>
            </>
          )}
          {Math.abs(totals.round_off) >= 0.01 && (
            <div className="flex justify-between"><span>Round Off</span><span className="tabular-nums">{totals.round_off >= 0 ? '+' : '−'}₹{Math.abs(totals.round_off).toFixed(2)}</span></div>
          )}
          <div className="flex justify-between font-bold text-base pt-2 border-t border-neutral-300 dark:border-neutral-700">
            <span>Total</span><span className="tabular-nums">₹{totals.total_amount.toFixed(2)}</span>
          </div>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 pt-1">{amountInWords(totals.total_amount)}</p>
        </div>
      )}

      {/* Optional header fields */}
      <div className="mb-6">
        <button type="button" onClick={() => setShowMore(v => !v)}
          className="inline-flex items-center gap-2 text-sm font-medium text-neutral-700 dark:text-neutral-300 hover:text-brand">
          <ChevronDown size={16} className={showMore ? 'rotate-180 transition-transform' : 'transition-transform'} />
          More details (delivery, transport, references)
        </button>
        {showMore && (
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {MORE_FIELDS.map(([name, label]) => (
              <div key={name}>
                <label className="block text-xs font-medium mb-1 text-neutral-600 dark:text-neutral-400">{label}</label>
                <input value={extra[name] || ''} onChange={e => setExtraField(name, e.target.value)} className={input} />
              </div>
            ))}
          </div>
        )}
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg">
          <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        <button type="submit" disabled={saving || items.length === 0}
          className="flex-1 flex items-center justify-center gap-2 bg-brand text-brand-contrast py-3 rounded-xl font-medium hover:bg-brand-dark transition-colors disabled:opacity-50">
          <Plus size={20} />
          {saving ? 'Creating...' : 'Create Invoice'}
        </button>
        <button type="button" onClick={() => router.push('/dashboard/accounting/sales')}
          className="px-6 py-3 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium transition-colors">
          Cancel
        </button>
      </div>
    </form>
  )
}
