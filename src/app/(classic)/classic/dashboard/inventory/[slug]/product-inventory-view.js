'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowLeftRight, History, Warehouse } from 'lucide-react'
import InventoryGrid from '../inventory-grid'
import SearchableSelect from '@/classic/components/searchable-select'
import ExportStockButton from './export-stock-button'
import TransferStockModal from './transfer-stock-modal'

/**
 * groupedData: { [warehouseId]: { id, name, is_default, companies: { [companyId]: { id, name, items } } } }
 * With a single warehouse the warehouse UI is hidden and the page looks as it
 * did before warehouses existed.
 */
export default function ProductInventoryView({ warehouses = [], groupedData, measurements, thicknesses, grades, productType, slug, isViewer, canTransfer = !isViewer, tenant, stockLevels = null, stockTotals = null, initialCompanyId = '' }) {
  const multiWarehouse = warehouses.length > 1
  const defaultWarehouse = warehouses.find(w => w.is_default) || warehouses[0]

  const [selectedWarehouseId, setSelectedWarehouseId] = useState(defaultWarehouse?.id || '')
  // A company opened from the master search is shown even if it has no stock here
  const [showAllCompanies, setShowAllCompanies] = useState(!!initialCompanyId)
  const [transferOpen, setTransferOpen] = useState(false)

  const warehouseData = groupedData[selectedWarehouseId]
  const allCompanies = useMemo(
    () => Object.values(warehouseData?.companies || {}).sort((a, b) => a.name.localeCompare(b.name)),
    [warehouseData]
  )

  // With several warehouses, a small branch would otherwise list every
  // company at zero. Default to the ones that actually hold stock here.
  const stockedCompanies = useMemo(
    () => allCompanies.filter(c => c.items.some(i => i.quantity > 0)),
    [allCompanies]
  )
  const filtering = multiWarehouse && !showAllCompanies && stockedCompanies.length > 0
  const companies = filtering ? stockedCompanies : allCompanies
  const hiddenCount = allCompanies.length - companies.length

  const [selectedCompanyId, setSelectedCompanyId] = useState(
    (initialCompanyId && companies.some(c => c.id === initialCompanyId) ? initialCompanyId : companies[0]?.id) || ''
  )
  const selectedCompany = companies.find(c => c.id === selectedCompanyId) || companies[0]

  function changeWarehouse(id) {
    if (!id) return
    setSelectedWarehouseId(id)
    const next = groupedData[id]
    const nextCompanies = Object.values(next?.companies || {})
    // Keep the same company selected across warehouses when it exists there
    if (!nextCompanies.some(c => c.id === selectedCompanyId)) {
      setSelectedCompanyId(nextCompanies[0]?.id || '')
    }
  }

  const totalCompanies = Object.values(groupedData).reduce((m, w) => Math.max(m, Object.keys(w.companies).length), 0)
  if (totalCompanies === 0) {
    return (
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-12 text-center">
        <p className="text-neutral-600 dark:text-neutral-400 text-lg">
          No {productType.toLowerCase()} inventory yet. Add companies to get started.
        </p>
      </div>
    )
  }

  const warehouseOptions = warehouses.map(w => ({ value: w.id, label: w.name }))

  return (
    <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4 sm:p-6 lg:p-8">
      {multiWarehouse && (
        <div className="mb-5 sm:mb-6">
          <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
            Warehouse
          </label>
          {warehouses.length <= 4 ? (
            <div className="flex flex-wrap gap-2">
              {warehouses.map(w => {
                const active = w.id === selectedWarehouseId
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => changeWarehouse(w.id)}
                    className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium border transition-colors min-h-[44px] ${
                      active
                        ? 'bg-brand text-brand-contrast border-brand'
                        : 'bg-neutral-50 dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:border-brand'
                    }`}
                  >
                    <Warehouse size={16} />
                    {w.name}
                  </button>
                )
              })}
            </div>
          ) : (
            <div className="w-full md:max-w-sm">
              <SearchableSelect
                value={selectedWarehouseId}
                onChange={changeWarehouse}
                options={warehouseOptions}
                placeholder="Select warehouse..."
                searchInPanel
              />
            </div>
          )}
        </div>
      )}

      <div className="mb-6 sm:mb-8 flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div className="w-full md:w-auto">
          <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-3">
            Select Company
          </label>
          <div className="w-full md:min-w-[300px]">
            <SearchableSelect
              value={selectedCompany?.id || ''}
              onChange={(id) => { if (id) setSelectedCompanyId(id) }}
              options={companies.map(c => ({ value: c.id, label: c.name }))}
              placeholder="Select company..."
              searchInPanel
            />
          </div>
          {multiWarehouse && stockedCompanies.length > 0 && stockedCompanies.length < allCompanies.length && (
            <button
              type="button"
              onClick={() => setShowAllCompanies(v => !v)}
              className="mt-2 text-xs text-brand hover:underline min-h-[32px]"
            >
              {showAllCompanies
                ? `Showing all ${allCompanies.length} companies. Show only companies with stock here`
                : `${hiddenCount} ${hiddenCount === 1 ? 'company has' : 'companies have'} no stock in ${warehouseData?.name}. Show all`}
            </button>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-2 w-full md:w-auto">
          {multiWarehouse && canTransfer && (
            <button
              type="button"
              onClick={() => setTransferOpen(true)}
              className="flex items-center justify-center gap-2 px-5 py-2.5 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium transition-colors w-full md:w-auto"
            >
              <ArrowLeftRight size={20} />
              Transfer Stock
            </button>
          )}
          {multiWarehouse && (
            <Link
              href="/dashboard/inventory/transfers"
              className="flex items-center justify-center gap-2 px-5 py-2.5 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium transition-colors w-full md:w-auto"
            >
              <History size={20} />
              Transfer History
            </Link>
          )}
          <ExportStockButton
            companies={allCompanies}
            measurements={measurements}
            thicknesses={thicknesses}
            grades={grades}
            productType={productType}
            tenant={tenant}
            warehouseName={multiWarehouse ? warehouseData?.name : null}
          />
        </div>
      </div>

      {selectedCompany && (
        <InventoryGrid
          key={`${selectedWarehouseId}:${selectedCompany.id}`}
          items={selectedCompany.items}
          measurements={measurements}
          thicknesses={thicknesses}
          grades={grades}
          productType={productType}
          isViewer={isViewer}
          stockLevels={stockLevels}
          stockTotals={stockTotals}
        />
      )}

      {transferOpen && (
        <TransferStockModal
          warehouses={warehouses}
          groupedData={groupedData}
          initialFromId={selectedWarehouseId}
          initialCompanyId={selectedCompany?.id || ''}
          productType={productType}
          slug={slug}
          onClose={() => setTransferOpen(false)}
        />
      )}
    </div>
  )
}
