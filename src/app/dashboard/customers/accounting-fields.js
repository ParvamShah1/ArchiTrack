'use client'

import { useEffect, useRef, useState } from 'react'
import { INDIAN_STATES, stateCodeFromGstin } from '@/lib/gst'
import { Calculator } from 'lucide-react'

/**
 * GST party details for the accounting module. Rendered only for tenants that
 * have the module. The GSTIN and city come from the main part of the form, so
 * they are typed once. With a GSTIN or PAN the full address is needed; a buyer
 * who is not registered needs only a state.
 * `supplier`: for a creditor instead. Adds the city (creditors have no address
 * box), credit days and bank details. `showBalance`: may see the opening balance.
 */
export default function CustomerAccountingFields({ customer = null, openingBalance = null, todayStr, supplier = false, showBalance = true }) {
  const rootRef = useRef(null)
  const [isAccounting, setIsAccounting] = useState(!!customer?.is_accounting)
  // What is typed in the form's GSTIN box
  const [gstin, setGstin] = useState(customer?.gstin || '')
  // Without a GSTIN: 'pan' or 'none' (not registered)
  const [idType, setIdType] = useState(customer?.pan ? 'pan' : 'none')
  const [stateCode, setStateCode] = useState(customer?.state_code || stateCodeFromGstin(customer?.gstin) || '')
  // Accounting-ledger opening balance (separate from the operational one)
  const [obType, setObType] = useState(openingBalance?.balance_type || '')

  useEffect(() => {
    const box = rootRef.current?.closest('form')?.elements.namedItem('gstin')
    if (!box) return
    const read = () => {
      const v = box.value.toUpperCase().trim()
      setGstin(v)
      // A GSTIN carries the state code
      const state = stateCodeFromGstin(v)
      if (state) setStateCode(state)
    }
    box.addEventListener('input', read)
    return () => box.removeEventListener('input', read)
  }, [])

  const needsAddress = !!gstin || idType === 'pan'

  const inputClass = 'w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent transition-all'
  const req = <span className="text-red-500">*</span>
  const mark = needsAddress ? req : <span className="text-neutral-400 dark:text-neutral-500">(Optional)</span>

  return (
    <div ref={rootRef} className="border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4 sm:p-5">
      {/* Tells the action this form has the accounting section */}
      <input type="hidden" name="accounting_section" value="1" />
      <label className="flex items-start gap-3 cursor-pointer">
        <input
          type="checkbox"
          name="is_accounting"
          value="true"
          checked={isAccounting}
          onChange={(e) => setIsAccounting(e.target.checked)}
          className="mt-1 w-5 h-5 flex-shrink-0 accent-brand"
        />
        <span>
          <span className="flex items-center gap-2 font-medium text-neutral-900 dark:text-neutral-100">
            <Calculator size={16} className="text-brand" />
            Use this {supplier ? 'supplier' : 'customer'} for Accounting (GST)
          </span>
          <span className="block text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            {supplier ? 'Needed to enter GST bills from this supplier.' : 'Needed to make tax invoices for this customer.'}
          </span>
        </span>
      </label>

      {isAccounting && (
        <div className="mt-5 space-y-4">
          {gstin ? (
            <p className="text-sm">
              GSTIN: <span className="font-mono">{gstin}</span>
              <span className="block text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                Taken from the GSTIN box above. Change it there.
              </span>
            </p>
          ) : (
            <div>
              <label className="block text-sm font-medium mb-2">No GSTIN entered above</label>
              <input type="hidden" name="tax_id_type" value={idType} />
              <div className="grid grid-cols-2 gap-1 bg-neutral-100 dark:bg-neutral-800 p-1 rounded-xl">
                {[{ k: 'none', l: 'Not registered' }, { k: 'pan', l: 'Has a PAN' }].map(o => (
                  <button
                    key={o.k}
                    type="button"
                    aria-pressed={idType === o.k}
                    onClick={() => setIdType(o.k)}
                    className={`px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                      idType === o.k
                        ? 'bg-brand text-brand-contrast shadow-sm'
                        : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
                    }`}
                  >
                    {o.l}
                  </button>
                ))}
              </div>
              {idType === 'pan' ? (
                <input
                  type="text" name="pan" aria-label="PAN" required
                  defaultValue={customer?.pan || ''}
                  maxLength={10}
                  autoCapitalize="characters" autoComplete="off" spellCheck={false}
                  className={`${inputClass} mt-2 font-mono uppercase`}
                  placeholder="AAAAA0000A"
                />
              ) : (
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-2">
                  {supplier ? 'Only the state is needed.' : 'Only the state is needed. For an invoice of ₹50,000 or more, add the address, city and pincode too.'}
                </p>
              )}
            </div>
          )}

          <div>
            <label htmlFor="firm_name" className="block text-sm font-medium mb-2">Firm Name {mark}</label>
            <input
              type="text" id="firm_name" name="firm_name" required={needsAddress}
              defaultValue={customer?.firm_name || ''}
              className={inputClass}
              placeholder="Registered business name"
            />
          </div>

          <div>
            <label htmlFor="address_line1" className="block text-sm font-medium mb-2">Address Line 1 {mark}</label>
            <input
              type="text" id="address_line1" name="address_line1" required={needsAddress}
              defaultValue={customer?.address_line1 || ''}
              className={inputClass}
              placeholder="Building, street"
            />
          </div>

          <div>
            <label htmlFor="address_line2" className="block text-sm font-medium mb-2">
              Address Line 2 <span className="text-neutral-400 dark:text-neutral-500">(Optional)</span>
            </label>
            <input
              type="text" id="address_line2" name="address_line2"
              defaultValue={customer?.address_line2 || ''}
              className={inputClass}
              placeholder="Area, landmark"
            />
          </div>

          {supplier && (
            <div>
              <label htmlFor="city" className="block text-sm font-medium mb-2">City {mark}</label>
              <input type="text" id="city" name="city" required={needsAddress} maxLength={80} defaultValue={customer?.city || ''} className={inputClass} />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="state_code" className="block text-sm font-medium mb-2">State {req}</label>
              <select
                id="state_code" name="state_code" required
                value={stateCode}
                onChange={(e) => setStateCode(e.target.value)}
                className={inputClass}
              >
                <option value="">Select state</option>
                {INDIAN_STATES.map(s => (
                  <option key={s.code} value={s.code}>{s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="pincode" className="block text-sm font-medium mb-2">Pincode {mark}</label>
              <input
                type="text" id="pincode" name="pincode" required={needsAddress}
                inputMode="numeric" pattern="[0-9]{6}" maxLength={6}
                defaultValue={customer?.pincode || ''}
                className={inputClass}
                placeholder="400068"
              />
            </div>
          </div>

          {supplier && <SupplierTerms supplier={customer} inputClass={inputClass} />}

          {/* Opening balance for the ACCOUNTING ledger — separate from the
              operational opening balance further down the form */}
          {showBalance && <div className="border-t border-neutral-200 dark:border-neutral-800 pt-4">
            <label className="block text-sm font-medium mb-2">
              Accounting Opening Balance <span className="text-neutral-400 dark:text-neutral-500">(Optional)</span>
            </label>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-3">
              {supplier
                ? 'What was still to be paid on this supplier’s GST bills when you started here. Kept apart from the normal Creditors balance.'
                : 'Starting balance for this customer’s GST ledger, carried over from your previous accounting system. Tracked separately from the operational opening balance.'}
            </p>

            <input type="hidden" name="accounting_ob_type" value={obType} />
            <div className="grid grid-cols-3 gap-2 mb-3">
              {[
                { value: '', label: 'None' },
                ...(supplier
                  ? [{ value: 'credit', label: 'We owe (Credit)' }, { value: 'debit', label: 'Advance paid (Debit)' }]
                  : [{ value: 'debit', label: 'Owes us (Debit)' }, { value: 'credit', label: 'Advance (Credit)' }]),
              ].map(opt => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setObType(opt.value)}
                  className={
                    'px-3 py-2 rounded-xl text-sm font-medium border transition-colors ' +
                    (obType === opt.value
                      ? 'bg-brand text-brand-contrast border-brand'
                      : 'bg-neutral-50 dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-white/10')
                  }
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {obType && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="accounting_ob_amount" className="block text-sm font-medium mb-2">Amount (₹) {req}</label>
                  <input
                    type="number" id="accounting_ob_amount" name="accounting_ob_amount"
                    min="0.01" step="0.01" required
                    defaultValue={openingBalance?.amount ?? ''}
                    className={inputClass}
                    placeholder="0.00"
                  />
                </div>
                <div>
                  <label htmlFor="accounting_ob_date" className="block text-sm font-medium mb-2">As on Date {req}</label>
                  <input
                    type="date" id="accounting_ob_date" name="accounting_ob_date" required
                    defaultValue={openingBalance?.as_on_date || todayStr}
                    className={inputClass}
                  />
                </div>
              </div>
            )}
          </div>}
        </div>
      )}
    </div>
  )
}

function SupplierTerms({ supplier, inputClass }) {
  const bank = supplier?.bank_details || {}
  const [showBank, setShowBank] = useState(!!supplier?.bank_details)
  const box = (name, label, props = {}) => (
    <div>
      <label htmlFor={name} className="block text-sm font-medium mb-2">{label}</label>
      <input type="text" id={name} name={name} className={inputClass} autoComplete="off" {...props} />
    </div>
  )
  return (
    <div className="border-t border-neutral-200 dark:border-neutral-800 pt-4 space-y-4">
      {box('credit_days', 'Credit days (optional)', { type: 'number', min: 0, max: 365, step: 1, placeholder: 'e.g. 30', defaultValue: supplier?.credit_days ?? '' })}
      <label className="flex items-center gap-3 cursor-pointer text-sm font-medium">
        <input type="checkbox" name="has_bank" value="true" checked={showBank} onChange={e => setShowBank(e.target.checked)} className="w-5 h-5 shrink-0 accent-brand" />
        Add their bank details
      </label>
      {showBank && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {box('bank_name', 'Bank name', { required: true, maxLength: 100, defaultValue: bank.bank_name || '' })}
          {box('bank_account_number', 'Account number', { required: true, inputMode: 'numeric', maxLength: 20, defaultValue: bank.account_number || '' })}
          {box('bank_ifsc', 'IFSC', { required: true, maxLength: 11, defaultValue: bank.ifsc || '', className: `${inputClass} font-mono uppercase` })}
          {box('bank_account_holder', 'Account holder (optional)', { maxLength: 150, defaultValue: bank.account_holder || '' })}
        </div>
      )}
    </div>
  )
}
