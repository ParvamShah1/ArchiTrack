'use client'

import { useState } from 'react'
import PanelsSection from './panels-section'
import OrderSection from './order-section'
import OrderHistorySection from './order-history-section'

const TABS = [
  { key: 'panels', label: 'Panels' },
  { key: 'order', label: 'Order panels' },
  { key: 'history', label: 'Order history' },
]

export default function CodeToCodeTabs({
  allCreditors,
  panelCategories,
  panelsPage,
  panelQ,
  showroomName,
  orders,
}) {
  const [activeTab, setActiveTab] = useState('panels')

  return (
    <div>
      <div className="chips mb-4 md:mb-5">
        {TABS.map(tab => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            aria-pressed={activeTab === tab.key}
            className="chip"
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'panels' && (
        <PanelsSection
          panels={panelsPage.data}
          currentPage={panelsPage.page}
          totalCount={panelsPage.count}
          pageSize={panelsPage.pageSize}
          hasSearch={!!panelQ}
          creditors={allCreditors}
          categories={panelCategories}
        />
      )}
      {activeTab === 'order' && <OrderSection showroomName={showroomName} />}
      {activeTab === 'history' && <OrderHistorySection orders={orders} />}
    </div>
  )
}
