'use client'

import { useState } from 'react'
import PanelsSection from './panels-section'
import OrderSection from './order-section'
import OrderHistorySection from './order-history-section'

// Which part shows is in the URL (?view=order, ?view=history). On a phone each
// is its own screen; on a computer the order sits beside the panels. The order
// being built lives here, so it survives moving between them.
export default function CodeToCodeTabs({
  view,
  allCreditors,
  panelCategories,
  panelsPage,
  panelQ,
  category = '',
  showroomName,
  orders,
  canEditCategories,
  startImport = false,
}) {
  const [cart, setCart] = useState([])
  const creditor = cart[0]?.panel.creditor || null

  // Returns whether the panel is now in the order
  function addToCart(panel) {
    if (creditor && panel.creditor?.id !== creditor.id) {
      alert(`All items must be from the same creditor (${creditor.name}). This panel belongs to "${panel.creditor?.name}".`)
      return false
    }
    if (cart.find(item => item.panel.id === panel.id)) {
      alert('This panel is already in the cart.')
      return false
    }
    setCart([...cart, { panel, quantity: 1 }])
    return true
  }

  if (view === 'history') return <OrderHistorySection orders={orders} />

  return (
    <PanelsSection
      startImport={startImport}
      orderOpen={view === 'order'}
      panels={panelsPage.data}
      currentPage={panelsPage.page}
      totalCount={panelsPage.count}
      pageSize={panelsPage.pageSize}
      hasSearch={!!panelQ || !!category}
      search={panelQ}
      category={category}
      creditors={allCreditors}
      categories={panelCategories}
      canEditCategories={canEditCategories}
      cart={cart}
      onAddToOrder={addToCart}
    >
      <OrderSection
        open={view === 'order'}
        showroomName={showroomName}
        panels={panelsPage.data}
        cart={cart}
        setCart={setCart}
        creditor={creditor}
        onAdd={addToCart}
      />
    </PanelsSection>
  )
}
