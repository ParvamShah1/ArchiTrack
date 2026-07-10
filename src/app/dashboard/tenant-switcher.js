'use client'

import { useState, useCallback } from 'react'
import { switchTenant } from '@/app/actions/tenant'
import { ChevronDown, Building2 } from 'lucide-react'
import { useEscapeKey } from '@/lib/hooks/use-escape-key'

export default function TenantSwitcher({ tenants, currentTenantId, dropUp = false, fullWidth = false }) {
  const [isOpen, setIsOpen] = useState(false)
  const handleClose = useCallback(() => setIsOpen(false), [])
  useEscapeKey(handleClose, isOpen)

  const currentTenant = tenants.find(t => t.tenant_id === currentTenantId)

  return (
    <div className={`relative ${fullWidth ? 'w-full' : ''}`}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={`flex items-center gap-2 px-3 py-2 text-sm font-medium bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl transition-colors ${fullWidth ? 'w-full min-h-[44px]' : ''}`}
      >
        <Building2 size={16} className="flex-shrink-0" />
        <span className={`truncate ${fullWidth ? 'flex-1 text-left' : 'max-w-[120px]'}`}>
          {currentTenant?.tenants?.name || 'Select Business'}
        </span>
        <ChevronDown size={14} className={`flex-shrink-0 ${dropUp ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setIsOpen(false)}
          />
          <div className={`absolute right-0 ${dropUp ? 'bottom-full mb-2' : 'top-full mt-2'} ${fullWidth ? 'left-0 w-full' : 'w-64'} max-h-[50vh] overflow-y-auto bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-lg z-50 py-1`}>
            {tenants.map((membership) => (
              <button
                key={membership.tenant_id}
                onClick={async () => {
                  setIsOpen(false)
                  if (membership.tenant_id !== currentTenantId) {
                    await switchTenant(membership.tenant_id)
                  }
                }}
                className={`w-full text-left px-4 py-2.5 text-sm hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors flex items-center justify-between ${
                  membership.tenant_id === currentTenantId ? 'bg-neutral-50 dark:bg-neutral-900 font-medium' : ''
                }`}
              >
                <span>{membership.tenants?.name}</span>
                <span className="text-xs text-neutral-500 dark:text-neutral-400 uppercase">{membership.role}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
