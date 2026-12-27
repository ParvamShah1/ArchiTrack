import { CUSTOMER_ADDRESS_MAX } from '@/lib/customer-address'

/**
 * Optional customer address (Area, City, and Station for wholesale businesses)
 * on the add / edit customer forms.
 */
export default function AddressFields({ customer = null, showStation = false }) {
  const optional = <span className="font-normal">(optional)</span>
  return (
    <>
      {/* Tells the action this form has the address fields (and whether Station is on it) */}
      <input type="hidden" name="address_field" value={showStation ? 'with_station' : '1'} />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label htmlFor="area" className="field-label">Area {optional}</label>
          <input type="text" id="area" name="area" defaultValue={customer?.area || ''}
            maxLength={CUSTOMER_ADDRESS_MAX} autoComplete="address-level3" className="field" placeholder="Andheri East" />
        </div>
        <div>
          <label htmlFor="city" className="field-label">City {optional}</label>
          <input type="text" id="city" name="city" defaultValue={customer?.city || ''}
            maxLength={CUSTOMER_ADDRESS_MAX} autoComplete="address-level2" className="field" />
        </div>
      </div>
      {showStation && (
        <div>
          <label htmlFor="station" className="field-label">Station, for transport {optional}</label>
          <input type="text" id="station" name="station" defaultValue={customer?.station || ''}
            maxLength={CUSTOMER_ADDRESS_MAX} className="field" />
        </div>
      )}
    </>
  )
}
