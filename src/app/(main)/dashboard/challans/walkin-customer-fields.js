'use client'

import { useMemo, useState } from 'react'
import { X } from 'lucide-react'

// Walk-in "Customer name" + "Phone number" inputs. Renders two grid cells, so
// it drops into the create/edit challan form's field grid as-is.
//
// When the tenant saves walk-in customers (`enabled`), typing in either field
// suggests saved customers by name or phone; picking one fills the fields and
// links the receipt to that customer (`selectedCustomerId`). Editing a field
// afterwards drops the link — the server then saves a new customer (or, when
// editing, keeps the receipt's existing link if the name is unchanged). There is
// no matching by phone or name: see lib/walkin-customers.js.

const digitsOf = (s) => (s || '').replace(/\D/g, '')

export function customerAddress(c) {
  return [c?.address_line1, c?.address_line2, c?.city].filter(Boolean).join(', ')
}

export default function WalkinCustomerFields({
  enabled,
  customers = [],
  customerName,
  onNameChange,
  phone,
  onPhoneChange,
  selectedCustomerId,
  onSelectCustomer,
}) {
  // Which input the suggestion list is open under: 'name' | 'phone' | null
  const [openFor, setOpenFor] = useState(null)

  const selected = useMemo(
    () => (selectedCustomerId ? customers.find(c => c.id === selectedCustomerId) : null),
    [customers, selectedCustomerId]
  )

  const suggestions = useMemo(() => {
    if (!enabled || !openFor || selected) return []
    const nameQ = customerName.trim().toLowerCase()
    const phoneQ = digitsOf(phone)
    const useName = openFor === 'name' && nameQ.length >= 2
    const usePhone = openFor === 'phone' && phoneQ.length >= 3
    if (!useName && !usePhone) return []
    return customers
      .filter(c => useName
        ? (c.name || '').toLowerCase().includes(nameQ)
        : digitsOf(c.phone).includes(phoneQ))
      .slice(0, 6)
  }, [enabled, openFor, selected, customers, customerName, phone])

  function pick(c) {
    onSelectCustomer(c)
    setOpenFor(null)
  }

  function handleName(v) {
    onNameChange(v)
    if (selectedCustomerId) onSelectCustomer(null)
  }

  function handlePhone(v) {
    onPhoneChange(v)
    if (selectedCustomerId) onSelectCustomer(null)
  }

  const list = suggestions.length > 0 && (
    <ul className="absolute z-20 left-0 right-0 mt-1.5 p-1.5 bg-white dark:bg-neutral-900 text-neutral-950 dark:text-neutral-50 border border-neutral-200 dark:border-neutral-800 rounded-2xl max-md:rounded-[16px] shadow-lg max-h-72 overflow-y-auto">
      <li className="px-3 pt-1.5 pb-1 text-sm max-md:text-[13px] max-md:leading-[1.35] text-neutral-600 dark:text-neutral-400">Saved customers</li>
      {suggestions.map(c => (
        <li key={c.id}>
          <button
            type="button"
            // mousedown fires before the input's blur, so the pick isn't lost
            onMouseDown={(e) => { e.preventDefault(); pick(c) }}
            className="w-full min-h-[48px] max-md:min-h-[44px] px-3 py-2 rounded-xl flex items-center justify-between gap-3 text-left hover:bg-[#EFF9CB] dark:hover:bg-white/15 transition-colors"
          >
            <span className="min-w-0">
              <span className="block font-semibold truncate">{c.name}</span>
              {c.phone && <span className="block text-[15px] max-md:text-[13px] text-neutral-600 dark:text-neutral-400 tabular-nums">{c.phone}</span>}
            </span>
            <span className="shrink-0 text-[15px] max-md:text-[13px] text-neutral-600 dark:text-neutral-400">
              {c.is_walkin ? 'Walk-in' : 'Customer'}
            </span>
          </button>
        </li>
      ))}
    </ul>
  )

  return (
    <>
      <div className="relative">
        <label className="block">
          <span className="field-label">Customer name</span>
          <input
            type="text"
            value={customerName}
            onChange={(e) => handleName(e.target.value)}
            onFocus={() => setOpenFor('name')}
            onBlur={() => setOpenFor(null)}
            required
            autoComplete="off"
            placeholder={enabled ? 'Type to search saved customers' : ''}
            className="field"
          />
        </label>
        {openFor === 'name' && list}
        {enabled && selected && (
          <div className="mt-1.5 flex items-center gap-2 text-[15px] max-md:text-[13px]">
            <span className="min-w-0 flex-1 status-ok font-normal">Saved customer. This receipt goes in their history.</span>
            <button
              type="button"
              onClick={() => onSelectCustomer(null)}
              aria-label="Unlink saved customer"
              className="btn-icon-plain -my-2"
            >
              <X size={18} />
            </button>
          </div>
        )}
        {enabled && !selected && customerName.trim() && (
          <p className="mt-1.5 text-[15px] max-md:text-[13px] text-neutral-600 dark:text-neutral-400">
            Not picked from the list. Will be saved as a new customer.
          </p>
        )}
      </div>

      <div className="relative">
        <label className="block">
          <span className="field-label">Phone number (optional)</span>
          <input
            type="text"
            inputMode="tel"
            value={phone}
            onChange={(e) => handlePhone(e.target.value)}
            onFocus={() => setOpenFor('phone')}
            onBlur={() => setOpenFor(null)}
            autoComplete="off"
            className="field"
          />
        </label>
        {openFor === 'phone' && list}
      </div>
    </>
  )
}
