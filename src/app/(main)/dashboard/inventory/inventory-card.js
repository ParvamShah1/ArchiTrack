'use client'

import { useState } from 'react'
import InventoryGrid from './inventory-grid'

export default function InventoryCard({ 
  title, 
  productType, 
  groupedData, 
  measurements, 
  thicknesses,
  selectorLabel 
}) {
  const options = Object.keys(groupedData)
  const [selectedOption, setSelectedOption] = useState(options[0] || '')

  if (options.length === 0) {
    return (
      <div>
        <h2 className="text-xl max-md:text-[18px] max-md:leading-[1.35] font-semibold mb-2">{title}</h2>
        <p className="muted py-4">No {productType.toLowerCase()} stock yet.</p>
      </div>
    )
  }

  const selectedData = productType === 'Plywood' 
    ? groupedData[selectedOption]?.items || []
    : groupedData[selectedOption] || []

  return (
    <div>
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-4">
        <h2 className="text-xl max-md:text-[18px] max-md:leading-[1.35] font-semibold">{title}</h2>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <label htmlFor={`inventory-card-${productType}`} className="muted whitespace-nowrap">
            {selectorLabel}
          </label>
          <select
            id={`inventory-card-${productType}`}
            value={selectedOption}
            onChange={(e) => setSelectedOption(e.target.value)}
            className="field field-sm flex-1 md:flex-none md:w-56"
          >
            {options.map(option => {
              const displayName = productType === 'Plywood' 
                ? groupedData[option]?.name 
                : option
              return (
                <option key={option} value={option}>
                  {displayName}
                </option>
              )
            })}
          </select>
        </div>
      </div>

      <InventoryGrid
        items={selectedData}
        measurements={measurements}
        thicknesses={thicknesses}
        productType={productType}
      />
    </div>
  )
}
