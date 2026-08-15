'use client'

import { useState } from 'react'
import InventoryGrid from '../inventory-grid'
import SearchableSelect from '@/components/searchable-select'
import ExportStockButton from './export-stock-button'

export default function ProductInventoryView({ groupedData, measurements, thicknesses, grades, productType, slug, isViewer, tenant }) {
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
      <div className="mb-6 sm:mb-8 flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div className="w-full md:w-auto">
          <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-3">
            Select Company
          </label>
          <div className="w-full md:min-w-[300px]">
            <SearchableSelect
              value={selectedCompanyId}
              onChange={(id) => { if (id) setSelectedCompanyId(id) }}
              options={companies.map(c => ({ value: c.id, label: c.name }))}
              placeholder="Select company..."
              searchInPanel
            />
          </div>
        </div>
        <ExportStockButton
          companies={companies}
          measurements={measurements}
          thicknesses={thicknesses}
          grades={grades}
          productType={productType}
          tenant={tenant}
        />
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
