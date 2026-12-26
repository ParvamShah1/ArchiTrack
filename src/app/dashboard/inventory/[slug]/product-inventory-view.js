'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowLeftRight, ChevronRight, Search } from 'lucide-react'
import InventoryGrid from '../inventory-grid'
import SearchableSelect from '@/components/searchable-select'
import ExportStockButton from './export-stock-button'
import TransferStockModal from './transfer-stock-modal'
import { formatQty } from '@/lib/stock-levels'

const MAX_COMPANY_CHIPS = 12
const MAX_ALERTS = 6

const pieces = company => company.items.reduce((sum, i) => sum + (Number(i.quantity) || 0), 0)

/**
 * groupedData: { [warehouseId]: { id, name, is_default, companies: { [companyId]: { id, name, items } } } }
 * With a single warehouse the warehouse UI is hidden and the page looks as it
 * did before warehouses existed.
 * Phone: chips, then the open size as a list. Computer: companies on the left,
 * the grid in the middle, low stock on the right.
 */
export default function ProductInventoryView({ warehouses = [], groupedData, measurements, thicknesses, grades, productType, slug, isViewer, canTransfer = !isViewer, tenant, stockLevels = null, stockTotals = null, otherNames = {}, initialCompanyId = '', openMove = false, productTypes = [], alerts = null, links = [], showPurchaseOrders = false }) {
  const multiWarehouse = warehouses.length > 1
  const defaultWarehouse = warehouses.find(w => w.is_default) || warehouses[0]

  const [selectedWarehouseId, setSelectedWarehouseId] = useState(defaultWarehouse?.id || '')
  // A company opened from the master search is shown even if it has no stock here
  const [showAllCompanies, setShowAllCompanies] = useState(!!initialCompanyId)
  const [transferOpen, setTransferOpen] = useState(openMove && multiWarehouse && canTransfer)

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

  const lowItems = alerts ? [...alerts.out, ...alerts.low] : []
  const totalCompanies = Object.values(groupedData).reduce((m, w) => Math.max(m, Object.keys(w.companies).length), 0)
  const hasCompanies = totalCompanies > 0

  const exportProps = {
    companies: allCompanies,
    measurements,
    thicknesses,
    grades,
    productType,
    tenant,
    warehouseName: multiWarehouse ? warehouseData?.name : null,
  }

  const warehousePicker = multiWarehouse && hasCompanies && (
    <div>
      <p className="section-title mb-2.5">Warehouse</p>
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
            options={warehouses.map(w => ({ value: w.id, label: w.name }))}
            placeholder="Choose warehouse"
            searchInPanel
          />
        </div>
      )}
    </div>
  )

  const showAllToggle = multiWarehouse && stockedCompanies.length > 0 && stockedCompanies.length < allCompanies.length && (
    <button
      type="button"
      onClick={() => setShowAllCompanies(v => !v)}
      className="link text-[15px] text-left min-h-[44px]"
    >
      {showAllCompanies
        ? `Showing all ${allCompanies.length} companies. Show only companies with stock here`
        : `${hiddenCount} ${hiddenCount === 1 ? 'company has' : 'companies have'} no stock in ${warehouseData?.name}. Show all`}
    </button>
  )

  const lowStockCard = lowItems.length > 0 && (
    <Link href="/dashboard/inventory/stock-alerts" prefetch={false} className="card row px-4 md:hidden">
      <span className="flex-1 min-w-0 flex flex-col gap-px">
        <span className="row-title">Low stock</span>
        <span className="row-sub">
          {alerts.out.length > 0 && <><span className="status-bad tabular-nums">{alerts.out.length}</span> out of stock</>}
          {alerts.out.length > 0 && alerts.low.length > 0 && ', '}
          {alerts.low.length > 0 && <><span className="status-warn tabular-nums">{alerts.low.length}</span> running low</>}
        </span>
      </span>
      <ChevronRight size={20} className="shrink-0 muted" />
    </Link>
  )

  const actionClass = 'btn btn-secondary h-[50px] px-2.5 md:h-12 md:px-[22px]'

  return (
    <div className="flex flex-col gap-4 md:gap-5">
      {!hasCompanies && (
        <p className="muted py-6">
          No {productType.toLowerCase()} stock yet. Add a company to start.
        </p>
      )}

      {hasCompanies && (
        <>
          <div className="md:hidden">
            <p className="section-title mb-2.5">Company</p>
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
              <SearchableSelect
                value={selectedCompany?.id || ''}
                onChange={(id) => { if (id) setSelectedCompanyId(id) }}
                options={companies.map(c => ({ value: c.id, label: c.name }))}
                placeholder="Choose company"
                searchInPanel
              />
            )}
            {showAllToggle}
          </div>
          {warehousePicker && <div className="hidden md:block">{warehousePicker}</div>}

          <div className={`md:grid md:items-start md:gap-[18px] md:grid-cols-[minmax(200px,1fr)_minmax(0,3fr)] ${alerts ? 'xl:grid-cols-[272px_minmax(0,1fr)_332px]' : 'xl:grid-cols-[272px_minmax(0,1fr)]'}`}>
            <CompanyList companies={companies} selectedId={selectedCompany?.id} onSelect={setSelectedCompanyId}>
              {showAllToggle}
            </CompanyList>

            {!selectedCompany && warehousePicker && <div className="md:hidden">{warehousePicker}</div>}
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
                otherNames={otherNames}
                companyName={selectedCompany.name}
                title={`${selectedCompany.name}${multiWarehouse && warehouseData?.name ? `, ${warehouseData.name} warehouse` : ''}`}
                titleAction={<ExportStockButton {...exportProps} className="link min-h-[44px]" />}
                phoneFilter={warehousePicker || null}
              />
            )}

            {alerts && (
              <section className="card hidden md:flex flex-col md:col-span-2 xl:col-span-1 px-5 pb-5">
                <div className="flex items-center justify-between gap-3 min-h-[56px]">
                  <h2 className="text-[17px] font-semibold">Low or out</h2>
                  {lowItems.length > 0 && <Link href="/dashboard/inventory/stock-alerts" prefetch={false} className="link">View all</Link>}
                </div>
                {lowItems.length === 0 ? (
                  <p className="muted">Nothing with a level is low or out of stock.</p>
                ) : (
                  <ul className="divide-y divide-neutral-100 dark:divide-neutral-800">
                    {lowItems.slice(0, MAX_ALERTS).map(a => (
                      <li key={a.key} className="row min-h-[70px]">
                        <span className="flex-1 min-w-0 flex flex-col gap-px">
                          <span className="row-title">{a.realName}</span>
                          <span className="row-sub tabular-nums">Keep at least {formatQty(a.lowLevel)}</span>
                        </span>
                        <span className="shrink-0 flex flex-col items-end">
                          <span className={`text-lg leading-tight tabular-nums ${a.quantity <= 0 ? 'status-bad' : 'status-warn'}`}>{formatQty(a.quantity)}</span>
                          <span className="row-sub">left</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {lowItems.length > MAX_ALERTS && <p className="muted text-[15px] pt-2 tabular-nums">{lowItems.length - MAX_ALERTS} more</p>}
                {showPurchaseOrders && (
                  <Link href="/dashboard/purchases/orders" prefetch={false} className="btn mt-5 h-[50px] text-[17px] bg-[#EFF9CB] text-neutral-950 hover:bg-brand hover:text-brand-contrast dark:bg-white/10 dark:text-neutral-50">
                    Purchase orders
                  </Link>
                )}
              </section>
            )}
          </div>
        </>
      )}

      {lowStockCard}

      <div className="grid grid-cols-2 gap-2.5 md:flex md:flex-wrap">
        {multiWarehouse && canTransfer && hasCompanies && (
          <button type="button" onClick={() => setTransferOpen(true)} className={actionClass}>
            <ArrowLeftRight size={20} className="hidden md:block" /> Move stock
          </button>
        )}
        {multiWarehouse && hasCompanies && (
          <Link href="/dashboard/inventory/transfers" className={actionClass}>Moves so far</Link>
        )}
        {hasCompanies && (
          <div className="contents md:hidden"><ExportStockButton {...exportProps} className={actionClass} /></div>
        )}
        {!isViewer && (
          <Link href={`/dashboard/inventory/${slug}/companies`} className={actionClass}>Companies</Link>
        )}
        {links.map(l => (
          <Link key={l.href} href={l.href} prefetch={false} className={actionClass}>{l.label}</Link>
        ))}
      </div>

      {transferOpen && (
        <TransferStockModal
          warehouses={warehouses}
          groupedData={groupedData}
          initialFromId={selectedWarehouseId}
          initialCompanyId={selectedCompany?.id || ''}
          productType={productType}
          productTypes={productTypes}
          slug={slug}
          onClose={() => setTransferOpen(false)}
        />
      )}
    </div>
  )
}

/** Computer: the companies as a list with their stock; a search box when there are many. */
function CompanyList({ companies, selectedId, onSelect, children }) {
  const [query, setQuery] = useState('')
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const shown = companies.filter(c => words.every(w => c.name.toLowerCase().includes(w)))
  return (
    <section className="card hidden md:flex flex-col overflow-hidden pb-3">
      <h2 className="flex items-center min-h-[56px] px-5 text-[17px] font-semibold">Companies</h2>
      {companies.length > MAX_COMPANY_CHIPS && (
        <label className="search h-11 mx-2.5 mb-2.5 px-3.5">
          <Search size={18} />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search company" aria-label="Search company" className="!h-10 !text-base" />
        </label>
      )}
      <div className="flex flex-col gap-0.5 px-2.5 max-h-[560px] overflow-y-auto">
        {shown.map(c => (
          <button
            key={c.id}
            type="button"
            onClick={() => onSelect(c.id)}
            aria-pressed={c.id === selectedId}
            className={`shrink-0 flex items-center justify-between gap-3 min-h-[52px] px-3 rounded-[14px] text-left font-semibold ${c.id === selectedId ? 'bg-[#EFF9CB] dark:bg-white/10' : 'hover:bg-neutral-50 dark:hover:bg-white/5'}`}
          >
            <span className="min-w-0 break-words">{c.name}</span>
            <span className="shrink-0 tabular-nums">{pieces(c).toLocaleString('en-IN')}</span>
          </button>
        ))}
        {shown.length === 0 && <p className="muted px-3 py-2">No companies match.</p>}
      </div>
      {children && <div className="px-5 pt-1">{children}</div>}
    </section>
  )
}
