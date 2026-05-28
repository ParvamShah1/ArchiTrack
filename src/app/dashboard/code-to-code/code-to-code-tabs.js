'use client'

import { useState } from 'react'
import PartiesSection from './parties-section'
import PanelsSection from './panels-section'
import OrderSection from './order-section'
import { Layers, Users, ShoppingCart } from 'lucide-react'

const TABS = [
  { key: 'panels', label: 'Panels', icon: Layers },
  { key: 'parties', label: 'Parties', icon: Users },
  { key: 'order', label: 'Order', icon: ShoppingCart }
]

export default function CodeToCodeTabs({
  allParties,
  partiesPage,
  panelsPage,
  partyQ,
  panelQ,
  showroomName,
}) {
  const [activeTab, setActiveTab] = useState('panels')

  return (
    <div>
      <div className="flex gap-2 mb-6 bg-neutral-100 dark:bg-neutral-800 p-1 rounded-xl w-fit">
        {TABS.map(tab => {
          const Icon = tab.icon
          const isActive = activeTab === tab.key
          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-lg font-medium text-sm transition-colors ${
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
          parties={allParties}
        />
      )}
      {activeTab === 'parties' && (
        <PartiesSection
          parties={partiesPage.data}
          currentPage={partiesPage.page}
          totalCount={partiesPage.count}
          pageSize={partiesPage.pageSize}
          hasSearch={!!partyQ}
        />
      )}
      {activeTab === 'order' && <OrderSection showroomName={showroomName} />}
    </div>
  )
}
