'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import InventorySearch from './inventory-search'
import ProductInventoryView from './[slug]/product-inventory-view'

/** The Check stock screen: header with the search, product type chips, then the open type. */
export default function StockBoard({ header, productTypes, searchItems, searchMultiWarehouse, showLastPurchased, alerts, links, showPurchaseOrders, initialCompanyId, openMove, view }) {
  // A search result of the type already open: the page stays, so open its company here
  const [opened, setOpened] = useState({ companyId: initialCompanyId, n: 0 })

  // Phone: the chips scroll sideways; bring the open type into view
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
        items={searchItems}
        multiWarehouse={searchMultiWarehouse}
        showLastPurchased={showLastPurchased}
        onOpen={(item) => {
          if (item.slug === view.slug) setOpened(o => ({ companyId: item.companyId, n: o.n + 1 }))
        }}
      />

      <nav ref={chipsRef} aria-label="Product type" className="chips">
        {productTypes.map(t => (
          <Link
            key={t.id}
            href={`/dashboard/inventory/${t.slug}`}
            prefetch={false}
            aria-current={t.slug === view.slug ? 'page' : undefined}
            className="chip"
          >
            {t.name} <span className="font-normal tabular-nums">{t.count.toLocaleString('en-IN')}</span>
          </Link>
        ))}
      </nav>

      <ProductInventoryView
        key={opened.n}
        {...view}
        productTypes={productTypes}
        initialCompanyId={opened.companyId}
        openMove={openMove && opened.n === 0}
        alerts={alerts}
        links={links}
        showPurchaseOrders={showPurchaseOrders}
      />
    </div>
  )
}
