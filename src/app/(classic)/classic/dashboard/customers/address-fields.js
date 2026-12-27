'use client'

import { useState, useSyncExternalStore } from 'react'
import { ChevronDown, MapPin } from 'lucide-react'
import { customerPlace, CUSTOMER_ADDRESS_MAX } from '@/lib/customer-address'

// Other tabs changing the remembered state
function subscribeStorage(onChange) {
  window.addEventListener('storage', onChange)
  return () => window.removeEventListener('storage', onChange)
}

function readStorage(key) {
  try { return window.localStorage.getItem(key) } catch { return null }
}

const inputClass =
  'w-full px-4 py-3 text-base bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent transition-all'

/**
 * Optional customer address (Area, City, and Station for wholesale businesses)
 * on the add / edit customer forms. Collapsible; the section opens the way it
 * was last left on this device, per business (localStorage). With nothing
 * remembered yet it starts open for wholesale businesses, closed otherwise.
 * Collapsed, the row still shows what's filled in. Inputs stay in the form
 * while collapsed, so a save never clears them.
 */
export default function AddressFields({ customer = null, showStation = false, tenantId = '' }) {
  const storageKey = `customer-address-open:${tenantId}`
  // Remembered state ('1' open / '0' closed / null). The server snapshot is
  // null, so SSR and hydration match; the browser value applies right after.
  const saved = useSyncExternalStore(subscribeStorage, () => readStorage(storageKey), () => null)
  const [toggled, setToggled] = useState(null) // this visit's choice, wins over saved
  const open = toggled ?? (saved === '1' ? true : saved === '0' ? false : showStation)
  const [values, setValues] = useState({
    area: customer?.area || '',
    city: customer?.city || '',
    station: customer?.station || '',
  })

  function toggle() {
    const next = !open
    setToggled(next)
    try { window.localStorage.setItem(storageKey, next ? '1' : '0') } catch {}
  }

  const set = (k) => (e) => setValues(v => ({ ...v, [k]: e.target.value }))
  const summary = customerPlace(showStation ? values : { ...values, station: '' })

  return (
    <div className="border border-neutral-200 dark:border-neutral-800 rounded-xl">
      {/* Tells the action this form has the address fields (and whether Station is on it) */}
      <input type="hidden" name="address_field" value={showStation ? 'with_station' : '1'} />
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls="customer-address-fields"
        className="w-full flex items-center gap-3 px-4 min-h-[52px] text-left rounded-xl hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors"
      >
        <MapPin size={18} className="shrink-0 text-neutral-500" />
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-medium">
            Address <span className="font-normal text-neutral-400 dark:text-neutral-500">(Optional)</span>
          </span>
          {!open && (
            <span className="block text-sm text-neutral-500 dark:text-neutral-400 truncate">
              {summary || (showStation ? 'Add area, city, station' : 'Add area, city')}
            </span>
          )}
        </span>
        <ChevronDown size={18} className={`shrink-0 text-neutral-500 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      <div id="customer-address-fields" hidden={!open} className="px-4 pb-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="area" className="block text-sm font-medium mb-2">Area</label>
            <input type="text" id="area" name="area" value={values.area} onChange={set('area')}
              maxLength={CUSTOMER_ADDRESS_MAX} autoComplete="address-level3" className={inputClass} placeholder="e.g. Andheri East" />
          </div>
          <div>
            <label htmlFor="city" className="block text-sm font-medium mb-2">City</label>
            <input type="text" id="city" name="city" value={values.city} onChange={set('city')}
              maxLength={CUSTOMER_ADDRESS_MAX} autoComplete="address-level2" className={inputClass} placeholder="e.g. Mumbai" />
          </div>
        </div>
        {showStation && (
          <div>
            <label htmlFor="station" className="block text-sm font-medium mb-2">Station</label>
            <input type="text" id="station" name="station" value={values.station} onChange={set('station')}
              maxLength={CUSTOMER_ADDRESS_MAX} className={inputClass} placeholder="Transport / booking station" />
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">Where goods for this customer are booked to.</p>
          </div>
        )}
      </div>
    </div>
  )
}
