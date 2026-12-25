'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import InventoryGrid from '../inventory-grid'
import SearchableSelect from '@/components/searchable-select'
import ExportStockButton from './export-stock-button'
import TransferStockModal from './transfer-stock-modal'

const MAX_COMPANY_CHIPS = 12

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
      <p className="muted py-6">
        No {productType.toLowerCase()} stock yet. Add a company to start.
      </p>
    )
  }

  const warehouseOptions = warehouses.map(w => ({ value: w.id, label: w.name }))

  return (
    <div className="flex flex-col gap-5">
      {multiWarehouse && (
        <div>
          <p className="section-title mb-2">Warehouse</p>
          {warehouses.length <= 4 ? (
            <div className="chips">
              {warehouses.map(w => (
                <button key={w.id} type="button" onClick={() => changeWarehouse(w.id)} aria-pressed={w.id === selectedWarehouseId} className="chip">
                  {w.name}
                </button>
              ))}
            </div>
          ) : (
            <div className="w-full md:max-w-sm">
              <SearchableSelect
                value={selectedWarehouseId}
                onChange={changeWarehouse}
                options={warehouseOptions}
                placeholder="Choose warehouse"
                searchInPanel
              />
            </div>
          )}
        </div>
      )}

      <div>
        <p className="section-title mb-2">Company</p>
        {/* A few companies: chips. Many: a list you can search. */}
        {companies.length <= MAX_COMPANY_CHIPS ? (
          <div className="chips">
            {companies.map(c => (
              <button key={c.id} type="button" onClick={() => setSelectedCompanyId(c.id)} aria-pressed={c.id === selectedCompany?.id} className="chip">
                {c.name}
              </button>
            ))}
          </div>
        ) : (
          <div className="w-full md:max-w-sm">
            <SearchableSelect
              value={selectedCompany?.id || ''}
              onChange={(id) => { if (id) setSelectedCompanyId(id) }}
              options={companies.map(c => ({ value: c.id, label: c.name }))}
              placeholder="Choose company"
              searchInPanel
            />
          </div>
        )}
        {multiWarehouse && stockedCompanies.length > 0 && stockedCompanies.length < allCompanies.length && (
          <button
            type="button"
            onClick={() => setShowAllCompanies(v => !v)}
            className="link text-[15px] text-left mt-2 min-h-[44px]"
          >
            {showAllCompanies
              ? `Showing all ${allCompanies.length} companies. Show only companies with stock here`
              : `${hiddenCount} ${hiddenCount === 1 ? 'company has' : 'companies have'} no stock in ${warehouseData?.name}. Show all`}
          </button>
        )}
      </div>

      {selectedCompany && (
        <div>
          <h2 className="hidden md:block text-xl font-semibold mb-3">
            {selectedCompany.name}{multiWarehouse && warehouseData?.name ? `, ${warehouseData.name} warehouse` : ''}
          </h2>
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
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {multiWarehouse && canTransfer && (
          <button type="button" onClick={() => setTransferOpen(true)} className="btn btn-secondary">
            Move stock
          </button>
        )}
        {multiWarehouse && (
          <Link href="/dashboard/inventory/transfers" className="btn btn-secondary">
            Moves so far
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
