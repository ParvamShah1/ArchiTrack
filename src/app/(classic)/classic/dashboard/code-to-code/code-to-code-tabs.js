'use client'

import { useState } from 'react'
import PanelsSection from './panels-section'
import OrderSection from './order-section'
import OrderHistorySection from './order-history-section'
import { Layers, ShoppingCart, History } from 'lucide-react'

const TABS = [
  { key: 'panels', label: 'Panels', icon: Layers },
  { key: 'order', label: 'Order', icon: ShoppingCart },
  { key: 'history', label: 'Order History', icon: History }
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
      <div className="flex gap-2 mb-6 bg-neutral-100 dark:bg-neutral-800 p-1 rounded-xl w-full sm:w-fit overflow-x-auto">
        {TABS.map(tab => {
          const Icon = tab.icon
          const isActive = activeTab === tab.key
          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`flex flex-shrink-0 items-center gap-2 px-4 py-2.5 rounded-lg font-medium text-sm whitespace-nowrap transition-colors ${
                isActive
                  ? 'bg-brand text-brand-contrast shadow-sm'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
              }`}
            >
              <Icon size={16} />
              {tab.label}
            </button>
          )
        })}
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
