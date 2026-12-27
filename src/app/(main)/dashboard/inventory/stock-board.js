'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowLeftRight } from 'lucide-react'
import InventorySearch from './inventory-search'
import ProductInventoryView from './[slug]/product-inventory-view'

/** The Check stock screen: header with the search, product type tabs, then the open type. */
export default function StockBoard({ header, productTypes, searchItems, searchMultiWarehouse, showLastPurchased, alerts, links, showPurchaseOrders, initialCompanyId, openMove, view }) {
  // A search result of the type already open: the page stays, so open its company here
  const [opened, setOpened] = useState({ companyId: initialCompanyId, n: 0 })

  // Moving stock needs a second warehouse
  const canMove = view.warehouses.length > 1 && view.canTransfer
  const [moveOpen, setMoveOpen] = useState(!!openMove && canMove)
  const hasCompanies = Object.values(view.groupedData).some(w => Object.keys(w.companies).length > 0)

  // Phone: the tabs scroll sideways; bring the open type into view
  const chipsRef = useRef(null)
  useEffect(() => {
    const row = chipsRef.current
    const on = row?.querySelector('[aria-current="page"]')
    if (on) row.scrollLeft = on.offsetLeft - row.offsetLeft - (row.clientWidth - on.offsetWidth) / 2
  }, [])

  return (
    <div className="flex flex-col gap-4 md:gap-5">
      <InventorySearch
        header={header}
        actions={canMove && hasCompanies && (
          <button type="button" onClick={() => setMoveOpen(true)} className="btn btn-secondary hidden md:inline-flex">
            <ArrowLeftRight size={20} /> Move stock
          </button>
        )}
        items={searchItems}
        multiWarehouse={searchMultiWarehouse}
        showLastPurchased={showLastPurchased}
        onOpen={(item) => {
          if (item.slug === view.slug) setOpened(o => ({ companyId: item.companyId, n: o.n + 1 }))
        }}
      />

      <nav ref={chipsRef} aria-label="Product type" className="tabs">
        {productTypes.map(t => (
          <Link
            key={t.id}
            href={`/dashboard/inventory/${t.slug}`}
            prefetch={false}
            aria-current={t.slug === view.slug ? 'page' : undefined}
            className="tab"
          >
            {t.name} <span className="hidden md:inline tabular-nums">{t.count.toLocaleString('en-IN')}</span>
          </Link>
        ))}
      </nav>

      <ProductInventoryView
        key={opened.n}
        {...view}
        productTypes={productTypes}
        initialCompanyId={opened.companyId}
        moveOpen={moveOpen}
        setMoveOpen={setMoveOpen}
        alerts={alerts}
        links={links}
        showPurchaseOrders={showPurchaseOrders}
      />
    </div>
  )
}
