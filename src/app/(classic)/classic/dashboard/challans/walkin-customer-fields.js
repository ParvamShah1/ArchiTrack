'use client'

import { useMemo, useState } from 'react'
import { UserCheck, X } from 'lucide-react'

// Walk-in "Customer Name" + "Phone Number" inputs. Renders two grid cells, so
// it drops into the create/edit challan header grid as-is.
//
// When the tenant saves walk-in customers (`enabled`), typing in either field
// suggests saved customers by name or phone; picking one fills the fields and
// links the receipt to that customer (`selectedCustomerId`). Editing a field
// afterwards drops the link — the server then saves a new customer (or, when
// editing, keeps the receipt's existing link if the name is unchanged). There is
// no matching by phone or name: see lib/walkin-customers.js.

const inputClass = 'w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500'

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
    <ul className="absolute z-20 left-0 right-0 mt-1 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-xl shadow-lg overflow-hidden max-h-72 overflow-y-auto">
      <li className="px-4 pt-2 pb-1 text-[11px] uppercase tracking-wider text-neutral-500 dark:text-neutral-400">Saved customers</li>
      {suggestions.map(c => (
        <li key={c.id}>
          <button
            type="button"
            // mousedown fires before the input's blur, so the pick isn't lost
            onMouseDown={(e) => { e.preventDefault(); pick(c) }}
            className="w-full min-h-[44px] px-4 py-2 flex items-center justify-between gap-3 text-left hover:bg-neutral-100 dark:hover:bg-white/5"
          >
            <span className="min-w-0">
              <span className="block font-medium text-neutral-900 dark:text-neutral-100 truncate">{c.name}</span>
              {c.phone && <span className="block text-xs text-neutral-500 dark:text-neutral-400">{c.phone}</span>}
            </span>
            <span className={`flex-shrink-0 text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full ${
              c.is_walkin
                ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                : 'bg-neutral-100 text-neutral-600 dark:bg-white/5 dark:text-neutral-300'
            }`}>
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
        <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
          Customer Name <span className="text-red-500">*</span>
        </label>
        <input
          type="text"
          value={customerName}
          onChange={(e) => handleName(e.target.value)}
          onFocus={() => setOpenFor('name')}
          onBlur={() => setOpenFor(null)}
          required
          autoComplete="off"
          placeholder={enabled ? 'Type to search saved customers' : 'Enter customer name'}
          className={inputClass}
        />
        {openFor === 'name' && list}
        {enabled && selected && (
          <div className="mt-2 flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
            <UserCheck size={14} className="flex-shrink-0" />
            <span className="min-w-0 flex-1">Saved customer — this receipt goes in their history</span>
            <button
              type="button"
              onClick={() => onSelectCustomer(null)}
              aria-label="Unlink saved customer"
              className="inline-flex items-center justify-center w-8 h-8 -my-2 rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-white/10"
            >
              <X size={14} />
            </button>
          </div>
        )}
        {enabled && !selected && customerName.trim() && (
          <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
            Not picked from suggestions — will be saved as a new customer.
          </p>
        )}
      </div>

      <div className="relative">
        <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
          Phone Number
        </label>
        <input
          type="text"
          inputMode="tel"
          value={phone}
          onChange={(e) => handlePhone(e.target.value)}
          onFocus={() => setOpenFor('phone')}
          onBlur={() => setOpenFor(null)}
          autoComplete="off"
          placeholder="Enter phone number"
          className={inputClass}
        />
        {openFor === 'phone' && list}
      </div>
    </>
  )
}
