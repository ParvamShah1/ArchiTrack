'use client'

import { useState } from 'react'
import InventoryGrid from '../inventory-grid'

export default function ProductInventoryView({ groupedData, measurements, thicknesses, grades, productType, slug, isViewer }) {
  const companies = Object.values(groupedData)
  const [selectedCompanyId, setSelectedCompanyId] = useState(companies[0]?.id || '')

  if (companies.length === 0) {
    return (
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-12 text-center">
        <p className="text-neutral-600 dark:text-neutral-400 text-lg">
          No {productType.toLowerCase()} inventory yet. Add companies to get started.
        </p>
      </div>
    )
  }

  const selectedCompany = groupedData[selectedCompanyId]

  return (
    <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4 sm:p-6 lg:p-8">
      <div className="mb-6 sm:mb-8">
        <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-3">
          Select Company
        </label>
        <select
          value={selectedCompanyId}
          onChange={(e) => setSelectedCompanyId(e.target.value)}
          className="w-full md:w-auto md:min-w-[300px] px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-lg font-medium"
        >
          {companies.map(company => (
            <option key={company.id} value={company.id}>
              {company.name}
            </option>
          ))}
        </select>
      </div>

      {selectedCompany && (
        <InventoryGrid
          items={selectedCompany.items}
          measurements={measurements}
          thicknesses={thicknesses}
          grades={grades}
          productType={productType}
          isViewer={isViewer}
        />
      )}
    </div>
  )
}
