'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createPurchaseBill, updatePurchaseBill, getUnbilledPurchases } from '@/app/actions/purchase-bills'
import { INDIAN_STATES, GST_UNITS, gstRateOptions, summariseInvoice, isInterState, amountInWords } from '@/lib/gst'
import { BILL_DETAILS, billTotals, billLinesFromPurchases, addDays } from '@/lib/purchase-bill'
import { formatDate, todayLocal } from '@/lib/utils'
import SearchableSelect from '@/components/searchable-select'
import { Plus, Trash2, ChevronDown } from 'lucide-react'

const newKey = () => Date.now() + Math.random()
const input = 'w-full px-3 py-2 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand'
const bigInput = 'w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand'
const Req = () => <span className="text-red-500">*</span>

/**
 * New GST bill, or with `bill` a change to that one (its supplier and purchases
 * stay). `startPurchase`: the purchase it was opened from, with that supplier's
 * unbilled purchases in `startPurchases`.
 */
export default function BillForm({ suppliers, products, ownStateCode, bill = null, startPurchase = null, startPurchases = [] }) {
  const router = useRouter()
  const linesOf = (rows) => billLinesFromPurchases(rows).map(l => {
    const p = products.find(x => x.name.trim().toLowerCase() === l.description.trim().toLowerCase())
    return { ...l, key: newKey(), product_id: p?.id || null, hsn_sac: p?.hsn_sac || '', discount_percent: 0, from_purchase: true }
  })
  const started = startPurchases.filter(p => p.id === startPurchase?.id)
  const startSupplier = suppliers.find(s => s.id === (bill?.creditor_id || startPurchase?.creditor_id)) || null
  const startDate = bill?.supplier_invoice_date || started[0]?.date || todayLocal()
  const dueFor = (s, date) => s?.credit_days != null && date ? addDays(date, s.credit_days) : ''

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [showMore, setShowMore] = useState(false)
  const [supplierId, setSupplierId] = useState(startSupplier?.id || '')
  const [invoiceNo, setInvoiceNo] = useState(bill ? bill.supplier_invoice_no || '' : started[0]?.purchase_number || '')
  const [invoiceDate, setInvoiceDate] = useState(startDate)
  const [entryDate, setEntryDate] = useState(bill?.entry_date || todayLocal())
  const [dueDate, setDueDate] = useState(bill ? bill.due_date || '' : dueFor(startSupplier, startDate))
  const [placeOfSupply, setPlaceOfSupply] = useState(bill?.place_of_supply_code || ownStateCode || '')
  const [itc, setItc] = useState(bill ? bill.itc_eligible : true)
  const [printedTotal, setPrintedTotal] = useState(() => {
    if (!bill) return ''
    // Only when the supplier rounded differently from us
    const auto = summariseInvoice(bill.purchase_bill_items, bill.is_igst).total_amount
    return auto === Number(bill.total_amount) ? '' : String(Number(bill.total_amount))
  })
  const [details, setDetails] = useState(bill?.details || {})
  const [notes, setNotes] = useState(bill?.notes || '')
  const [items, setItems] = useState(() => bill
    ? bill.purchase_bill_items.map(it => ({
        key: it.id, product_id: it.product_id, description: it.description, hsn_sac: it.hsn_sac || '', unit: it.unit,
        gst_rate: Number(it.gst_rate), quantity: Number(it.quantity), rate: Number(it.rate), discount_percent: Number(it.discount_percent) || 0,
      }))
    : linesOf(started))
  // Purchases → bill
  const [purchases, setPurchases] = useState(startPurchases)
  const [loading, setLoading] = useState(false)
  const [selected, setSelected] = useState(started.map(p => p.id))
  const [loaded, setLoaded] = useState(started.map(p => p.id)) // whose items are on the bill
  const latest = useRef(supplierId)

  const supplier = suppliers.find(s => s.id === supplierId) || null
  const registered = supplier ? !!supplier.gstin : !!bill?.supplier_gstin
  const igst = isInterState(supplier?.state_code || bill?.supplier_details?.state_code, placeOfSupply)
  // Only a registered supplier can charge GST
  const taxed = registered ? items : items.map(it => ({ ...it, gst_rate: 0 }))
  const totals = billTotals(taxed, igst, printedTotal)

  async function pickSupplier(id) {
    const s = suppliers.find(x => x.id === id) || null
    latest.current = id || ''
    setSupplierId(id || '')
    setError(null)
    setPurchases([])
    setSelected([])
    setLoaded([])
    setDueDate(dueFor(s, invoiceDate))
    // Another supplier's goods don't belong here
    setItems(prev => prev.filter(it => !it.from_purchase))
    if (!id) return
    setLoading(true)
    const res = await getUnbilledPurchases(id).catch(() => ({ error: 'The purchases could not be loaded. Pick the supplier again.' }))
    if (latest.current !== id) return
    setLoading(false)
    if (res.error) return setError(res.error)
    setPurchases(res.data)
  }

  function changeInvoiceDate(date) {
    // The due date follows until it is changed by hand
    if (supplier?.credit_days != null && dueDate === dueFor(supplier, invoiceDate)) setDueDate(dueFor(supplier, date))
    setInvoiceDate(date)
  }

  function loadPurchases() {
    const picked = purchases.filter(p => selected.includes(p.id))
    setLoaded(selected)
    setItems(prev => [...prev.filter(it => !it.from_purchase), ...linesOf(picked)])
    if (picked.length === 1 && !invoiceNo && picked[0].purchase_number) setInvoiceNo(picked[0].purchase_number)
    setError(null)
  }

  function addItem(productId) {
    const p = products.find(x => x.id === productId)
    setItems(prev => [...prev, {
      key: newKey(), product_id: p?.id || null, description: p?.name || '', hsn_sac: p?.hsn_sac || '', unit: p?.unit || 'NOS',
      gst_rate: p?.gst_rate != null ? Number(p.gst_rate) : 18, quantity: 1, rate: '', discount_percent: 0,
    }])
  }

  const updateItem = (key, change) => setItems(prev => prev.map(it => (it.key === key ? { ...it, ...change } : it)))

  function applyProduct(key, productId) {
    const p = products.find(x => x.id === productId)
    updateItem(key, p ? { product_id: p.id, hsn_sac: p.hsn_sac, gst_rate: Number(p.gst_rate) } : { product_id: null })
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (saving) return
    if (!supplierId && !bill) return setError('Select a supplier')
    if (items.length === 0) return setError('Add at least one item')
    if (totals.error) return setError(totals.error)
    const sameTicks = selected.length === loaded.length && selected.every(id => loaded.includes(id))
    if (!bill && !sameTicks) return setError('You changed which purchases are ticked. Press Load items, or tick the same ones again.')

    setSaving(true)
    setError(null)
    const payload = {
      creditor_id: supplierId,
      supplier_invoice_no: invoiceNo,
      supplier_invoice_date: invoiceDate,
      entry_date: entryDate,
      due_date: dueDate,
      place_of_supply_code: placeOfSupply,
      itc_eligible: itc && registered,
      printed_total: printedTotal,
      items: items.map(({ key, from_purchase, ...rest }) => rest),
      // Linked even if their lines were retyped, or they would count twice
      purchase_ids: loaded,
      details,
      notes,
    }
    try {
      const result = bill ? await updatePurchaseBill(bill.id, payload) : await createPurchaseBill(payload)
      if (!result?.error) return router.push(`/dashboard/accounting/purchase/${result.id}`)
      setError(result.error)
    } catch {
      setError('Could not reach the server. Check the connection and the bills list before trying again.')
    }
    setSaving(false)
  }

  // Goods that already went back, on the purchases now on the bill
  const wentBack = purchases.filter(p => loaded.includes(p.id)).flatMap(p => p.returns || []).flatMap(r => r.items)
  const unpriced = items.filter(it => !(Number(it.rate) > 0)).length
  const row = (label, value) => <div className="flex justify-between"><span>{label}</span><span className="tabular-nums">{value}</span></div>

  return (
    <form onSubmit={handleSubmit} className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4 sm:p-6 md:p-8">
      <div className="mb-6">
        <label className="block text-sm font-medium mb-2">Supplier <Req /></label>
        {bill ? (
          <p className="font-medium">
            {bill.supplier_firm_name || bill.supplier_name}
            <span className="block text-xs font-normal text-neutral-500 dark:text-neutral-400 mt-1">Wrong supplier? Cancel this bill and enter a new one.</span>
          </p>
        ) : suppliers.length === 0 ? (
          <p className="text-sm text-red-600 dark:text-red-400">
            No suppliers for accounting yet. In Creditors, edit a supplier and tick &ldquo;Use this supplier for Accounting (GST)&rdquo;.
          </p>
        ) : (
          <SearchableSelect
            value={supplierId}
            onChange={pickSupplier}
            placeholder="Search supplier..."
            options={suppliers.map(s => ({ value: s.id, label: `${s.firm_name || s.name}${s.gstin ? ` — ${s.gstin}` : ''}` }))}
          />
        )}
        {supplier && (
          <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
            {supplier.gstin ? <>GSTIN: <span className="font-mono">{supplier.gstin}</span></> : 'Not registered for GST, so the bill has no GST'}
            {supplier.state ? ` · ${supplier.state}` : ''}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
        <div>
          <label htmlFor="supplier_invoice_no" className="block text-sm font-medium mb-2">Supplier&apos;s invoice no. {registered && <Req />}</label>
          <input id="supplier_invoice_no" required={registered} maxLength={50} value={invoiceNo} onChange={e => setInvoiceNo(e.target.value)} className={bigInput} autoComplete="off" />
        </div>
        <div>
          <label htmlFor="supplier_invoice_date" className="block text-sm font-medium mb-2">Date on their invoice <Req /></label>
          <input id="supplier_invoice_date" type="date" required value={invoiceDate} onChange={e => changeInvoiceDate(e.target.value)} className={bigInput} />
        </div>
        <div>
          <label htmlFor="due_date" className="block text-sm font-medium mb-2">Due date</label>
          <input id="due_date" type="date" min={invoiceDate} value={dueDate} onChange={e => setDueDate(e.target.value)} className={bigInput} />
        </div>
        <div>
          <label htmlFor="entry_date" className="block text-sm font-medium mb-2">Entry date <Req /></label>
          <input id="entry_date" type="date" required value={entryDate} onChange={e => setEntryDate(e.target.value)} className={bigInput} />
        </div>
        <div>
          <label htmlFor="place_of_supply" className="block text-sm font-medium mb-2">Place of supply <Req /></label>
          <select id="place_of_supply" required value={placeOfSupply} onChange={e => setPlaceOfSupply(e.target.value)} className={bigInput}>
            <option value="">Select state</option>
            {INDIAN_STATES.map(s => <option key={s.code} value={s.code}>{s.name}</option>)}
          </select>
          {registered && placeOfSupply && (
            <p className="text-xs mt-1 text-neutral-500 dark:text-neutral-400">
              {igst ? 'Supplier is in another state → IGST' : 'Same state as the supplier → CGST + SGST'}
            </p>
          )}
        </div>
      </div>

      {supplierId && !bill && (
        <div className="mb-6 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4">
          <h2 className="font-semibold">Purchases on this bill</h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 mb-3">
            Tick the purchases this bill is for. For transport, rent and other bills without goods, tick nothing and add the items below.
          </p>
          {loading ? (
            <p className="text-sm text-neutral-500 dark:text-neutral-400 py-2">Loading purchases...</p>
          ) : purchases.length === 0 ? (
            <p className="text-sm text-neutral-500 dark:text-neutral-400 py-2">No purchases waiting for a GST bill.</p>
          ) : (
            <>
              <div className="max-h-56 overflow-y-auto divide-y divide-neutral-200 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-lg">
                {purchases.map(p => (
                  <label key={p.id} className="flex items-center gap-3 px-3 py-3 cursor-pointer hover:bg-neutral-50 dark:hover:bg-white/5">
                    <input type="checkbox" checked={selected.includes(p.id)} className="w-5 h-5 flex-shrink-0 accent-brand"
                      onChange={() => setSelected(prev => prev.includes(p.id) ? prev.filter(x => x !== p.id) : [...prev, p.id])} />
                    <span className="flex-1 min-w-0 text-sm">
                      <span className="font-medium">{p.purchase_number ? `#${p.purchase_number}` : 'No number'}</span>
                      <span className="text-neutral-500 dark:text-neutral-400"> · {formatDate(p.date)} · {p.purchase_items.length} {p.purchase_items.length === 1 ? 'item' : 'items'}</span>
                      {p.rates_pending && <span className="text-amber-700 dark:text-amber-400"> · Rates pending</span>}
                    </span>
                    <span className="text-sm tabular-nums flex-shrink-0">₹{Number(p.total_amount || 0).toLocaleString('en-IN')}</span>
                  </label>
                ))}
              </div>
              <button type="button" onClick={loadPurchases} disabled={selected.length === 0 && loaded.length === 0}
                className="mt-3 inline-flex items-center gap-2 px-4 py-2.5 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium text-sm transition-colors disabled:opacity-50">
                <Plus size={16} /> Load items ({selected.length} {selected.length === 1 ? 'purchase' : 'purchases'})
              </button>
              <p className="mt-2 text-xs text-neutral-600 dark:text-neutral-400">
                Once on a GST bill, these purchases leave the Creditors balance and count only in accounting. Stock does not change.
              </p>
            </>
          )}
        </div>
      )}

      <div className="mb-4 flex flex-col sm:flex-row gap-3 sm:items-end">
        {products.length > 0 && (
          <div className="flex-1">
            <label className="block text-sm font-medium mb-2">Add item</label>
            <SearchableSelect value="" onChange={id => { if (id) addItem(id) }} placeholder="Search product to add..."
              options={products.map(p => ({ value: p.id, label: `${p.name} — HSN ${p.hsn_sac} · ${Number(p.gst_rate)}%` }))} />
          </div>
        )}
        <button type="button" onClick={() => addItem(null)}
          className="inline-flex items-center justify-center gap-2 px-4 py-3 border border-neutral-300 dark:border-neutral-700 rounded-xl font-medium text-sm">
          <Plus size={16} /> Blank row
        </button>
      </div>

      {items.length > 0 && (
        <div className="mb-6 border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-x-auto">
          <table className="w-full min-w-[940px]">
            <thead className="bg-neutral-100 dark:bg-neutral-800">
              <tr>
                {[['Description', ''], ['Product (HSN)', 'w-40'], ['HSN/SAC', 'w-28'], ['Qty', 'w-24'], ['Unit', 'w-24'], ['Rate', 'w-28'], ['Disc %', 'w-20'], ['GST %', 'w-20'], ['Taxable', 'w-28'], ['', 'w-12']].map(([h, w], i) => (
                  <th key={i} className={`px-2 py-2 text-left text-xs font-semibold ${w}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {items.map((it, n) => (
                <tr key={it.key}>
                  <td className="px-2 py-2"><input required aria-label={`Description ${n + 1}`} value={it.description} onChange={e => updateItem(it.key, { description: e.target.value })} className={input} /></td>
                  <td className="px-2 py-2">
                    <select aria-label={`Product ${n + 1}`} value={it.product_id || ''} onChange={e => applyProduct(it.key, e.target.value)} className={input}>
                      <option value="">Select...</option>
                      {products.map(p => <option key={p.id} value={p.id}>{p.name} ({p.hsn_sac})</option>)}
                    </select>
                  </td>
                  <td className="px-2 py-2">
                    <input required={registered} aria-label={`HSN ${n + 1}`} inputMode="numeric" maxLength={8} value={it.hsn_sac} onChange={e => updateItem(it.key, { hsn_sac: e.target.value })}
                      className={`${input} font-mono ${registered && !it.hsn_sac ? 'border-amber-400 dark:border-amber-500' : ''}`} />
                  </td>
                  <td className="px-2 py-2"><input required type="number" min="0.001" step="0.001" aria-label={`Quantity ${n + 1}`} value={it.quantity} onChange={e => updateItem(it.key, { quantity: e.target.value })} className={input} /></td>
                  <td className="px-2 py-2">
                    <select aria-label={`Unit ${n + 1}`} value={it.unit} onChange={e => updateItem(it.key, { unit: e.target.value })} className={input}>
                      {GST_UNITS.map(u => <option key={u.code} value={u.code}>{u.code}</option>)}
                    </select>
                  </td>
                  <td className="px-2 py-2"><input required type="number" min="0" step="any" aria-label={`Rate ${n + 1}`} value={it.rate} onChange={e => updateItem(it.key, { rate: e.target.value })} className={`${input} text-right`} /></td>
                  <td className="px-2 py-2"><input type="number" min="0" max="100" step="any" aria-label={`Discount ${n + 1}`} value={it.discount_percent} onChange={e => updateItem(it.key, { discount_percent: e.target.value })} className={input} /></td>
                  <td className="px-2 py-2">
                    {registered ? (
                      <select aria-label={`GST ${n + 1}`} value={it.gst_rate} onChange={e => updateItem(it.key, { gst_rate: e.target.value })} className={input}>
                        {gstRateOptions(it.gst_rate).map(r => <option key={r} value={r}>{r}</option>)}
                      </select>
                    ) : <span className="px-2 text-sm">0</span>}
                  </td>
                  <td className="px-2 py-2 text-right tabular-nums text-sm">₹{summariseInvoice([it]).taxable_value.toFixed(2)}</td>
                  <td className="px-2 py-2">
                    <button type="button" aria-label={`Remove item ${n + 1}`} onClick={() => setItems(prev => prev.filter(x => x.key !== it.key))}
                      className="p-2 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg transition-colors"><Trash2 size={16} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {wentBack.length > 0 && (
        <p className="mb-4 text-sm text-amber-700 dark:text-amber-400">
          Already sent back: {wentBack.map(i => `${Number(i.quantity)} × ${i.description}`).join(', ')}. Enter the quantities printed on the supplier&apos;s bill. If the bill includes these goods, make a debit note after saving it.
        </p>
      )}

      {unpriced > 0 && (
        <p className="mb-4 text-sm text-amber-700 dark:text-amber-400">
          {unpriced} {unpriced === 1 ? 'item has' : 'items have'} no rate. Enter the rates from the supplier&apos;s bill.
        </p>
      )}

      {items.length > 0 && (
        <div className="mb-6 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 space-y-2 text-sm">
          {row('Taxable value', `₹${totals.taxable_value.toFixed(2)}`)}
          {registered && (igst ? row('IGST', `₹${totals.igst_amount.toFixed(2)}`) : (
            <>
              {row('CGST', `₹${totals.cgst_amount.toFixed(2)}`)}
              {row('SGST', `₹${totals.sgst_amount.toFixed(2)}`)}
            </>
          ))}
          {Math.abs(totals.round_off) >= 0.01 && row('Round off', `${totals.round_off >= 0 ? '+' : '−'}₹${Math.abs(totals.round_off).toFixed(2)}`)}
          <div className="flex justify-between font-bold text-base pt-2 border-t border-neutral-300 dark:border-neutral-700">
            <span>Total</span><span className="tabular-nums">₹{totals.total_amount.toFixed(2)}</span>
          </div>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">{amountInWords(totals.total_amount)}</p>
          <div className="pt-3 flex flex-col sm:flex-row sm:items-center gap-2">
            <label htmlFor="printed_total" className="sm:flex-1">Total on their bill, if it is a little different</label>
            <input id="printed_total" type="number" min="0" step="0.01" value={printedTotal} onChange={e => setPrintedTotal(e.target.value)} className={`${input} sm:w-40 text-right`} placeholder={totals.total_amount.toFixed(2)} />
          </div>
          {totals.error && <p className="text-red-600 dark:text-red-400">{totals.error}</p>}
        </div>
      )}

      {registered && (
        <label className="mb-6 flex items-start gap-3 cursor-pointer">
          <input type="checkbox" checked={itc} onChange={e => setItc(e.target.checked)} className="mt-0.5 w-5 h-5 shrink-0 accent-brand" />
          <span>
            <span className="font-medium">Claim input tax credit (ITC) on this bill</span>
            <span className="block text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">Untick for bills where the GST can&apos;t be claimed. Ask your CA if unsure.</span>
          </span>
        </label>
      )}

      <div className="mb-6">
        <button type="button" onClick={() => setShowMore(v => !v)} aria-expanded={showMore}
          className="inline-flex items-center gap-2 py-2 text-sm font-medium text-neutral-700 dark:text-neutral-300 hover:text-brand">
          <ChevronDown size={16} className={`transition-transform ${showMore ? 'rotate-180' : ''}`} />
          More details (order, transport, notes)
        </button>
        {showMore && (
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {BILL_DETAILS.map(([name, label]) => (
              <div key={name}>
                <label htmlFor={name} className="block text-xs font-medium mb-1 text-neutral-600 dark:text-neutral-400">{label}</label>
                <input id={name} maxLength={200} value={details[name] || ''} onChange={e => setDetails(prev => ({ ...prev, [name]: e.target.value }))} className={input} />
              </div>
            ))}
            <div className="sm:col-span-2">
              <label htmlFor="notes" className="block text-xs font-medium mb-1 text-neutral-600 dark:text-neutral-400">Notes</label>
              <textarea id="notes" rows={2} maxLength={1000} value={notes} onChange={e => setNotes(e.target.value)} className={input} />
            </div>
          </div>
        )}
      </div>

      {error && <p role="alert" className="mb-4 p-3 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg text-sm text-red-600 dark:text-red-400">{error}</p>}

      <div className="flex flex-col sm:flex-row gap-3">
        <button type="submit" disabled={saving || items.length === 0}
          className="flex-1 bg-brand text-brand-contrast py-3 rounded-xl font-medium hover:bg-brand-dark transition-colors disabled:opacity-50">
          {saving ? 'Saving...' : bill ? 'Save Changes' : 'Save Bill'}
        </button>
        <button type="button" onClick={() => router.push(bill ? `/dashboard/accounting/purchase/${bill.id}` : '/dashboard/accounting/purchase')}
          className="px-6 py-3 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium transition-colors">
          Cancel
        </button>
      </div>
    </form>
  )
}
